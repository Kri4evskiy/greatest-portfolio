import { z } from 'zod'

export const ADMIN_FINOPS_PROVIDERS = ['redis', 'postgres', 'render', 'vercel', 'sentry', 'posthog'] as const

export const AdminFinopsProviderEnum = z.enum(ADMIN_FINOPS_PROVIDERS)
export type AdminFinopsProvider = z.infer<typeof AdminFinopsProviderEnum>

export const AdminFinopsStatusEnum = z.enum(['ok', 'degraded', 'not_configured'])
export type AdminFinopsStatus = z.infer<typeof AdminFinopsStatusEnum>

export const AdminFinopsToneEnum = z.enum(['default', 'success', 'warning', 'destructive'])
export type AdminFinopsTone = z.infer<typeof AdminFinopsToneEnum>

export const AdminFinopsMetricSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
  hint: z.string().optional(),
  tone: AdminFinopsToneEnum.optional(),
})
export type AdminFinopsMetric = z.infer<typeof AdminFinopsMetricSchema>

export const AdminFinopsListItemSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  badge: z.string().optional(),
  timestamp: z.string().optional(),
  tone: AdminFinopsToneEnum.optional(),
})
export type AdminFinopsListItem = z.infer<typeof AdminFinopsListItemSchema>

export const AdminFinopsTabResponseSchema = z.object({
  provider: AdminFinopsProviderEnum,
  status: AdminFinopsStatusEnum,
  cacheSource: z.enum(['redis', 'memory', 'live']),
  cachedAt: z.iso.datetime(),
  ttlSeconds: z.number().int().nonnegative(),
  summary: z.string(),
  metrics: z.array(AdminFinopsMetricSchema),
  items: z.array(AdminFinopsListItemSchema).optional(),
  missingEnvKeys: z.array(z.string()).optional(),
  dashboardUrl: z.string().optional(),
})
export type AdminFinopsTabResponse = z.infer<typeof AdminFinopsTabResponseSchema>

export const AdminFinopsQuerySchema = z.object({
  refresh: z
    .enum(['1', 'true', '0', 'false'])
    .optional()
    .transform((value) => value === '1' || value === 'true'),
})
export type AdminFinopsQuery = z.infer<typeof AdminFinopsQuerySchema>
