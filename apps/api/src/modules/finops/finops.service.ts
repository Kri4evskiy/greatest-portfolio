import { Inject, Injectable } from '@nestjs/common'
import { PrismaService } from '../../prisma/prisma.service.js'
import { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'
import { TelemetryService } from '../telemetry/telemetry.service.js'
import { CloudFinopsProvidersService } from './cloud-finops-providers.service.js'
import type { AdminFinopsMetric, AdminFinopsProvider, AdminFinopsTabResponse } from './dto/finops.dto.js'
import { type CloudFinopsResult, formatBytes, formatDurationSeconds } from './finops.types.js'

export const FINOPS_CACHE_TTL_SECONDS = 900 // 15 minutes for healthy snapshots
export const FINOPS_DEGRADED_CACHE_TTL_SECONDS = 60 // 1 minute negative cache for transient upstream errors
export const FINOPS_REFRESH_COOLDOWN_SECONDS = 60 // 1 manual refresh per provider per minute

const PURE_CLOUD_PROVIDERS: ReadonlySet<AdminFinopsProvider> = new Set(['render', 'vercel', 'sentry', 'posthog'])

interface MemoryCacheEntry {
  value: AdminFinopsTabResponse
  expiresAtMs: number
}

@Injectable()
export class FinopsService {
  private readonly memoryCache = new Map<AdminFinopsProvider, MemoryCacheEntry>()
  private readonly memoryRefreshCooldowns = new Map<AdminFinopsProvider, number>()
  private readonly inFlightRequests = new Map<AdminFinopsProvider, Promise<AdminFinopsTabResponse>>()

  constructor(
    @Inject(RedisService)
    private readonly redisService: RedisService,
    @Inject(PrismaService)
    private readonly prismaService: PrismaService,
    @Inject(TelemetryService)
    private readonly telemetryService: TelemetryService,
    @Inject(CloudFinopsProvidersService)
    private readonly cloudProviders: CloudFinopsProvidersService,
  ) {}

  async getProviderSnapshot(provider: AdminFinopsProvider, forceRefresh = false): Promise<AdminFinopsTabResponse> {
    // Fast-path: unconfigured pure-cloud tabs require 0 Redis commands and 0 external calls,
    // and never leave stale `not_configured` snapshots cached after adding Render env vars.
    if (PURE_CLOUD_PROVIDERS.has(provider) && this.cloudProviders.getMissingEnvKeys(provider).length > 0) {
      return this.buildSnapshot(provider, this.cloudProviders.buildNotConfiguredResult(provider), 0)
    }

    const cacheKey = REDIS_KEYS.finopsTabSnapshot(provider)
    const allowLiveBypass = forceRefresh && (await this.tryAcquireRefreshCooldown(provider))

    if (!allowLiveBypass) {
      const fromRedis = await this.redisService.getJson<AdminFinopsTabResponse>(cacheKey)
      if (fromRedis) {
        return {
          ...fromRedis,
          cacheSource: 'redis',
        }
      }

      // Only consult in-memory fallback when Redis is unavailable so expired Redis keys
      // are never masked by local process memory.
      if (!this.redisService.isReady()) {
        const fromMemory = this.readMemoryCache(provider)
        if (fromMemory) {
          return {
            ...fromMemory,
            cacheSource: 'memory',
          }
        }
      }
    }

    // Single-flight deduplication: coalesce concurrent cold reads for the same provider
    const existingInFlight = this.inFlightRequests.get(provider)
    if (existingInFlight) {
      return existingInFlight
    }

    const livePromise = this.collectAndCacheSnapshot(provider, cacheKey).finally(() => {
      this.inFlightRequests.delete(provider)
    })
    this.inFlightRequests.set(provider, livePromise)
    return livePromise
  }

  private async collectAndCacheSnapshot(
    provider: AdminFinopsProvider,
    cacheKey: string,
  ): Promise<AdminFinopsTabResponse> {
    const collected = await this.collectLiveProvider(provider)
    const ttlSeconds =
      collected.status === 'ok'
        ? FINOPS_CACHE_TTL_SECONDS
        : collected.status === 'degraded'
          ? FINOPS_DEGRADED_CACHE_TTL_SECONDS
          : 0

    const snapshot = this.buildSnapshot(provider, collected, ttlSeconds)

    if (ttlSeconds > 0) {
      const savedInRedis = await this.redisService.setJsonWithJitter(cacheKey, snapshot, ttlSeconds, 0.05)
      if (!savedInRedis) {
        this.writeMemoryCache(provider, snapshot, ttlSeconds)
      }
    }

    return snapshot
  }

  private buildSnapshot(
    provider: AdminFinopsProvider,
    collected: CloudFinopsResult,
    ttlSeconds: number,
  ): AdminFinopsTabResponse {
    return {
      provider,
      status: collected.status,
      cacheSource: 'live',
      cachedAt: new Date().toISOString(),
      ttlSeconds,
      summary: collected.summary,
      metrics: collected.metrics,
      ...(collected.items && collected.items.length > 0 ? { items: collected.items } : {}),
      ...(collected.missingEnvKeys && collected.missingEnvKeys.length > 0
        ? { missingEnvKeys: collected.missingEnvKeys }
        : {}),
      ...(collected.dashboardUrl ? { dashboardUrl: collected.dashboardUrl } : {}),
    }
  }

  private async tryAcquireRefreshCooldown(provider: AdminFinopsProvider): Promise<boolean> {
    const lockKey = REDIS_KEYS.finopsRefreshCooldown(provider)
    const acquiredInRedis = await this.redisService.setIfNotExists(lockKey, '1', FINOPS_REFRESH_COOLDOWN_SECONDS)
    if (acquiredInRedis !== null) {
      return acquiredInRedis
    }

    const now = Date.now()
    const expiresAt = this.memoryRefreshCooldowns.get(provider) ?? 0
    if (expiresAt > now) {
      return false
    }
    this.memoryRefreshCooldowns.set(provider, now + FINOPS_REFRESH_COOLDOWN_SECONDS * 1000)
    return true
  }

  private readMemoryCache(provider: AdminFinopsProvider): AdminFinopsTabResponse | null {
    const entry = this.memoryCache.get(provider)
    if (!entry) {
      return null
    }
    if (entry.expiresAtMs <= Date.now()) {
      this.memoryCache.delete(provider)
      return null
    }
    return entry.value
  }

  private writeMemoryCache(provider: AdminFinopsProvider, value: AdminFinopsTabResponse, ttlSeconds: number): void {
    this.memoryCache.set(provider, {
      value,
      expiresAtMs: Date.now() + ttlSeconds * 1000,
    })
  }

  private async collectLiveProvider(provider: AdminFinopsProvider): Promise<CloudFinopsResult> {
    switch (provider) {
      case 'redis':
        return this.collectRedisAndUpstash()
      case 'postgres':
        return this.collectPostgresAndNeon()
      case 'render':
      case 'vercel':
      case 'sentry':
      case 'posthog':
        return this.cloudProviders.fetchProvider(provider)
    }
  }

  private async collectRedisAndUpstash(): Promise<CloudFinopsResult> {
    const [localInfo, upstashCloud] = await Promise.all([
      this.redisService.getServerInfoMetrics(),
      this.cloudProviders.fetchProvider('redis'),
    ])

    const metrics: AdminFinopsMetric[] = []
    if (localInfo) {
      const memoryDisplay =
        localInfo.usedMemoryHuman !== 'n/a'
          ? localInfo.usedMemoryHuman
          : localInfo.usedMemoryBytes !== null
            ? formatBytes(localInfo.usedMemoryBytes)
            : 'n/a'

      metrics.push(
        {
          label: 'Redis Keys (DBSIZE)',
          value: String(localInfo.dbSize),
          hint: 'Live ioredis keyspace count',
          tone: 'success',
        },
        {
          label: 'Used Memory',
          value: memoryDisplay,
          hint: localInfo.usedMemoryBytes !== null ? formatBytes(localInfo.usedMemoryBytes) : 'Reported by INFO memory',
        },
        {
          label: 'Cache Hit Ratio',
          value: localInfo.hitRatioPercent !== null ? `${localInfo.hitRatioPercent}%` : 'n/a',
          hint: `${localInfo.keyspaceHits} hits / ${localInfo.keyspaceMisses} misses`,
          tone:
            localInfo.hitRatioPercent === null ? 'default' : localInfo.hitRatioPercent >= 70 ? 'success' : 'warning',
        },
      )

      if (localInfo.totalCommandsProcessed !== null) {
        metrics.push({
          label: 'Total Commands',
          value: localInfo.totalCommandsProcessed.toLocaleString('en-US'),
          hint: 'Cumulative INFO stats counter',
        })
      }
    } else {
      metrics.push({
        label: 'Redis Connection',
        value: this.redisService.isConfigured() ? 'Reconnecting' : 'In-Memory Fallback',
        hint: 'REDIS_URL not connected; local throttler & cache fallback active',
        tone: 'warning',
      })
    }

    if (upstashCloud.status === 'ok') {
      metrics.push(...upstashCloud.metrics)
    }

    const status = localInfo ? 'ok' : upstashCloud.status === 'ok' ? 'ok' : 'degraded'
    const summary = localInfo
      ? upstashCloud.status === 'ok'
        ? `Live ioredis metrics + Upstash Cloud stats (${localInfo.dbSize} keys, ${localInfo.usedMemoryHuman}).`
        : `Live ioredis metrics (${localInfo.dbSize} keys, ${localInfo.usedMemoryHuman}). Upstash REST stats optional.`
      : 'Redis is not connected — operating safely in In-Memory fallback mode.'

    return {
      status,
      summary,
      metrics,
      ...(upstashCloud.items ? { items: upstashCloud.items } : {}),
      ...(upstashCloud.missingEnvKeys ? { missingEnvKeys: upstashCloud.missingEnvKeys } : {}),
      dashboardUrl: upstashCloud.dashboardUrl ?? this.cloudProviders.getDashboardUrl('redis'),
    }
  }

  private async collectPostgresAndNeon(): Promise<CloudFinopsResult> {
    const [dbStats, neonCloud] = await Promise.all([
      this.prismaService.getAdminDatabaseStats(),
      this.cloudProviders.fetchProvider('postgres'),
    ])

    const diagnostics = this.telemetryService.getAdminDiagnostics()
    const memUsage = process.memoryUsage()

    const metrics: AdminFinopsMetric[] = [
      {
        label: 'Persistence Engine',
        value: dbStats.mode === 'postgresql' ? 'PostgreSQL 18' : 'In-Memory Fallback',
        hint:
          dbStats.databaseSizeBytes !== null
            ? `DB Size: ${formatBytes(dbStats.databaseSizeBytes)}`
            : 'No active SQL DB',
        tone: dbStats.mode === 'postgresql' ? 'success' : 'warning',
      },
      {
        label: 'Registered Users',
        value: String(dbStats.usersCount),
        hint: 'User accounts',
      },
      {
        label: 'Active Auth Sessions',
        value: String(dbStats.activeSessionsCount),
        hint: 'Unrevoked AuthSession rows',
      },
      {
        label: 'Article Metrics',
        value: String(dbStats.articleMetricsCount),
        hint: 'ArticleMetrics rows',
      },
      {
        label: 'System Event Logs',
        value: String(dbStats.systemEventsCount),
        hint: 'SystemEventLog rows',
      },
      {
        label: 'Active SSE Slots',
        value: `${diagnostics.activeSseStreams} / ${diagnostics.maxSseStreamsGlobal}`,
        hint: `Per-IP cap: ${diagnostics.maxSseStreamsPerIp}`,
        tone: diagnostics.activeSseStreams > diagnostics.maxSseStreamsGlobal * 0.8 ? 'warning' : 'success',
      },
      {
        label: 'Node.js Heap / RSS',
        value: `${formatBytes(memUsage.heapUsed)} / ${formatBytes(memUsage.rss)}`,
        hint: `Uptime: ${formatDurationSeconds(diagnostics.uptimeSeconds)}`,
      },
    ]

    if (neonCloud.status === 'ok') {
      metrics.push(...neonCloud.metrics)
    }

    const summary =
      dbStats.mode === 'postgresql'
        ? neonCloud.status === 'ok'
          ? `Prisma 7 PostgreSQL active (${formatBytes(dbStats.databaseSizeBytes)}) + Neon Cloud usage + Node.js runtime telemetry.`
          : `Prisma 7 PostgreSQL active (${formatBytes(dbStats.databaseSizeBytes)}) + Node.js runtime telemetry.`
        : 'PostgreSQL disconnected — showing bounded In-Memory store and Node.js runtime telemetry.'

    return {
      status: dbStats.mode === 'postgresql' ? 'ok' : 'degraded',
      summary,
      metrics,
      ...(neonCloud.items ? { items: neonCloud.items } : {}),
      ...(neonCloud.missingEnvKeys ? { missingEnvKeys: neonCloud.missingEnvKeys } : {}),
      dashboardUrl: neonCloud.dashboardUrl ?? this.cloudProviders.getDashboardUrl('postgres'),
    }
  }
}
