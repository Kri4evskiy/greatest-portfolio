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

export const RwaProtocolEnum = z.enum(['ondo-finance', 'blackrock-buidl', 'centrifuge'])
export type RwaProtocol = z.infer<typeof RwaProtocolEnum>

export const RwaRangeEnum = z.enum(['30d', '90d', '180d'])
export type RwaRange = z.infer<typeof RwaRangeEnum>

export const RwaCircuitStateEnum = z.enum(['CLOSED', 'OPEN', 'HALF_OPEN'])
export type RwaCircuitState = z.infer<typeof RwaCircuitStateEnum>

export const RwaDataSourceEnum = z.enum(['defillama-live', 'redis-cache', 'synthetic-fallback'])
export type RwaDataSource = z.infer<typeof RwaDataSourceEnum>

export const RwaMetricsQuerySchema = z.object({
  protocol: RwaProtocolEnum.default('ondo-finance'),
  range: RwaRangeEnum.default('90d'),
})
export type RwaMetricsQuery = z.infer<typeof RwaMetricsQuerySchema>

export const RwaDataPointSchema = z.object({
  date: z.string().min(10).max(10),
  timestamp: z.number().int().positive(),
  tvlUsd: z.number().nonnegative(),
  apyPct: z.number().nonnegative(),
})
export type RwaDataPoint = z.infer<typeof RwaDataPointSchema>

export const RwaMetricsResponseSchema = z.object({
  protocol: RwaProtocolEnum,
  protocolName: z.string().min(1),
  assetClass: z.string().min(1),
  chain: z.string().min(1),
  range: RwaRangeEnum,
  source: RwaDataSourceEnum,
  circuitState: RwaCircuitStateEnum,
  cacheTtlSeconds: z.number().int().positive(),
  durationMs: z.number().nonnegative(),
  latestTvlUsd: z.number().nonnegative(),
  changePct: z.number(),
  currentApyPct: z.number().nonnegative(),
  points: z.array(RwaDataPointSchema).min(2),
  timestamp: z.iso.datetime(),
})
export type RwaMetricsResponse = z.infer<typeof RwaMetricsResponseSchema>

export const SiweVerifyRequestSchema = z.object({
  message: z.string().trim().min(20).max(2_000),
  expectedDomain: z.string().trim().min(1).max(255).optional(),
})
export type SiweVerifyRequest = z.infer<typeof SiweVerifyRequestSchema>

export const SiweParsedFieldsSchema = z.object({
  domain: z.string(),
  address: z.string(),
  uri: z.string(),
  version: z.string(),
  chainId: z.number().int().positive(),
  nonce: z.string(),
  issuedAt: z.string(),
  expirationTime: z.string().nullable(),
})
export type SiweParsedFields = z.infer<typeof SiweParsedFieldsSchema>

export const SiweVerifyResponseSchema = z.object({
  valid: z.boolean(),
  checks: z.object({
    formatValid: z.boolean(),
    addressValid: z.boolean(),
    domainMatches: z.boolean(),
    versionValid: z.boolean(),
    notExpired: z.boolean(),
  }),
  parsed: SiweParsedFieldsSchema.nullable(),
  errorReason: z.string().nullable(),
})
export type SiweVerifyResponse = z.infer<typeof SiweVerifyResponseSchema>
