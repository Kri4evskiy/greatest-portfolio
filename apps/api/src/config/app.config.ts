import { AI_CHAT_LIMITS, DEFAULT_DEV_JWT_SECRET, resolveJwtSecret, type SystemIntegrations } from '@repo/shared-schemas'
import { z } from 'zod'

const DEFAULT_POSTHOG_HOST = 'https://eu.i.posthog.com'
const MIN_PROD_JWT_SECRET_LENGTH = 32
const MAX_AI_GLOBAL_DAILY_LIMIT = 5_000
const DEFAULT_AI_MODELS = {
  groq: 'qwen/qwen3.8-27b',
  openRouter: 'openrouter/free',
  cloudflare: '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
  nvidiaNim: 'meta/llama-3.3-70b-instruct',
} as const

const INTERNAL_PLAINTEXT_REDIS_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '::1',
  '[::1]',
  'redis',
  'workfolio-redis',
  'workfolio-redis-prod',
])

const OptionalUrlSchema = z
  .string()
  .trim()
  .optional()
  .refine((val) => !val || z.url().safeParse(val).success, {
    message: 'Must be a valid URL when set',
  })

const OptionalRedisUrlSchema = z
  .string()
  .trim()
  .optional()
  .refine(
    (val) => {
      if (!val) {
        return true
      }
      try {
        const parsed = new URL(val)
        return (parsed.protocol === 'redis:' || parsed.protocol === 'rediss:') && parsed.hostname.length > 0
      } catch {
        return false
      }
    },
    {
      message: 'Must be a valid redis:// or rediss:// URL when set',
    },
  )

const OptionalPositiveIntSchema = z
  .string()
  .trim()
  .optional()
  .transform((val) => {
    if (!val) {
      return undefined
    }
    const parsed = Number.parseInt(val, 10)
    return Number.isSafeInteger(parsed) && parsed > 0 && String(parsed) === val ? parsed : Number.NaN
  })
  .refine((val) => val === undefined || !Number.isNaN(val), {
    message: 'Must be a positive integer when set',
  })

const AppEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  WORKFOLIO_DEMO_MODE: z.enum(['true', 'false']).optional().default('false'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),
  WEB_ORIGIN: z.string().trim().min(1).default('http://localhost:3000'),
  JWT_SECRET: z.string().trim().optional(),
  TELEMETRY_MS_HOST: z.string().trim().min(1).default('127.0.0.1'),
  TELEMETRY_MS_PORT: z.coerce.number().int().min(1).max(65535).default(4001),
  TELEMETRY_MS_AUTH_TOKEN: z.string().trim().optional(),
  SENTRY_DSN: OptionalUrlSchema,
  SENTRY_ENABLE_IN_DEV: z.enum(['true', 'false']).optional().default('false'),
  SENTRY_WEBHOOK_SECRET: z.string().trim().optional(),
  POSTHOG_API_KEY: z.string().trim().optional(),
  POSTHOG_HOST: OptionalUrlSchema,
  POSTHOG_ENABLE_IN_DEV: z.enum(['true', 'false']).optional().default('false'),
  POSTHOG_WEBHOOK_SECRET: z.string().trim().optional(),
  REDIS_URL: OptionalRedisUrlSchema,
  S3_ENDPOINT: z.string().trim().optional(),
  S3_BUCKET: z.string().trim().optional(),
  S3_ACCESS_KEY_ID: z.string().trim().optional(),
  S3_SECRET_ACCESS_KEY: z.string().trim().optional(),
  TELEGRAM_BOT_TOKEN: z.string().trim().optional(),
  TELEGRAM_ADMIN_CHAT_ID: z.string().trim().optional(),
  TELEGRAM_ERRORS_THREAD_ID: OptionalPositiveIntSchema,
  TELEGRAM_VISITORS_THREAD_ID: OptionalPositiveIntSchema,
  TELEGRAM_ALERTS_THREAD_ID: OptionalPositiveIntSchema,
  // Optional Transactional Email (strictly HTTPS 443: Brevo; Render Free blocks SMTP ports 25/465/587)
  MAIL_PROVIDER: z.enum(['auto', 'brevo', 'console']).optional().default('auto'),
  MAIL_FROM: z.string().trim().optional(),
  BREVO_API_KEY: z.string().trim().optional(),
  MAIL_ENABLE_IN_DEV: z.enum(['true', 'false']).optional().default('false'),
  // Optional Social OAuth 2.0 / OIDC (Authorization Code + PKCE, strictly server-side)
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
  GITHUB_CLIENT_ID: z.string().trim().optional(),
  GITHUB_CLIENT_SECRET: z.string().trim().optional(),
  // Optional Read-Only Cloud FinOps credentials (strictly ADMIN-only, 15m Redis cache, 0 idle polling)
  UPSTASH_EMAIL: z.string().trim().optional(),
  UPSTASH_API_KEY: z.string().trim().optional(),
  UPSTASH_DB_ID: z.string().trim().optional(),
  NEON_API_KEY: z.string().trim().optional(),
  NEON_PROJECT_ID: z.string().trim().optional(),
  RENDER_API_KEY: z.string().trim().optional(),
  RENDER_SERVICE_ID: z.string().trim().optional(),
  VERCEL_API_TOKEN: z.string().trim().optional(),
  VERCEL_PROJECT_ID: z.string().trim().optional(),
  SENTRY_FINOPS_TOKEN: z.string().trim().optional(),
  SENTRY_ORG: z.string().trim().optional(),
  POSTHOG_PERSONAL_API_KEY: z.string().trim().optional(),
  POSTHOG_PROJECT_ID: z.string().trim().optional(),
  // Optional Provider-Agnostic AI Assistant Gateway & Cloudflare Turnstile ($0/mo free tiers)
  GROQ_API_KEY: z.string().trim().optional(),
  GROQ_MODEL: z.string().trim().optional(),
  OPENROUTER_API_KEY: z.string().trim().optional(),
  OPENROUTER_MODEL: z.string().trim().optional(),
  CLOUDFLARE_ACCOUNT_ID: z.string().trim().optional(),
  CLOUDFLARE_AI_TOKEN: z.string().trim().optional(),
  CLOUDFLARE_AI_MODEL: z.string().trim().optional(),
  NVIDIA_NIM_API_KEY: z.string().trim().optional(),
  NVIDIA_NIM_MODEL: z.string().trim().optional(),
  AI_GLOBAL_DAILY_LIMIT: OptionalPositiveIntSchema,
  TURNSTILE_SECRET_KEY: z.string().trim().optional(),
})

export type MailProviderPreference = 'auto' | 'brevo' | 'console'

export interface MailConfig {
  provider: MailProviderPreference
  from: string | undefined
  brevoApiKey: string | undefined
  isProduction: boolean
  enableExternalInDev: boolean
}

export interface OAuthProviderConfig {
  clientId: string
  clientSecret: string
}

export interface OAuthConfig {
  google: OAuthProviderConfig | undefined
  github: OAuthProviderConfig | undefined
}

export interface FinopsCloudConfig {
  upstashEmail: string | undefined
  upstashApiKey: string | undefined
  upstashDbId: string | undefined
  neonApiKey: string | undefined
  neonProjectId: string | undefined
  renderApiKey: string | undefined
  renderServiceId: string | undefined
  vercelApiToken: string | undefined
  vercelProjectId: string | undefined
  sentryFinopsToken: string | undefined
  sentryOrg: string
  posthogPersonalApiKey: string | undefined
  posthogProjectId: string | undefined
}

export interface AiGatewayConfig {
  groqApiKey: string | undefined
  groqModel: string
  openRouterApiKey: string | undefined
  openRouterModel: string
  cloudflareAccountId: string | undefined
  cloudflareAiToken: string | undefined
  cloudflareAiModel: string
  nvidiaNimApiKey: string | undefined
  nvidiaNimModel: string
  globalDailyLimit: number
  turnstileSecretKey: string | undefined
}

export interface TelegramTopicThreads {
  errors: number | undefined
  visitors: number | undefined
  alerts: number | undefined
}

export interface AppConfig {
  nodeEnv: 'development' | 'production' | 'test'
  isProduction: boolean
  isDemoMode: boolean
  port: number
  trustProxyHops: number
  webOrigin: string
  publicWebOrigin: string
  allowedOrigins: string[]
  jwtSecret: string
  telemetryMsHost: string
  telemetryMsPort: number
  telemetryMsAuthToken: string | undefined
  sentryDsn: string | undefined
  sentryEnabled: boolean
  sentryWebhookSecret: string | undefined
  posthogApiKey: string | undefined
  posthogHost: string
  posthogEnabled: boolean
  posthogWebhookSecret: string | undefined
  redisUrl: string | undefined
  telegramBotToken: string | undefined
  telegramAdminChatId: string | undefined
  telegramThreads: TelegramTopicThreads
  mail: MailConfig
  oauth: OAuthConfig
  finops: FinopsCloudConfig
  ai: AiGatewayConfig
  integrations: SystemIntegrations
}

/**
 * Validates and builds the typed application configuration from environment variables.
 * Rejects missing or default JWT secrets when NODE_ENV === 'production' (unless WORKFOLIO_DEMO_MODE === 'true').
 */
export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = AppEnvSchema.safeParse(env)
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
    throw new Error(`Invalid application environment configuration: ${details}`)
  }

  const data = parsed.data
  const isProduction = data.NODE_ENV === 'production'
  const isDemoMode = data.WORKFOLIO_DEMO_MODE === 'true'

  if (isProduction && !isDemoMode) {
    const rawSecret = data.JWT_SECRET ?? ''
    if (rawSecret.length < MIN_PROD_JWT_SECRET_LENGTH || rawSecret === DEFAULT_DEV_JWT_SECRET) {
      throw new Error(
        `Security violation: JWT_SECRET must be explicitly set to a non-default secret (>= ${MIN_PROD_JWT_SECRET_LENGTH} chars) when NODE_ENV=production`,
      )
    }

    if (data.REDIS_URL) {
      const parsedRedis = new URL(data.REDIS_URL)
      const normalizedHost = parsedRedis.hostname.toLowerCase()
      if (parsedRedis.protocol !== 'rediss:' && !INTERNAL_PLAINTEXT_REDIS_HOSTS.has(normalizedHost)) {
        throw new Error(
          'Security violation: REDIS_URL must use TLS (rediss://) for external Redis hosts when NODE_ENV=production',
        )
      }
    }
  } else if (isProduction && isDemoMode) {
    const rawSecret = data.JWT_SECRET ?? ''
    if (rawSecret.length > 0 && rawSecret.length < MIN_PROD_JWT_SECRET_LENGTH) {
      throw new Error(
        `Security violation: JWT_SECRET in WORKFOLIO_DEMO_MODE must be at least ${MIN_PROD_JWT_SECRET_LENGTH} characters`,
      )
    }
    console.warn(
      '[WORKFOLIO DEMO MODE] Running with local reviewer demo credentials. Use docker-compose.prod.yml with explicit secrets for real cloud deployments.',
    )
  }

  const configuredOrigins = data.WEB_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

  const allowedOrigins =
    isProduction && !isDemoMode
      ? configuredOrigins
      : Array.from(new Set([...configuredOrigins, 'http://localhost:3000', 'http://127.0.0.1:3000']))
  const publicWebOrigin = (configuredOrigins[0] ?? 'http://localhost:3000').replace(/\/+$/, '')

  const sentryDsn = data.SENTRY_DSN || undefined
  const sentryEnabled = Boolean(sentryDsn) && (isProduction || data.SENTRY_ENABLE_IN_DEV === 'true')
  const posthogApiKey = data.POSTHOG_API_KEY || undefined
  const posthogHost = data.POSTHOG_HOST || DEFAULT_POSTHOG_HOST
  const posthogEnabled = Boolean(posthogApiKey) && (isProduction || data.POSTHOG_ENABLE_IN_DEV === 'true')
  const redisUrl = data.REDIS_URL || undefined
  const telegramBotToken = data.TELEGRAM_BOT_TOKEN || undefined
  const telegramAdminChatId = data.TELEGRAM_ADMIN_CHAT_ID || undefined

  return {
    nodeEnv: data.NODE_ENV,
    isProduction,
    isDemoMode,
    port: data.PORT,
    trustProxyHops: data.TRUST_PROXY_HOPS,
    webOrigin: data.WEB_ORIGIN,
    publicWebOrigin,
    allowedOrigins,
    jwtSecret: resolveJwtSecret(data.JWT_SECRET),
    telemetryMsHost: data.TELEMETRY_MS_HOST,
    telemetryMsPort: data.TELEMETRY_MS_PORT,
    telemetryMsAuthToken: data.TELEMETRY_MS_AUTH_TOKEN || undefined,
    sentryDsn,
    sentryEnabled,
    sentryWebhookSecret: data.SENTRY_WEBHOOK_SECRET || undefined,
    posthogApiKey,
    posthogHost,
    posthogEnabled,
    posthogWebhookSecret: data.POSTHOG_WEBHOOK_SECRET || undefined,
    redisUrl,
    telegramBotToken,
    telegramAdminChatId,
    telegramThreads: {
      errors: data.TELEGRAM_ERRORS_THREAD_ID,
      visitors: data.TELEGRAM_VISITORS_THREAD_ID,
      alerts: data.TELEGRAM_ALERTS_THREAD_ID,
    },
    mail: {
      provider: data.MAIL_PROVIDER,
      from: data.MAIL_FROM || undefined,
      brevoApiKey: data.BREVO_API_KEY || undefined,
      isProduction: isProduction && !isDemoMode,
      enableExternalInDev: data.MAIL_ENABLE_IN_DEV === 'true',
    },
    oauth: {
      google:
        data.GOOGLE_CLIENT_ID && data.GOOGLE_CLIENT_SECRET
          ? { clientId: data.GOOGLE_CLIENT_ID, clientSecret: data.GOOGLE_CLIENT_SECRET }
          : undefined,
      github:
        data.GITHUB_CLIENT_ID && data.GITHUB_CLIENT_SECRET
          ? { clientId: data.GITHUB_CLIENT_ID, clientSecret: data.GITHUB_CLIENT_SECRET }
          : undefined,
    },
    finops: {
      upstashEmail: data.UPSTASH_EMAIL || undefined,
      upstashApiKey: data.UPSTASH_API_KEY || undefined,
      upstashDbId: data.UPSTASH_DB_ID || undefined,
      neonApiKey: data.NEON_API_KEY || undefined,
      neonProjectId: data.NEON_PROJECT_ID || undefined,
      renderApiKey: data.RENDER_API_KEY || undefined,
      renderServiceId: data.RENDER_SERVICE_ID || undefined,
      vercelApiToken: data.VERCEL_API_TOKEN || undefined,
      vercelProjectId: data.VERCEL_PROJECT_ID || undefined,
      sentryFinopsToken: data.SENTRY_FINOPS_TOKEN || undefined,
      sentryOrg: data.SENTRY_ORG || 'kri4evskiy',
      posthogPersonalApiKey: data.POSTHOG_PERSONAL_API_KEY || undefined,
      posthogProjectId: data.POSTHOG_PROJECT_ID || undefined,
    },
    ai: {
      groqApiKey: data.GROQ_API_KEY || undefined,
      groqModel: data.GROQ_MODEL || DEFAULT_AI_MODELS.groq,
      openRouterApiKey: data.OPENROUTER_API_KEY || undefined,
      openRouterModel: data.OPENROUTER_MODEL || DEFAULT_AI_MODELS.openRouter,
      cloudflareAccountId: data.CLOUDFLARE_ACCOUNT_ID || undefined,
      cloudflareAiToken: data.CLOUDFLARE_AI_TOKEN || undefined,
      cloudflareAiModel: data.CLOUDFLARE_AI_MODEL || DEFAULT_AI_MODELS.cloudflare,
      nvidiaNimApiKey: data.NVIDIA_NIM_API_KEY || undefined,
      nvidiaNimModel: data.NVIDIA_NIM_MODEL || DEFAULT_AI_MODELS.nvidiaNim,
      globalDailyLimit: Math.min(
        data.AI_GLOBAL_DAILY_LIMIT ?? AI_CHAT_LIMITS.defaultGlobalDailyLimit,
        MAX_AI_GLOBAL_DAILY_LIMIT,
      ),
      turnstileSecretKey: data.TURNSTILE_SECRET_KEY || undefined,
    },
    integrations: {
      redisCache: Boolean(redisUrl),
      s3ObjectStorage: Boolean(
        data.S3_ENDPOINT && data.S3_BUCKET && data.S3_ACCESS_KEY_ID && data.S3_SECRET_ACCESS_KEY,
      ),
      telegramBotAuth: Boolean(telegramBotToken),
      sentryObservability: sentryEnabled,
      posthogAnalytics: posthogEnabled,
      aiAssistant: Boolean(
        data.GROQ_API_KEY ||
          data.OPENROUTER_API_KEY ||
          (data.CLOUDFLARE_ACCOUNT_ID && data.CLOUDFLARE_AI_TOKEN) ||
          data.NVIDIA_NIM_API_KEY,
      ),
    },
  }
}

export const appConfig: AppConfig = loadAppConfig()
