import { z } from 'zod'

export const RedisProbeQuerySchema = z.object({
  bypassCache: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((val) => val === true || val === 'true' || val === '1'),
})
export type RedisProbeQuery = z.infer<typeof RedisProbeQuerySchema>

export const RedisProbeCacheStatusEnum = z.enum(['HIT', 'MISS'])
export type RedisProbeCacheStatus = z.infer<typeof RedisProbeCacheStatusEnum>

export const RedisProbeBackendEnum = z.enum(['redis', 'in-memory-fallback'])
export type RedisProbeBackend = z.infer<typeof RedisProbeBackendEnum>

export const RedisProbeResponseSchema = z.object({
  cacheStatus: RedisProbeCacheStatusEnum,
  backend: RedisProbeBackendEnum,
  durationMs: z.number().nonnegative(),
  serverTiming: z.string().min(1),
  ttlSeconds: z.number().int().positive(),
  articleCount: z.number().int().nonnegative(),
  timestamp: z.iso.datetime(),
})
export type RedisProbeResponse = z.infer<typeof RedisProbeResponseSchema>

export const RedisBatchBenchmarkRequestSchema = z.object({
  eventCount: z.coerce.number().int().min(100).max(5_000).default(5_000),
  bucketCapacity: z.coerce.number().int().min(100).max(5_000).default(1_500),
  refillPerChunk: z.coerce.number().int().min(25).max(1_000).default(150),
})
export type RedisBatchBenchmarkRequest = z.infer<typeof RedisBatchBenchmarkRequestSchema>

export const RedisBatchBenchmarkResponseSchema = z.object({
  eventCount: z.number().int().positive(),
  acceptedCount: z.number().int().nonnegative(),
  throttledCount: z.number().int().nonnegative(),
  totalDurationMs: z.number().nonnegative(),
  eventsPerSec: z.number().nonnegative(),
  p50ChunkMs: z.number().nonnegative(),
  p95ChunkMs: z.number().nonnegative(),
  ramDeltaMb: z.number(),
  backend: RedisProbeBackendEnum,
  timestamp: z.iso.datetime(),
})
export type RedisBatchBenchmarkResponse = z.infer<typeof RedisBatchBenchmarkResponseSchema>
