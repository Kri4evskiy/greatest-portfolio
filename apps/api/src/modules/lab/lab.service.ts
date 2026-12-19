import { performance } from 'node:perf_hooks'
import { Inject, Injectable } from '@nestjs/common'
import type {
  RedisBatchBenchmarkRequest,
  RedisBatchBenchmarkResponse,
  RedisProbeBackend,
  RedisProbeCacheStatus,
  RedisProbeResponse,
  StorefrontStampedeRequest,
  StorefrontStampedeResponse,
} from '@repo/shared-schemas'
import { PrismaService } from '../../prisma/prisma.service.js'
import { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'

const LAB_PROBE_TTL_SECONDS = 15
const LAB_BATCH_SUMMARY_TTL_SECONDS = 30
const LAB_STAMPEDE_TTL_SECONDS = 30
const STAMPEDE_DB_POOL_SIZE = 5
const BENCHMARK_CHUNK_SIZE = 250
const MAX_FALLBACK_CACHE_ENTRIES = 100

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/**
 * Lightweight FIFO semaphore modeling a bounded Postgres connection pool (e.g. `pg.Pool max: 5`
 * on Render Free / Neon) so stampede simulations show real queuing latency without hitting SQL.
 */
function createAsyncPool(limit: number) {
  let active = 0
  const waiters: Array<() => void> = []

  const release = () => {
    active -= 1
    const next = waiters.shift()
    if (next) {
      active += 1
      next()
    }
  }

  return {
    async run<T>(task: () => Promise<T>): Promise<T> {
      if (active >= limit) {
        await new Promise<void>((resolve) => {
          waiters.push(resolve)
        })
      } else {
        active += 1
      }
      try {
        return await task()
      } finally {
        release()
      }
    },
  }
}

interface ProbeCachePayload {
  readonly articleCount: number
  readonly cachedAt: string
}

interface FallbackCacheEntry {
  readonly payload: ProbeCachePayload
  readonly expiresAt: number
}

function roundMetric(value: number, decimals = 2): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function percentile(sortedValues: readonly number[], p: number): number {
  if (sortedValues.length === 0) {
    return 0
  }
  const idx = Math.min(sortedValues.length - 1, Math.max(0, Math.ceil((p / 100) * sortedValues.length) - 1))
  return sortedValues[idx] ?? 0
}

@Injectable()
export class LabService {
  private readonly fallbackProbeCache = new Map<string, FallbackCacheEntry>()

  constructor(
    @Inject(RedisService)
    private readonly redis: RedisService,
    @Inject(PrismaService)
    private readonly prisma: PrismaService,
  ) {}

  async probeCacheAside(actorKey: string, bypassCache: boolean): Promise<RedisProbeResponse> {
    const startedAt = performance.now()
    const cacheKey = REDIS_KEYS.labRedisProbe(actorKey)
    const redisReady = this.redis.isReady()
    const backend: RedisProbeBackend = redisReady ? 'redis' : 'in-memory-fallback'

    let cached: ProbeCachePayload | null = null
    if (!bypassCache) {
      cached = redisReady ? await this.redis.getJson<ProbeCachePayload>(cacheKey) : this.getFallbackCache(cacheKey)
    }

    let cacheStatus: RedisProbeCacheStatus
    let articleCount: number

    if (cached) {
      cacheStatus = 'HIT'
      articleCount = cached.articleCount
    } else {
      cacheStatus = 'MISS'
      const metrics = await this.prisma.getAllArticleMetrics()
      articleCount = metrics.length
      const payload: ProbeCachePayload = {
        articleCount,
        cachedAt: new Date().toISOString(),
      }
      if (redisReady) {
        await this.redis.setJsonWithJitter(cacheKey, payload, LAB_PROBE_TTL_SECONDS)
      } else {
        this.setFallbackCache(cacheKey, payload)
      }
    }

    const durationMs = roundMetric(performance.now() - startedAt, 2)
    const serverTiming = `cache;desc="${cacheStatus}";dur=${durationMs}, backend;desc="${backend}"`

    return {
      cacheStatus,
      backend,
      durationMs,
      serverTiming,
      ttlSeconds: LAB_PROBE_TTL_SECONDS,
      articleCount,
      timestamp: new Date().toISOString(),
    }
  }

  async runBatchThroughputBenchmark(
    actorKey: string,
    input: RedisBatchBenchmarkRequest,
  ): Promise<RedisBatchBenchmarkResponse> {
    const heapBeforeBytes = process.memoryUsage().heapUsed
    const startedAt = performance.now()

    let tokens = input.bucketCapacity
    let acceptedCount = 0
    let throttledCount = 0
    let checksum = 0
    const chunkDurationsMs: number[] = []

    const totalChunks = Math.ceil(input.eventCount / BENCHMARK_CHUNK_SIZE)
    for (let chunkIdx = 0; chunkIdx < totalChunks; chunkIdx += 1) {
      const chunkStart = performance.now()
      const remaining = input.eventCount - chunkIdx * BENCHMARK_CHUNK_SIZE
      const chunkSize = Math.min(BENCHMARK_CHUNK_SIZE, remaining)

      if (chunkIdx > 0) {
        tokens = Math.min(input.bucketCapacity, tokens + input.refillPerChunk)
      }

      const acceptedInChunk = Math.min(chunkSize, tokens)
      tokens -= acceptedInChunk
      acceptedCount += acceptedInChunk
      throttledCount += chunkSize - acceptedInChunk

      // Deterministic lightweight CPU work representing event validation + metric aggregation
      for (let i = 0; i < acceptedInChunk; i += 1) {
        const seq = chunkIdx * BENCHMARK_CHUNK_SIZE + i + 1
        checksum = (checksum + ((seq * 2654435761) >>> 0)) % 1_000_000_007
      }

      chunkDurationsMs.push(performance.now() - chunkStart)
    }

    const totalDurationMs = Math.max(0.05, roundMetric(performance.now() - startedAt, 2))
    const heapAfterBytes = process.memoryUsage().heapUsed
    const ramDeltaMb = roundMetric((heapAfterBytes - heapBeforeBytes) / (1024 * 1024), 3)

    const sortedChunks = [...chunkDurationsMs].sort((a, b) => a - b)
    const p50ChunkMs = roundMetric(percentile(sortedChunks, 50), 3)
    const p95ChunkMs = roundMetric(percentile(sortedChunks, 95), 3)
    const eventsPerSec = Math.round((input.eventCount / totalDurationMs) * 1000)

    const redisReady = this.redis.isReady()
    const backend: RedisProbeBackend = redisReady ? 'redis' : 'in-memory-fallback'

    if (redisReady) {
      await this.redis.setJsonWithJitter(
        REDIS_KEYS.labBatchSummary(actorKey),
        {
          eventCount: input.eventCount,
          acceptedCount,
          throttledCount,
          eventsPerSec,
          checksum,
        },
        LAB_BATCH_SUMMARY_TTL_SECONDS,
      )
    }

    return {
      eventCount: input.eventCount,
      acceptedCount,
      throttledCount,
      totalDurationMs,
      eventsPerSec,
      p50ChunkMs,
      p95ChunkMs,
      ramDeltaMb,
      backend,
      timestamp: new Date().toISOString(),
    }
  }

  /**
   * Free-Tier-safe Cache Stampede (Thundering Herd) vs Single-Flight comparison:
   * runs both arms inside 1 POST request against a simulated `pg.Pool max: 5` semaphore
   * (0 Neon SQL queries, at most 1 Redis snapshot write) and returns real p50/p95 queuing latency.
   */
  async runStampedeProbe(actorKey: string, input: StorefrontStampedeRequest): Promise<StorefrontStampedeResponse> {
    // Arm 1: Naive (no Single-Flight) — every concurrent caller hits the origin pool
    const naivePool = createAsyncPool(STAMPEDE_DB_POOL_SIZE)
    let naiveOriginCalls = 0
    const naiveStartedAt = performance.now()
    const naiveLatencies = await Promise.all(
      Array.from({ length: input.concurrentRequests }, async () => {
        const callerStart = performance.now()
        await naivePool.run(async () => {
          naiveOriginCalls += 1
          await delayMs(input.originLatencyMs)
        })
        return performance.now() - callerStart
      }),
    )
    const naiveTotalDurationMs = roundMetric(performance.now() - naiveStartedAt, 2)
    const sortedNaive = [...naiveLatencies].sort((a, b) => a - b)
    const naiveP50 = roundMetric(percentile(sortedNaive, 50), 2)
    const naiveP95 = roundMetric(percentile(sortedNaive, 95), 2)

    // Arm 2: Single-Flight — concurrent callers for the same hot SKU coalesce onto 1 in-flight Promise
    const sfPool = createAsyncPool(STAMPEDE_DB_POOL_SIZE)
    const inFlight = new Map<string, Promise<void>>()
    let sfOriginCalls = 0
    let sfCoalesced = 0
    const sfStartedAt = performance.now()
    const sfLatencies = await Promise.all(
      Array.from({ length: input.concurrentRequests }, async () => {
        const callerStart = performance.now()
        const existing = inFlight.get(input.skuCode)
        if (existing) {
          sfCoalesced += 1
          await existing
        } else {
          const flightPromise = sfPool
            .run(async () => {
              sfOriginCalls += 1
              await delayMs(input.originLatencyMs)
            })
            .finally(() => {
              inFlight.delete(input.skuCode)
            })
          inFlight.set(input.skuCode, flightPromise)
          await flightPromise
        }
        return performance.now() - callerStart
      }),
    )
    const sfTotalDurationMs = roundMetric(performance.now() - sfStartedAt, 2)
    const sortedSf = [...sfLatencies].sort((a, b) => a - b)
    const sfP50 = roundMetric(percentile(sortedSf, 50), 2)
    const sfP95 = roundMetric(percentile(sortedSf, 95), 2)

    const dbLoadReductionFactor = roundMetric(naiveOriginCalls / Math.max(1, sfOriginCalls), 1)
    const p95SpeedupFactor = roundMetric(naiveP95 / Math.max(0.1, sfP95), 1)

    const redisReady = this.redis.isReady()
    const backend: RedisProbeBackend = redisReady ? 'redis' : 'in-memory-fallback'

    if (redisReady) {
      await this.redis.setJsonWithJitter(
        REDIS_KEYS.labStorefrontStampede(actorKey, input.skuCode),
        {
          skuCode: input.skuCode,
          concurrentRequests: input.concurrentRequests,
          dbLoadReductionFactor,
          p95SpeedupFactor,
        },
        LAB_STAMPEDE_TTL_SECONDS,
      )
    }

    const serverTiming = `naive;dur=${naiveTotalDurationMs}, singleflight;dur=${sfTotalDurationMs}, pool;desc="max=${STAMPEDE_DB_POOL_SIZE}"`

    return {
      skuCode: input.skuCode,
      concurrentRequests: input.concurrentRequests,
      originLatencyMs: input.originLatencyMs,
      dbPoolSize: STAMPEDE_DB_POOL_SIZE,
      naive: {
        originCalls: naiveOriginCalls,
        coalescedCallers: 0,
        totalDurationMs: naiveTotalDurationMs,
        p50LatencyMs: naiveP50,
        p95LatencyMs: naiveP95,
      },
      singleFlight: {
        originCalls: sfOriginCalls,
        coalescedCallers: sfCoalesced,
        totalDurationMs: sfTotalDurationMs,
        p50LatencyMs: sfP50,
        p95LatencyMs: sfP95,
      },
      dbLoadReductionFactor,
      p95SpeedupFactor,
      serverTiming,
      backend,
      cacheTtlSeconds: LAB_STAMPEDE_TTL_SECONDS,
      timestamp: new Date().toISOString(),
    }
  }

  private getFallbackCache(key: string): ProbeCachePayload | null {
    const entry = this.fallbackProbeCache.get(key)
    if (!entry) {
      return null
    }
    if (Date.now() > entry.expiresAt) {
      this.fallbackProbeCache.delete(key)
      return null
    }
    return entry.payload
  }

  private setFallbackCache(key: string, payload: ProbeCachePayload): void {
    if (this.fallbackProbeCache.size >= MAX_FALLBACK_CACHE_ENTRIES && !this.fallbackProbeCache.has(key)) {
      const oldestKey = this.fallbackProbeCache.keys().next().value
      if (oldestKey) {
        this.fallbackProbeCache.delete(oldestKey)
      }
    }
    this.fallbackProbeCache.set(key, {
      payload,
      expiresAt: Date.now() + LAB_PROBE_TTL_SECONDS * 1000,
    })
  }
}
