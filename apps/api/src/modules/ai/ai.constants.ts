import { AI_CONCRETE_PROVIDERS, type AiConcreteProviderId } from '@repo/shared-schemas'

// --- Timeouts, Circuit Breaker & Reasoning ---

export const AI_TTFT_TIMEOUT_MS = 12_000
/** OpenRouter `:free` router performs upstream failover & reasoning startup, so give it slightly wider TTFT headroom. */
export const AI_OPENROUTER_TTFT_TIMEOUT_MS = 18_000
export const AI_OPENROUTER_REASONING_BODY = {
  reasoning: {
    effort: 'low',
    exclude: true,
  },
} as const
export const AI_HARD_STREAM_TIMEOUT_MS = 30_000
export const AI_PROVIDER_CIRCUIT_COOLDOWN_MS = 60_000
/** Longer 15-minute cooldown for non-transient HTTP 400/401/403/404 errors (deprecated model slug or invalid key). */
export const AI_PROVIDER_FATAL_CIRCUIT_COOLDOWN_MS = 15 * 60 * 1_000
export const AI_PROVIDER_FATAL_ALERT_TTL_SECONDS = 86_400
export const AI_PROVIDER_FATAL_HTTP_STATUSES: ReadonlySet<number> = new Set([400, 401, 403, 404])
export const AI_OPENAI_DEFAULT_TEMPERATURE = 0.25

// --- Caching & In-Memory Bounds ---

export const AI_CACHE_TTL_SECONDS = 86_400
export const AI_CACHE_JITTER_RATIO = 0.1
export const AI_SINGLE_FLIGHT_MAX_ENTRIES = 100
export const AI_IN_MEMORY_CACHE_MAX_ENTRIES = 200
export const AI_IN_MEMORY_QUOTA_MAX_ENTRIES = 2_000
export const AI_TURNSTILE_REPLAY_MAX_ENTRIES = 2_000
export const AI_LOCAL_ALERT_STORE_MAX_ENTRIES = 32
export const AI_GUEST_HASH_LENGTH = 24
export const AI_CACHE_HASH_LENGTH = 16
/** Bump when system prompt rules or static grounding facts change to invalidate stale Tier 1 cache entries. */
export const AI_CACHE_PROMPT_EPOCH = 'v1'

// --- Turnstile Bot Verification ---

export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
export const TURNSTILE_TIMEOUT_MS = 3_000
export const TURNSTILE_REPLAY_TTL_SECONDS = 360
export const TURNSTILE_MAX_ATTEMPTS = 2
export const TURNSTILE_FAILURE_REASONS = {
  missingToken: 'missing_token',
  replayedToken: 'replayed_token',
  networkError: 'network_error',
  invalidJson: 'invalid_json',
  siteverifyRejected: 'siteverify_rejected',
  hostnameMismatch: 'hostname_mismatch',
  actionMismatch: 'action_mismatch',
} as const

// --- Quotas, Throttling & Threshold Alerts ---

export const AI_DAILY_TTL_SECONDS = 90_000
export const AI_BURST_TTL_SECONDS = 60
export const AI_GLOBAL_ALERT_TTL_SECONDS = 86_400
export const AI_GLOBAL_ALERT_THRESHOLD_RATIO = 0.8
export const AI_QUOTA_RETRY_FALLBACK_SECONDS = {
  burst: 1,
  daily: 60,
  global: 300,
} as const
export const AI_CHAT_ROUTE_THROTTLE = {
  limit: 20,
  ttl: 60_000,
} as const

// --- Retrieval, Prompt Budget & SSE Framing ---

export const AI_MAX_ESTIMATED_INPUT_TOKENS = 1_800
export const AI_ESTIMATED_CHARS_PER_TOKEN = 3.2
export const AI_RETRIEVAL_LIMITS = {
  maxAdrs: 4,
  maxExperience: 2,
  maxGuides: 3,
  fallbackMaxAdrs: 3,
  fallbackMaxExperience: 2,
  fallbackMaxGuides: 2,
  systemBudgetRatio: 0.82,
  minDynamicChars: 200,
} as const
export const AI_STREAM_CHUNK_BATCH_SIZE = {
  buffered: 12,
  localFallback: 8,
} as const
export const AI_SSE_DATA_PREFIX = 'data:'
export const AI_SSE_DONE_SENTINEL = '[DONE]'
export const AI_CONFIG_CACHE_CONTROL = 'private, no-store'
export const AI_SSE_RESPONSE_HEADERS = {
  contentType: 'text/event-stream; charset=utf-8',
  cacheControl: 'no-cache, no-transform',
  connection: 'keep-alive',
  accelBuffering: 'no',
} as const
export const AI_PUBLIC_ROUTES = {
  home: '/',
  architecture: '/architecture',
  cv: '/cv',
  privacy: '/privacy',
} as const

// --- Provider Endpoints, Model IDs & Failover Order ---

export const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions'
export const OPENROUTER_CHAT_COMPLETIONS_URL = 'https://openrouter.ai/api/v1/chat/completions'
export const OPENROUTER_APP_TITLE = 'Workfolio AI Assistant'
const CLOUDFLARE_AI_API_BASE_URL = 'https://api.cloudflare.com/client/v4/accounts'
const CLOUDFLARE_AI_CHAT_COMPLETIONS_SUFFIX = '/ai/v1/chat/completions'
export const CLOUDFLARE_AI_UNCONFIGURED_URL = `${CLOUDFLARE_AI_API_BASE_URL}/unconfigured${CLOUDFLARE_AI_CHAT_COMPLETIONS_SUFFIX}`
export const NVIDIA_NIM_CHAT_COMPLETIONS_URL = 'https://integrate.api.nvidia.com/v1/chat/completions'

export const LOCAL_FALLBACK_MODEL_ID = 'local-deterministic'
export const CURATED_STARTER_MODEL_ID = 'curated-starter'
export const AUTO_PROVIDER_MODEL_HINT = 'smart-fallback'

export const AI_PREFERRED_CLOUD_PROVIDER_ORDER: readonly AiConcreteProviderId[] = [
  AI_CONCRETE_PROVIDERS.groq,
  AI_CONCRETE_PROVIDERS.openrouter,
  AI_CONCRETE_PROVIDERS.cloudflare,
  AI_CONCRETE_PROVIDERS['nvidia-nim'],
]

export const AI_PROVIDER_ENV_HINT: Record<AiConcreteProviderId, string> = {
  groq: 'GROQ_MODEL / GROQ_API_KEY',
  openrouter: 'OPENROUTER_MODEL / OPENROUTER_API_KEY',
  cloudflare: 'CLOUDFLARE_AI_MODEL / CLOUDFLARE_AI_TOKEN',
  'nvidia-nim': 'NVIDIA_NIM_MODEL / NVIDIA_NIM_API_KEY',
  'local-fallback': 'local-fallback',
}

export function buildCloudflareAiChatCompletionsUrl(accountId: string): string {
  return `${CLOUDFLARE_AI_API_BASE_URL}/${encodeURIComponent(accountId)}${CLOUDFLARE_AI_CHAT_COMPLETIONS_SUFFIX}`
}
