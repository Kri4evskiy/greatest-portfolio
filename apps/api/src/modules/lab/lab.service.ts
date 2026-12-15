import { performance } from 'node:perf_hooks'
import { Inject, Injectable } from '@nestjs/common'
import type {
  RedisBatchBenchmarkRequest,
  RedisBatchBenchmarkResponse,
  RedisProbeBackend,
  RedisProbeCacheStatus,
  RedisProbeResponse,
} from '@repo/shared-schemas'
import { PrismaService } from '../../prisma/prisma.service.js'
import { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'

const LAB_PROBE_TTL_SECONDS = 15
const LAB_BATCH_SUMMARY_TTL_SECONDS = 30
const BENCHMARK_CHUNK_SIZE = 250
const MAX_FALLBACK_CACHE_ENTRIES = 100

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
