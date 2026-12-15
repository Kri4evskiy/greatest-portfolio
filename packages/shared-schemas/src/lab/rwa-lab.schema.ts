import { z } from 'zod'

export const RwaMarketPairEnum = z.enum(['PAXGUSDT', 'ONDOUSDT', 'ETHUSDT', 'BTCUSDT'])
export type RwaMarketPair = z.infer<typeof RwaMarketPairEnum>

export const RwaRangeEnum = z.enum(['30d', '90d', '180d'])
export type RwaRange = z.infer<typeof RwaRangeEnum>

export const RwaCircuitStateEnum = z.enum(['CLOSED', 'OPEN', 'HALF_OPEN'])
export type RwaCircuitState = z.infer<typeof RwaCircuitStateEnum>

export const RwaDataSourceEnum = z.enum(['binance-live', 'redis-cache', 'synthetic-fallback'])
export type RwaDataSource = z.infer<typeof RwaDataSourceEnum>

export const RwaMetricsQuerySchema = z.object({
  pair: RwaMarketPairEnum.default('PAXGUSDT'),
  range: RwaRangeEnum.default('90d'),
})
export type RwaMetricsQuery = z.infer<typeof RwaMetricsQuerySchema>

export const RwaDataPointSchema = z.object({
  date: z.string().min(10).max(10),
  timestamp: z.number().int().positive(),
  priceUsd: z.number().nonnegative(),
  volumeUsd: z.number().nonnegative(),
})
export type RwaDataPoint = z.infer<typeof RwaDataPointSchema>

export const RwaMetricsResponseSchema = z.object({
  pair: RwaMarketPairEnum,
  pairLabel: z.string().min(1),
  assetClass: z.string().min(1),
  chain: z.string().min(1),
  range: RwaRangeEnum,
  source: RwaDataSourceEnum,
  circuitState: RwaCircuitStateEnum,
  cacheTtlSeconds: z.number().int().positive(),
  durationMs: z.number().nonnegative(),
  latestPriceUsd: z.number().nonnegative(),
  changePct: z.number(),
  latestVolumeUsd: z.number().nonnegative(),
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
