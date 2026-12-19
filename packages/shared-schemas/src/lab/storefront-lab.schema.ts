import { z } from 'zod'
import { RedisProbeBackendEnum } from './redis-lab.schema.js'

export const StorefrontStampedeRequestSchema = z.object({
  concurrentRequests: z.coerce.number().int().min(10).max(50).default(50),
  originLatencyMs: z.coerce.number().int().min(10).max(40).default(20),
  skuCode: z
    .string()
    .regex(/^SKU-\d{5}$/)
    .default('SKU-00001'),
})
export type StorefrontStampedeRequest = z.infer<typeof StorefrontStampedeRequestSchema>

export const StorefrontStampedeArmMetricsSchema = z.object({
  originCalls: z.number().int().positive(),
  coalescedCallers: z.number().int().nonnegative(),
  totalDurationMs: z.number().nonnegative(),
  p50LatencyMs: z.number().nonnegative(),
  p95LatencyMs: z.number().nonnegative(),
})
export type StorefrontStampedeArmMetrics = z.infer<typeof StorefrontStampedeArmMetricsSchema>

export const StorefrontStampedeResponseSchema = z.object({
  skuCode: z.string().min(1),
  concurrentRequests: z.number().int().positive(),
  originLatencyMs: z.number().int().positive(),
  dbPoolSize: z.number().int().positive(),
  naive: StorefrontStampedeArmMetricsSchema,
  singleFlight: StorefrontStampedeArmMetricsSchema,
  dbLoadReductionFactor: z.number().positive(),
  p95SpeedupFactor: z.number().positive(),
  serverTiming: z.string().min(1),
  backend: RedisProbeBackendEnum,
  cacheTtlSeconds: z.number().int().positive(),
  timestamp: z.iso.datetime(),
})
export type StorefrontStampedeResponse = z.infer<typeof StorefrontStampedeResponseSchema>
