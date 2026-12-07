import { randomUUID } from 'node:crypto'
import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  MessageEvent,
  OnModuleDestroy,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common'
import { ClientProxy } from '@nestjs/microservices'
import {
  type PaginatedSystemEventsResponse,
  type Role,
  type SystemEventsQuery,
  type TelemetryAdminDiagnostics,
  TelemetryAdminDiagnosticsSchema,
  type TelemetryEvent,
  TelemetryEventSchema,
  type TelemetryEventType,
  type TelemetryStatsResponse,
} from '@repo/shared-schemas'
import {
  finalize,
  firstValueFrom,
  interval,
  map,
  merge,
  Observable,
  of,
  Subject,
  takeUntil,
  timeout,
  timer,
} from 'rxjs'
import { appConfig } from '../../config/app.config.js'
import { PrismaService } from '../../prisma/prisma.service.js'
import { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'

export const TELEMETRY_MS_CLIENT = 'TELEMETRY_MS_CLIENT'
export const TELEMETRY_MS_AUTH_TOKEN = 'TELEMETRY_MS_AUTH_TOKEN'
const TELEMETRY_STATS_CACHE_TTL_SECONDS = 15
const TELEMETRY_STATS_MEMORY_TTL_MS = 10_000
const TELEMETRY_CB_FAILURE_THRESHOLD = 3
const TELEMETRY_CB_OPEN_MS = 30_000

// Strict Free-Tier SSE capacity bounds (prevents FD exhaustion and Render Free 512 MB memory spikes).
// A 3-minute max stream lifetime ensures zombie sockets behind serverless edge rewrites (e.g. Vercel -> Render)
// self-clean quickly while active browser clients transparently auto-reconnect.
export const MAX_SSE_STREAMS_GLOBAL = 50
export const MAX_SSE_STREAMS_PER_IP = 2
export const MAX_SSE_STREAM_LIFETIME_MS = 3 * 60 * 1000 // 3 minutes

@Injectable()
export class TelemetryService implements OnModuleDestroy {
  private readonly logger = new Logger(TelemetryService.name)
  private readonly events$ = new Subject<TelemetryEvent>()
  private readonly shutdown$ = new Subject<void>()
  private readonly recentEvents: TelemetryEvent[] = []
  private localEventsCounter = 0

  private activeSseStreamsGlobal = 0
  private readonly activeSseStreamsByIp = new Map<string, number>()

  private cachedStats: { value: TelemetryStatsResponse; expiresAt: number } | null = null
  private statsInFlight: Promise<TelemetryStatsResponse> | null = null
  private consecutiveTcpFailures = 0
  private circuitOpenUntilMs = 0

  constructor(
    @Inject(TELEMETRY_MS_CLIENT) private readonly telemetryClient: ClientProxy,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
    @Optional() @Inject(TELEMETRY_MS_AUTH_TOKEN) private readonly telemetryAuthTokenOverride?: string,
  ) {}

  async onModuleDestroy(): Promise<void> {
    this.shutdown$.next()
    this.shutdown$.complete()
    this.events$.complete()
    this.activeSseStreamsGlobal = 0
    this.activeSseStreamsByIp.clear()
    this.cachedStats = null
    this.statsInFlight = null
    try {
      await this.telemetryClient.close()
    } catch {
      // Ignore TCP close errors on shutdown
    }
  }

  async publishEvent(
    input: {
      type: TelemetryEventType
      message: string
      actorRole?: Role | undefined
      slug?: string | undefined
    },
    options?: { persistToDb?: boolean },
  ): Promise<TelemetryEvent> {
    const rawEvent: TelemetryEvent = TelemetryEventSchema.parse({
      id: randomUUID(),
      type: input.type,
      message: input.message,
      ...(input.actorRole ? { actorRole: input.actorRole } : {}),
      ...(input.slug ? { slug: input.slug } : {}),
      timestamp: new Date().toISOString(),
    })

    this.localEventsCounter += 1
    this.recentEvents.unshift(rawEvent)
    if (this.recentEvents.length > 25) {
      this.recentEvents.pop()
    }

    this.events$.next(rawEvent)
    if (options?.persistToDb !== false) {
      await this.prisma.logSystemEvent(rawEvent.type, rawEvent)
    }
    this.cachedStats = null
    if (this.redis?.isReady()) {
      void this.redis.del(REDIS_KEYS.telemetryStats)
    }

    const authToken = this.getAuthToken()
    const tcpPayload = authToken ? { authToken, event: rawEvent } : rawEvent

    // ClientProxy.emit() returns a hot Observable whose TCP ECONNREFUSED failures happen
    // asynchronously — subscribing with an error handler prevents unhandled RxJS exceptions
    // when telemetry-ms is offline in local/fallback mode.
    this.telemetryClient
      .emit('telemetry.event', tcpPayload)
      .pipe(takeUntil(this.shutdown$))
      .subscribe({
        error: (err: unknown) => {
          this.logger.debug(`Telemetry MS emit skipped (local mode): ${String(err)}`)
        },
      })

    return rawEvent
  }

  async getSystemEvents(query: SystemEventsQuery): Promise<PaginatedSystemEventsResponse> {
    return this.prisma.getCursorPaginatedSystemEvents(query)
  }

  private getAuthToken(): string | undefined {
    const token = this.telemetryAuthTokenOverride ?? appConfig.telemetryMsAuthToken
    return token && token.trim().length > 0 ? token.trim() : undefined
  }

  private buildFallbackStats(): TelemetryStatsResponse {
    return {
      totalEventsProcessed: this.localEventsCounter,
      recentEvents: this.recentEvents.slice(0, 5),
      microserviceConnected: false,
    }
  }

  async checkMicroserviceConnected(): Promise<boolean> {
    const stats = await this.getMicroserviceStats()
    return stats.microserviceConnected
  }

  async getMicroserviceStats(options?: { bypassCache?: boolean }): Promise<TelemetryStatsResponse> {
    const now = Date.now()
    const useCache = !options?.bypassCache

    if (useCache && this.cachedStats && this.cachedStats.expiresAt > now) {
      return this.cachedStats.value
    }

    if (useCache && this.redis?.isReady()) {
      const cached = await this.redis.getJson<TelemetryStatsResponse>(REDIS_KEYS.telemetryStats)
      if (cached !== null) {
        this.cachedStats = {
          value: cached,
          expiresAt: Date.now() + TELEMETRY_STATS_MEMORY_TTL_MS,
        }
        return cached
      }
    }

    if (now < this.circuitOpenUntilMs) {
      return this.buildFallbackStats()
    }

    if (this.statsInFlight) {
      return this.statsInFlight
    }

    this.statsInFlight = this.fetchRemoteStatsAndUpdateBreaker(useCache).finally(() => {
      this.statsInFlight = null
    })

    return this.statsInFlight
  }

  private async fetchRemoteStatsAndUpdateBreaker(useCache: boolean): Promise<TelemetryStatsResponse> {
    const authToken = this.getAuthToken()
    const requestPayload = authToken ? { authToken } : {}

    let result: TelemetryStatsResponse
    try {
      const response = await firstValueFrom(
        this.telemetryClient
          .send<{
            totalEventsProcessed: number
            recentEvents: TelemetryEvent[]
          }>('telemetry.stats', requestPayload)
          .pipe(timeout(800)),
      )
      this.consecutiveTcpFailures = 0
      this.circuitOpenUntilMs = 0
      result = {
        ...response,
        microserviceConnected: true,
      }
    } catch {
      this.consecutiveTcpFailures += 1
      if (this.consecutiveTcpFailures >= TELEMETRY_CB_FAILURE_THRESHOLD) {
        this.circuitOpenUntilMs = Date.now() + TELEMETRY_CB_OPEN_MS
      }
      result = this.buildFallbackStats()
    }

    if (useCache) {
      this.cachedStats = {
        value: result,
        expiresAt: Date.now() + TELEMETRY_STATS_MEMORY_TTL_MS,
      }
      if (this.redis?.isReady()) {
        await this.redis.setJsonWithJitter(REDIS_KEYS.telemetryStats, result, TELEMETRY_STATS_CACHE_TTL_SECONDS)
      }
    }

    return result
  }

  getAdminDiagnostics(): TelemetryAdminDiagnostics {
    const memoryStats = this.prisma.getMemoryStoreStats()
    return TelemetryAdminDiagnosticsSchema.parse({
      status: 'ok',
      activeSseStreams: this.activeSseStreamsGlobal,
      maxSseStreamsGlobal: MAX_SSE_STREAMS_GLOBAL,
      maxSseStreamsPerIp: MAX_SSE_STREAMS_PER_IP,
      trackedSessionsInMemory: memoryStats.sessions,
      trackedMetricsInMemory: memoryStats.metrics,
      totalEventsProcessed: this.localEventsCounter,
      databaseConnected: this.prisma.isDatabaseConnected(),
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    })
  }

  private acquireSseSlot(clientIp: string): void {
    if (this.activeSseStreamsGlobal >= MAX_SSE_STREAMS_GLOBAL) {
      throw new ServiceUnavailableException('SSE telemetry stream capacity reached. Retry shortly.')
    }

    const currentForIp = this.activeSseStreamsByIp.get(clientIp) ?? 0
    if (currentForIp >= MAX_SSE_STREAMS_PER_IP) {
      throw new HttpException(
        `Too many concurrent SSE streams from this IP (max ${MAX_SSE_STREAMS_PER_IP}).`,
        HttpStatus.TOO_MANY_REQUESTS,
      )
    }

    this.activeSseStreamsGlobal += 1
    this.activeSseStreamsByIp.set(clientIp, currentForIp + 1)
  }

  private releaseSseSlot(clientIp: string): void {
    this.activeSseStreamsGlobal = Math.max(0, this.activeSseStreamsGlobal - 1)
    const currentForIp = this.activeSseStreamsByIp.get(clientIp) ?? 0
    if (currentForIp <= 1) {
      this.activeSseStreamsByIp.delete(clientIp)
    } else {
      this.activeSseStreamsByIp.set(clientIp, currentForIp - 1)
    }
  }

  getEventStream(clientIp = 'unknown', disconnect$?: Observable<unknown>): Observable<MessageEvent> {
    this.acquireSseSlot(clientIp)

    let released = false
    const releaseOnce = (): void => {
      if (released) {
        return
      }
      released = true
      this.releaseSseSlot(clientIp)
    }

    // Release the slot even if the client disconnects before NestJS subscribes to the returned Observable.
    const preSubscribeDisconnectSub = disconnect$?.subscribe(() => {
      releaseOnce()
    })

    const welcomeEvent: TelemetryEvent = {
      id: randomUUID(),
      type: 'SYSTEM_HEARTBEAT',
      message: 'SSE Telemetry Stream connected (NestJS + Microservice)',
      timestamp: new Date().toISOString(),
    }

    const heartbeat$ = interval(15000).pipe(
      map(
        (): TelemetryEvent => ({
          id: randomUUID(),
          type: 'SYSTEM_HEARTBEAT',
          message: `System pulse OK | Uptime ${Math.floor(process.uptime())}s`,
          timestamp: new Date().toISOString(),
        }),
      ),
    )

    const stop$ = disconnect$
      ? merge(this.shutdown$, timer(MAX_SSE_STREAM_LIFETIME_MS), disconnect$)
      : merge(this.shutdown$, timer(MAX_SSE_STREAM_LIFETIME_MS))

    return merge(of(welcomeEvent), this.events$.asObservable(), heartbeat$).pipe(
      takeUntil(stop$),
      finalize(() => {
        preSubscribeDisconnectSub?.unsubscribe()
        releaseOnce()
      }),
      map((event) => ({
        id: event.id,
        type: 'message',
        data: event,
      })),
    )
  }
}
