import { z } from 'zod'

export const SystemModeEnum = z.enum(['demo', 'development', 'production'])
export type SystemMode = z.infer<typeof SystemModeEnum>

export const PersistenceModeEnum = z.enum(['postgresql', 'in-memory-fallback'])
export type PersistenceMode = z.infer<typeof PersistenceModeEnum>

export const RateLimiterModeEnum = z.enum(['redis', 'in-memory'])
export type RateLimiterMode = z.infer<typeof RateLimiterModeEnum>

export const TelemetryModeEnum = z.enum(['tcp-microservice', 'in-process-fallback'])
export type TelemetryMode = z.infer<typeof TelemetryModeEnum>

export const SystemIntegrationsSchema = z.object({
  redisCache: z.boolean(),
  s3ObjectStorage: z.boolean(),
  telegramBotAuth: z.boolean(),
  sentryObservability: z.boolean(),
  posthogAnalytics: z.boolean(),
  aiAssistant: z.boolean(),
})
export type SystemIntegrations = z.infer<typeof SystemIntegrationsSchema>

export const OAUTH_PROVIDERS = {
  google: 'google',
  github: 'github',
  telegram: 'telegram',
} as const
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[keyof typeof OAUTH_PROVIDERS]

export const AUTH_OAUTH_QUERY_PARAMS = {
  authError: 'authError',
  redirect: 'redirect',
  locale: 'locale',
} as const

export const OAuthProvidersSchema = z.object({
  google: z.boolean(),
  github: z.boolean(),
  telegram: z.boolean(),
})
export type OAuthProviders = z.infer<typeof OAuthProvidersSchema>

/** Query-param error codes appended by the backend OAuth callback (/?authError=<code>). */
export const OAUTH_ERROR_CODES = [
  'oauth_failed',
  'oauth_cancelled',
  'oauth_email_unverified',
  'oauth_account_conflict',
  'oauth_not_configured',
] as const
export const OAuthErrorCodeSchema = z.enum(OAUTH_ERROR_CODES)
export type OAuthErrorCode = z.infer<typeof OAuthErrorCodeSchema>

export const SystemCapabilitiesSchema = z.object({
  status: z.literal('ok'),
  mode: SystemModeEnum,
  persistence: PersistenceModeEnum,
  rateLimiter: RateLimiterModeEnum,
  telemetryMode: TelemetryModeEnum,
  telemetryTcpConnected: z.boolean(),
  integrations: SystemIntegrationsSchema,
  oauthProviders: OAuthProvidersSchema.default({ google: false, github: false, telegram: false }),
  timestamp: z.iso.datetime(),
})
export type SystemCapabilities = z.infer<typeof SystemCapabilitiesSchema>
