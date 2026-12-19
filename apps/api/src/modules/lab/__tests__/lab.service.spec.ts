import { describe, expect, it, vi } from 'vitest'
import type { PrismaService } from '../../../prisma/prisma.service.js'
import type { RedisService } from '../../../redis/redis.service.js'
import { LabService } from '../lab.service.js'

function createMockRedis(ready: boolean) {
  const store = new Map<string, unknown>()
  return {
    isReady: vi.fn(() => ready),
    getJson: vi.fn(async (key: string) => (store.has(key) ? store.get(key) : null)),
    setJsonWithJitter: vi.fn(async (key: string, value: unknown) => {
      store.set(key, value)
      return true
    }),
  } as unknown as RedisService
}

function createMockPrisma(articleCount = 12) {
  const rows = Array.from({ length: articleCount }, (_, i) => ({ slug: `article-${i}` }))
  return {
    getAllArticleMetrics: vi.fn(async () => rows),
  } as unknown as PrismaService
}

describe('LabService (Redis Cache-Aside & Controlled Batch Throughput)', () => {
  it('returns MISS then HIT via Redis and respects bypassCache=true', async () => {
    const redis = createMockRedis(true)
    const prisma = createMockPrisma(14)
    const service = new LabService(redis, prisma)

    const first = await service.probeCacheAside('user-1', false)
    expect(first.cacheStatus).toBe('MISS')
    expect(first.backend).toBe('redis')
    expect(first.articleCount).toBe(14)
    expect(first.serverTiming).toContain('cache;desc="MISS"')

    const second = await service.probeCacheAside('user-1', false)
    expect(second.cacheStatus).toBe('HIT')
    expect(second.backend).toBe('redis')
    expect(second.articleCount).toBe(14)
    expect(prisma.getAllArticleMetrics).toHaveBeenCalledTimes(1)

    const bypassed = await service.probeCacheAside('user-1', true)
    expect(bypassed.cacheStatus).toBe('MISS')
    expect(prisma.getAllArticleMetrics).toHaveBeenCalledTimes(2)
  })

  it('gracefully falls back to bounded in-memory cache when Redis is unavailable', async () => {
    const redis = createMockRedis(false)
    const prisma = createMockPrisma(8)
    const service = new LabService(redis, prisma)

    const first = await service.probeCacheAside('user-2', false)
    expect(first.cacheStatus).toBe('MISS')
    expect(first.backend).toBe('in-memory-fallback')

    const second = await service.probeCacheAside('user-2', false)
    expect(second.cacheStatus).toBe('HIT')
    expect(second.backend).toBe('in-memory-fallback')
    expect(prisma.getAllArticleMetrics).toHaveBeenCalledTimes(1)
  })

  it('applies Token Bucket backpressure accurately across 5 000 synthetic events', async () => {
    const redis = createMockRedis(true)
    const prisma = createMockPrisma()
    const service = new LabService(redis, prisma)

    const result = await service.runBatchThroughputBenchmark('user-1', {
      eventCount: 5_000,
      bucketCapacity: 1_000,
      refillPerChunk: 100,
    })

    expect(result.eventCount).toBe(5_000)
    expect(result.acceptedCount + result.throttledCount).toBe(5_000)
    // 20 chunks of 250: initial capacity 1000 + 19 refills * 100 = 2900 accepted, 2100 throttled
    expect(result.acceptedCount).toBe(2_900)
    expect(result.throttledCount).toBe(2_100)
    expect(result.eventsPerSec).toBeGreaterThan(0)
    expect(result.p95ChunkMs).toBeGreaterThanOrEqual(result.p50ChunkMs)
    expect(result.backend).toBe('redis')
  })

  it('coalesces concurrent stampede callers onto 1 origin fetch with 1 Redis snapshot write', async () => {
    const redis = createMockRedis(true)
    const prisma = createMockPrisma()
    const service = new LabService(redis, prisma)

    const result = await service.runStampedeProbe('user-1', {
      concurrentRequests: 20,
      originLatencyMs: 15,
      skuCode: 'SKU-00001',
    })

    expect(result.skuCode).toBe('SKU-00001')
    expect(result.dbPoolSize).toBe(5)
    expect(result.naive.originCalls).toBe(20)
    expect(result.naive.coalescedCallers).toBe(0)
    expect(result.singleFlight.originCalls).toBe(1)
    expect(result.singleFlight.coalescedCallers).toBe(19)
    expect(result.dbLoadReductionFactor).toBe(20)
    expect(result.naive.p95LatencyMs).toBeGreaterThan(result.singleFlight.p95LatencyMs)
    expect(result.p95SpeedupFactor).toBeGreaterThan(1)
    expect(result.backend).toBe('redis')
    expect(redis.setJsonWithJitter).toHaveBeenCalledTimes(1)
    expect(prisma.getAllArticleMetrics).not.toHaveBeenCalled()
  })

  it('runs stampede probe in in-memory-fallback mode without Redis writes when Redis is unavailable', async () => {
    const redis = createMockRedis(false)
    const prisma = createMockPrisma()
    const service = new LabService(redis, prisma)

    const result = await service.runStampedeProbe('user-2', {
      concurrentRequests: 15,
      originLatencyMs: 15,
      skuCode: 'SKU-00007',
    })

    expect(result.backend).toBe('in-memory-fallback')
    expect(result.singleFlight.originCalls).toBe(1)
    expect(result.singleFlight.coalescedCallers).toBe(14)
    expect(redis.setJsonWithJitter).not.toHaveBeenCalled()
  })
})
