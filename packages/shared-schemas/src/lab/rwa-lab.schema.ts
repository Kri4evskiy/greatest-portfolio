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
  bypassCache: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .optional()
    .transform((val) => val === true || val === 'true' || val === '1'),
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
