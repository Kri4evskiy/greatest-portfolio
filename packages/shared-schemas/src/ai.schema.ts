import { z } from 'zod'
import { SupportedLocaleEnum } from './locale.schema.js'
import { RoleEnum } from './roles.schema.js'

/** Technical anti-VPN / anti-abuse guest quota cookie (0 PII, strictly necessary). */
export const KB_AI_GUEST_COOKIE_NAME = 'kb_ai_guest_id'
export const KB_AI_GUEST_COOKIE_PATH = '/api/ai'
export const KB_AI_GUEST_COOKIE_TTL_SECONDS = 60 * 60 * 24
export const KB_AI_GUEST_COOKIE_MAX_AGE_MS = KB_AI_GUEST_COOKIE_TTL_SECONDS * 1000

/** Cloudflare Turnstile action bound to AI chat submissions. */
export const AI_TURNSTILE_ACTION = 'ai_chat'

export const AI_PROVIDER_IDS = ['auto', 'groq', 'openrouter', 'cloudflare', 'nvidia-nim', 'local-fallback'] as const
export const AiProviderIdEnum = z.enum(AI_PROVIDER_IDS)
export const AI_PROVIDERS = AiProviderIdEnum.enum
export type AiProviderId = z.infer<typeof AiProviderIdEnum>

export const AI_CONCRETE_PROVIDER_IDS = ['groq', 'openrouter', 'cloudflare', 'nvidia-nim', 'local-fallback'] as const
export const AiConcreteProviderIdEnum = z.enum(AI_CONCRETE_PROVIDER_IDS)
export const AI_CONCRETE_PROVIDERS = AiConcreteProviderIdEnum.enum
export type AiConcreteProviderId = z.infer<typeof AiConcreteProviderIdEnum>

export const AiSpeedTierEnum = z.enum(['instant', 'fast', 'balanced', 'deep'])
export type AiSpeedTier = z.infer<typeof AiSpeedTierEnum>

export const AI_STARTER_PROMPT_IDS = [
  'stack_overview',
  'zero_dollar_cloud',
  'commercial_experience',
  'security_architecture',
] as const
export const AiStarterPromptIdEnum = z.enum(AI_STARTER_PROMPT_IDS)
export type AiStarterPromptId = z.infer<typeof AiStarterPromptIdEnum>

const MEANINGFUL_CHAR_REGEX = /[\p{L}\p{N}]/gu

export const AI_CHAT_LIMITS = {
  minMessageLength: 3,
  minMeaningfulChars: 2,
  defaultMaxMessageLength: 250,
  absoluteMaxMessageLength: 250,
  maxHistoryMessages: 6,
  maxHistoryItemLength: 800,
  burstPerMinute: 3,
  adminBurstPerMinute: 10,
  curatedBurstPerMinute: 10,
  guestDailyLimit: 3,
  userDailyLimit: 10,
  userBonusOnLogin: 7,
  adminDailyLimit: 50,
  ipDailyUmbrellaLimit: 25,
  defaultGlobalDailyLimit: 180,
  turnstileTokenMaxLength: 2048,
} as const

export interface AiProviderProfile {
  label: string
  maxInputChars: number
  maxOutputTokens: number
  speedTier: AiSpeedTier
  descriptionKey: string
  privacyNoteKey?: string | undefined
}

export const AI_PROVIDER_PROFILES: Record<AiProviderId, AiProviderProfile> = {
  auto: {
    label: 'Auto (Smart Fallback)',
    maxInputChars: 250,
    maxOutputTokens: 900,
    speedTier: 'fast',
    descriptionKey: 'providers.auto.description',
  },
  groq: {
    label: 'Groq · Fast LPU',
    maxInputChars: 250,
    maxOutputTokens: 800,
    speedTier: 'fast',
    descriptionKey: 'providers.groq.description',
  },
  openrouter: {
    label: 'OpenRouter · Free Pool',
    maxInputChars: 250,
    maxOutputTokens: 1200,
    speedTier: 'balanced',
    descriptionKey: 'providers.openrouter.description',
  },
  cloudflare: {
    label: 'Cloudflare · Edge AI',
    maxInputChars: 250,
    maxOutputTokens: 1000,
    speedTier: 'fast',
    descriptionKey: 'providers.cloudflare.description',
    privacyNoteKey: 'providers.cloudflare.privacyNote',
  },
  'nvidia-nim': {
    label: 'NVIDIA NIM · Deep',
    maxInputChars: 250,
    maxOutputTokens: 1400,
    speedTier: 'deep',
    descriptionKey: 'providers.nvidiaNim.description',
    privacyNoteKey: 'providers.nvidiaNim.privacyNote',
  },
  'local-fallback': {
    label: 'Local · Offline',
    maxInputChars: 250,
    maxOutputTokens: 1200,
    speedTier: 'instant',
    descriptionKey: 'providers.localFallback.description',
  },
}

export const AI_RESPONSE_SOURCES = ['live', 'cache', 'curated', 'local-fallback'] as const
export const AiResponseSourceEnum = z.enum(AI_RESPONSE_SOURCES)
export const AI_RESPONSE_SOURCE = AiResponseSourceEnum.enum
export type AiResponseSource = z.infer<typeof AiResponseSourceEnum>

export const AI_ERROR_CODES = [
  'GUEST_DAILY_LIMIT_REACHED',
  'USER_DAILY_LIMIT_REACHED',
  'IP_DAILY_UMBRELLA_EXCEEDED',
  'BURST_EXCEEDED',
  'GLOBAL_CIRCUIT_OPEN',
  'TURNSTILE_REQUIRED',
  'TURNSTILE_FAILED',
  'MESSAGE_TOO_LONG_FOR_PROVIDER',
  'PROVIDER_UNAVAILABLE',
  'UPSTREAM_TIMEOUT',
  'STREAM_ABORTED',
  'ACCESS_TOKEN_EXPIRED',
  'INTERNAL_ERROR',
] as const
export const AiErrorCodeEnum = z.enum(AI_ERROR_CODES)
export const AI_ERROR_CODE = AiErrorCodeEnum.enum
export type AiErrorCode = z.infer<typeof AiErrorCodeEnum>

export const AI_STREAM_EVENT_TYPE = {
  meta: 'meta',
  delta: 'delta',
  done: 'done',
  error: 'error',
} as const

export const AI_PROVIDER_UNAVAILABLE_REASONS = ['unconfigured', 'cooldown', 'global_degraded'] as const
export const AiProviderUnavailableReasonEnum = z.enum(AI_PROVIDER_UNAVAILABLE_REASONS)
export const AI_PROVIDER_UNAVAILABLE_REASON = AiProviderUnavailableReasonEnum.enum
export type AiProviderUnavailableReason = z.infer<typeof AiProviderUnavailableReasonEnum>

export const AiProviderOptionSchema = z.object({
  id: AiProviderIdEnum,
  label: z.string().min(1),
  available: z.boolean(),
  unavailableReason: AiProviderUnavailableReasonEnum.optional(),
  cooldownRemainingSeconds: z.number().int().positive().optional(),
  isDefault: z.boolean(),
  maxInputChars: z.number().int().positive(),
  maxOutputTokens: z.number().int().positive(),
  speedTier: AiSpeedTierEnum,
  modelHint: z.string().min(1),
  descriptionKey: z.string().min(1),
  privacyNoteKey: z.string().min(1).optional(),
})
export type AiProviderOption = z.infer<typeof AiProviderOptionSchema>

export const AiChatHistoryItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1).max(AI_CHAT_LIMITS.maxHistoryItemLength),
})
export type AiChatHistoryItem = z.infer<typeof AiChatHistoryItemSchema>

/**
 * Validates that a trimmed user chat prompt meets minimum length (`>= 3`) and contains
 * at least 2 real letters or digits (rejects punctuation-only spam like `"???"` or `"..."`
 * while keeping concise valid queries like `"CV?"`, `"ADR"`, `"Стек?"`, `"Tech stack?"`).
 */
export function hasMeaningfulAiMessage(raw: string): boolean {
  const trimmed = raw.trim()
  if (trimmed.length < AI_CHAT_LIMITS.minMessageLength) {
    return false
  }
  const matches = trimmed.match(MEANINGFUL_CHAR_REGEX)
  return (matches?.length ?? 0) >= AI_CHAT_LIMITS.minMeaningfulChars
}

export const AiChatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(AI_CHAT_LIMITS.minMessageLength)
    .max(AI_CHAT_LIMITS.absoluteMaxMessageLength)
    .refine(hasMeaningfulAiMessage, {
      message: 'Message must contain at least 2 letters or digits',
    }),
  locale: SupportedLocaleEnum.default('en'),
  provider: AiProviderIdEnum.default('auto'),
  starterId: AiStarterPromptIdEnum.optional(),
  history: z.array(AiChatHistoryItemSchema).max(AI_CHAT_LIMITS.maxHistoryMessages).default([]),
  turnstileToken: z.string().trim().min(1).max(AI_CHAT_LIMITS.turnstileTokenMaxLength).optional(),
})
export type AiChatRequest = z.infer<typeof AiChatRequestSchema>

export const AiQuotaStatusSchema = z.object({
  role: RoleEnum,
  usedToday: z.number().int().nonnegative(),
  remainingToday: z.number().int().nonnegative(),
  dailyLimit: z.number().int().positive(),
  burstLimitPerMinute: z.number().int().positive(),
  canUpgradeForMore: z.boolean(),
  loginBonusRequests: z.number().int().nonnegative(),
  globalDegraded: z.boolean(),
})
export type AiQuotaStatus = z.infer<typeof AiQuotaStatusSchema>

export const AiPublicConfigLimitsSchema = z.object({
  minMessageLength: z.number().int().positive(),
  defaultMaxMessageLength: z.number().int().positive(),
  absoluteMaxMessageLength: z.number().int().positive(),
  maxHistoryMessages: z.number().int().positive(),
  maxHistoryItemLength: z.number().int().positive(),
  burstPerMinute: z.number().int().positive(),
  guestDailyLimit: z.number().int().positive(),
  userDailyLimit: z.number().int().positive(),
  userBonusOnLogin: z.number().int().positive(),
  globalDailyLimit: z.number().int().positive(),
})
export type AiPublicConfigLimits = z.infer<typeof AiPublicConfigLimitsSchema>

export const AiPublicConfigResponseSchema = z.object({
  enabled: z.boolean(),
  mode: z.enum(['live', 'local-fallback']),
  defaultProvider: AiProviderIdEnum,
  turnstileRequired: z.boolean(),
  turnstileAction: z.literal(AI_TURNSTILE_ACTION),
  providers: z.array(AiProviderOptionSchema),
  starterPromptIds: z.array(AiStarterPromptIdEnum),
  limits: AiPublicConfigLimitsSchema,
  quota: AiQuotaStatusSchema,
})
export type AiPublicConfigResponse = z.infer<typeof AiPublicConfigResponseSchema>

export const AiStreamMetaEventSchema = z.object({
  type: z.literal('meta'),
  requestId: z.string().min(1),
  provider: AiConcreteProviderIdEnum,
  model: z.string().min(1),
  source: AiResponseSourceEnum,
  cached: z.boolean(),
  degraded: z.boolean(),
  citations: z.array(z.string().min(1)),
  remainingToday: z.number().int().nonnegative(),
  dailyLimit: z.number().int().positive(),
})
export type AiStreamMetaEvent = z.infer<typeof AiStreamMetaEventSchema>

export const AiStreamDeltaEventSchema = z.object({
  type: z.literal('delta'),
  text: z.string(),
})
export type AiStreamDeltaEvent = z.infer<typeof AiStreamDeltaEventSchema>

export const AiStreamDoneEventSchema = z.object({
  type: z.literal('done'),
  provider: AiConcreteProviderIdEnum,
  model: z.string().min(1),
  source: AiResponseSourceEnum,
  cached: z.boolean(),
  degraded: z.boolean(),
  citations: z.array(z.string().min(1)),
  latencyMs: z.number().int().nonnegative(),
  remainingToday: z.number().int().nonnegative(),
  dailyLimit: z.number().int().positive(),
})
export type AiStreamDoneEvent = z.infer<typeof AiStreamDoneEventSchema>

export const AiStreamErrorEventSchema = z.object({
  type: z.literal('error'),
  code: AiErrorCodeEnum,
  message: z.string().min(1),
  retryAfterSeconds: z.number().int().positive().optional(),
})
export type AiStreamErrorEvent = z.infer<typeof AiStreamErrorEventSchema>

export const AiStreamEventSchema = z.discriminatedUnion('type', [
  AiStreamMetaEventSchema,
  AiStreamDeltaEventSchema,
  AiStreamDoneEventSchema,
  AiStreamErrorEventSchema,
])
export type AiStreamEvent = z.infer<typeof AiStreamEventSchema>
