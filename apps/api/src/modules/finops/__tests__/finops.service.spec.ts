import 'reflect-metadata'
import { ROLES } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import type { FinopsCloudConfig } from '../../../config/app.config.js'
import type { PrismaService } from '../../../prisma/prisma.service.js'
import type { RedisService } from '../../../redis/redis.service.js'
import { ROLES_KEY } from '../../auth/decorators/roles.decorator.js'
import type { TelemetryService } from '../../telemetry/telemetry.service.js'
import { CloudFinopsProvidersService } from '../cloud-finops-providers.service.js'
import { FinopsController } from '../finops.controller.js'
import { FINOPS_CACHE_TTL_SECONDS, FINOPS_DEGRADED_CACHE_TTL_SECONDS, FinopsService } from '../finops.service.js'

const EMPTY_FINOPS_CONFIG: FinopsCloudConfig = {
  upstashEmail: undefined,
  upstashApiKey: undefined,
  upstashDbId: undefined,
  neonApiKey: undefined,
  neonProjectId: undefined,
  renderApiKey: undefined,
  renderServiceId: undefined,
  vercelApiToken: undefined,
  vercelProjectId: undefined,
  sentryFinopsToken: undefined,
  sentryOrg: 'kri4evskiy',
  posthogPersonalApiKey: undefined,
  posthogProjectId: undefined,
}

function createMocks() {
  const redisStore = new Map<string, unknown>()
  const lockSet = new Set<string>()

  const redisService = {
    isConfigured: vi.fn(() => true),
    isReady: vi.fn(() => true),
    getJson: vi.fn(async (key: string) => redisStore.get(key) ?? null),
    setJsonWithJitter: vi.fn(async (key: string, value: unknown) => {
      redisStore.set(key, value)
      return true
    }),
    setIfNotExists: vi.fn(async (key: string) => {
      if (lockSet.has(key)) {
        return false
      }
      lockSet.add(key)
      return true
    }),
    getServerInfoMetrics: vi.fn(async () => ({
      dbSize: 42,
      usedMemoryHuman: '1.25M',
      usedMemoryBytes: 1_310_720,
      keyspaceHits: 850,
      keyspaceMisses: 150,
      hitRatioPercent: 85,
      totalCommandsProcessed: 12_345,
    })),
  } as unknown as RedisService

  const prismaService = {
    getAdminDatabaseStats: vi.fn(async () => ({
      mode: 'postgresql' as const,
      databaseSizeBytes: 8_388_608,
      usersCount: 4,
      activeSessionsCount: 12,
      sessionsCount: 12,
      articleMetricsCount: 38,
      systemEventsCount: 140,
    })),
  } as unknown as PrismaService

  const telemetryService = {
    getAdminDiagnostics: vi.fn(() => ({
      status: 'ok' as const,
      activeSseStreams: 2,
      maxSseStreamsGlobal: 50,
      maxSseStreamsPerIp: 2,
      trackedSessionsInMemory: 3,
      trackedMetricsInMemory: 38,
      totalEventsProcessed: 140,
      databaseConnected: true,
      uptimeSeconds: 7_200,
      timestamp: '2026-12-05T08:00:00.000Z',
    })),
  } as unknown as TelemetryService

  return { redisService, prismaService, telemetryService, redisStore, lockSet }
}

describe('FinopsService & CloudFinopsProvidersService (Admin Cloud FinOps Control Plane)', () => {
  it('enforces @Roles(ROLES.ADMIN) metadata on FinopsController', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, FinopsController) as string[] | undefined
    expect(roles).toEqual([ROLES.ADMIN])
  })

  it('collects live Phase A Redis metrics on cache miss and serves 15m Redis cache on repeat reads', async () => {
    const { redisService, prismaService, telemetryService } = createMocks()
    const fetchSpy = vi.fn<typeof fetch>()
    const cloudProviders = CloudFinopsProvidersService.createForTest(EMPTY_FINOPS_CONFIG, fetchSpy)
    const service = new FinopsService(redisService, prismaService, telemetryService, cloudProviders)

    const first = await service.getProviderSnapshot('redis', false)
    expect(first.status).toBe('ok')
    expect(first.cacheSource).toBe('live')
    expect(first.ttlSeconds).toBe(FINOPS_CACHE_TTL_SECONDS)
    expect(first.metrics.some((m) => m.label === 'Redis Keys (DBSIZE)' && m.value === '42')).toBe(true)
    expect(first.metrics.some((m) => m.label === 'Cache Hit Ratio' && m.value === '85%')).toBe(true)
    // Upstash REST keys were not configured -> 0 external HTTP calls
    expect(fetchSpy).not.toHaveBeenCalled()

    const second = await service.getProviderSnapshot('redis', false)
    expect(second.cacheSource).toBe('redis')
    expect(redisService.getServerInfoMetrics).toHaveBeenCalledTimes(1)
  })

  it('enforces 60s manual refresh cooldown per provider to protect free-tier quotas', async () => {
    const { redisService, prismaService, telemetryService } = createMocks()
    const fetchSpy = vi.fn<typeof fetch>()
    const cloudProviders = CloudFinopsProvidersService.createForTest(EMPTY_FINOPS_CONFIG, fetchSpy)
    const service = new FinopsService(redisService, prismaService, telemetryService, cloudProviders)

    await service.getProviderSnapshot('postgres', false)
    expect(prismaService.getAdminDatabaseStats).toHaveBeenCalledTimes(1)

    // First manual refresh acquires 60s lock and fetches live
    const refreshed = await service.getProviderSnapshot('postgres', true)
    expect(refreshed.cacheSource).toBe('live')
    expect(prismaService.getAdminDatabaseStats).toHaveBeenCalledTimes(2)

    // Immediate second manual refresh is blocked by cooldown and serves cached snapshot
    const throttledRefresh = await service.getProviderSnapshot('postgres', true)
    expect(throttledRefresh.cacheSource).toBe('redis')
    expect(prismaService.getAdminDatabaseStats).toHaveBeenCalledTimes(2)
  })

  it('short-circuits unconfigured pure-cloud tabs with 0 Redis commands and 0 external HTTP calls', async () => {
    const { redisService, prismaService, telemetryService } = createMocks()
    const fetchSpy = vi.fn<typeof fetch>()
    const cloudProviders = CloudFinopsProvidersService.createForTest(EMPTY_FINOPS_CONFIG, fetchSpy)
    const service = new FinopsService(redisService, prismaService, telemetryService, cloudProviders)

    const renderTab = await service.getProviderSnapshot('render', false)
    expect(renderTab.status).toBe('not_configured')
    expect(renderTab.ttlSeconds).toBe(0)
    expect(renderTab.missingEnvKeys).toEqual(['RENDER_API_KEY', 'RENDER_SERVICE_ID'])

    const sentryTab = await service.getProviderSnapshot('sentry', false)
    expect(sentryTab.status).toBe('not_configured')
    expect(sentryTab.missingEnvKeys).toEqual(['SENTRY_FINOPS_TOKEN'])

    // Zero external calls and zero Upstash Redis commands spent on unconfigured tabs
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(redisService.getJson).not.toHaveBeenCalled()
    expect(redisService.setJsonWithJitter).not.toHaveBeenCalled()
  })

  it('degrades gracefully with a short 60s negative cache (not 15m) when an upstream cloud API times out', async () => {
    const { redisService, prismaService, telemetryService } = createMocks()
    const fetchSpy = vi.fn<typeof fetch>(async () => {
      throw new DOMException('Aborted due to 3s timeout', 'TimeoutError')
    })
    const cloudProviders = CloudFinopsProvidersService.createForTest(
      {
        ...EMPTY_FINOPS_CONFIG,
        vercelApiToken: 'secret-token-must-not-leak',
        vercelProjectId: 'prj_123',
      },
      fetchSpy,
    )
    const service = new FinopsService(redisService, prismaService, telemetryService, cloudProviders)

    const vercelTab = await service.getProviderSnapshot('vercel', false)
    expect(vercelTab.status).toBe('degraded')
    expect(vercelTab.ttlSeconds).toBe(FINOPS_DEGRADED_CACHE_TTL_SECONDS)
    expect(vercelTab.summary).toContain('timed out')
    expect(JSON.stringify(vercelTab)).not.toContain('secret-token-must-not-leak')
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(redisService.setJsonWithJitter).toHaveBeenCalledWith(
      'admin:finops:tab:vercel',
      expect.objectContaining({ status: 'degraded', ttlSeconds: FINOPS_DEGRADED_CACHE_TTL_SECONDS }),
      FINOPS_DEGRADED_CACHE_TTL_SECONDS,
      0.05,
    )
  })

  it('deduplicates concurrent cold reads for the same provider (single-flight)', async () => {
    const { redisService, prismaService, telemetryService } = createMocks()
    const fetchSpy = vi.fn<typeof fetch>()
    const cloudProviders = CloudFinopsProvidersService.createForTest(EMPTY_FINOPS_CONFIG, fetchSpy)
    const service = new FinopsService(redisService, prismaService, telemetryService, cloudProviders)

    const [first, second] = await Promise.all([
      service.getProviderSnapshot('postgres', false),
      service.getProviderSnapshot('postgres', false),
    ])

    expect(first.status).toBe('ok')
    expect(second.status).toBe('ok')
    expect(prismaService.getAdminDatabaseStats).toHaveBeenCalledTimes(1)
  })

  it('reads Upstash current_storage (250 MB limit) + read/write split and Sentry X-Hits totals accurately', async () => {
    const fetchSpy = vi.fn<typeof fetch>(async (input) => {
      const url = String(input)
      if (url.includes('api.upstash.com')) {
        return new Response(
          JSON.stringify({
            total_monthly_requests: 3505,
            total_monthly_read_requests: 1707,
            total_monthly_write_requests: 1798,
            current_storage: 673,
            total_monthly_bandwidth: 1_048_576,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }

      if (url.includes('workfolio-web')) {
        return new Response(
          JSON.stringify([
            {
              title: 'TypeError: chunk load',
              shortId: 'WEB-1',
              count: '14',
              level: 'error',
              lastSeen: '2026-12-05T08:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json', 'x-hits': '12' } },
        )
      }

      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'x-hits': '0' },
      })
    })

    const cloudProviders = CloudFinopsProvidersService.createForTest(
      {
        ...EMPTY_FINOPS_CONFIG,
        upstashEmail: 'ops@example.com',
        upstashApiKey: 'upstash-key',
        upstashDbId: 'db-eu-1',
        sentryFinopsToken: 'sntrys_readonly_token',
        sentryOrg: 'kri4evskiy',
      },
      fetchSpy,
    )

    const upstash = await cloudProviders.fetchProvider('redis')
    expect(upstash.status).toBe('ok')
    expect(upstash.metrics.find((m) => m.label === 'Upstash Storage')).toMatchObject({
      value: '673 B',
      hint: 'Free-tier limit: 250 MB',
    })
    expect(upstash.metrics.find((m) => m.label === 'Upstash Monthly Cmds')?.hint).toContain('1,707 R / 1,798 W')

    const sentry = await cloudProviders.fetchProvider('sentry')
    expect(sentry.status).toBe('ok')
    expect(sentry.metrics.find((m) => m.label === 'Unresolved Issues')?.value).toBe('12')
    expect(sentry.items?.[0]?.subtitle).toBe('workfolio-web · WEB-1')
  })
})
