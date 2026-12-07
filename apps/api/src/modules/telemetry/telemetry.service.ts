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
import { PrismaService } from '../../prisma/prisma.service.js'
import { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'

export const TELEMETRY_MS_CLIENT = 'TELEMETRY_MS_CLIENT'
const TELEMETRY_STATS_CACHE_TTL_SECONDS = 15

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

  constructor(
    @Inject(TELEMETRY_MS_CLIENT) private readonly telemetryClient: ClientProxy,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {}

  async onModuleDestroy(): Promise<void> {
    this.shutdown$.next()
    this.shutdown$.complete()
    this.events$.complete()
    this.activeSseStreamsGlobal = 0
    this.activeSseStreamsByIp.clear()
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
    if (this.redis?.isReady()) {
      void this.redis.del(REDIS_KEYS.telemetryStats)
    }

    // ClientProxy.emit() returns a hot Observable whose TCP ECONNREFUSED failures happen
    // asynchronously — subscribing with an error handler prevents unhandled RxJS exceptions
    // when telemetry-ms is offline in local/fallback mode.
    this.telemetryClient
      .emit('telemetry.event', rawEvent)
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

  async checkMicroserviceConnected(): Promise<boolean> {
    const stats = await this.getMicroserviceStats({ bypassCache: true })
    return stats.microserviceConnected
  }

  async getMicroserviceStats(options?: { bypassCache?: boolean }): Promise<TelemetryStatsResponse> {
    const useCache = !options?.bypassCache && Boolean(this.redis?.isReady())
    if (useCache && this.redis) {
      const cached = await this.redis.getJson<TelemetryStatsResponse>(REDIS_KEYS.telemetryStats)
      if (cached !== null) {
        return cached
      }
    }

    let result: TelemetryStatsResponse
    try {
      const response = await firstValueFrom(
        this.telemetryClient
          .send<{
            totalEventsProcessed: number
            recentEvents: TelemetryEvent[]
          }>('telemetry.stats', {})
          .pipe(timeout(800)),
      )
      result = {
        ...response,
        microserviceConnected: true,
      }
    } catch {
      result = {
        totalEventsProcessed: this.localEventsCounter,
        recentEvents: this.recentEvents.slice(0, 5),
        microserviceConnected: false,
      }
    }

    if (useCache && this.redis) {
      await this.redis.setJsonWithJitter(REDIS_KEYS.telemetryStats, result, TELEMETRY_STATS_CACHE_TTL_SECONDS)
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
