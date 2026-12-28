import {
  AI_CHAT_LIMITS,
  AI_ERROR_CODE,
  AI_PROVIDER_PROFILES,
  AI_PROVIDERS,
  AI_STREAM_EVENT_TYPE,
  type AiChatHistoryItem,
  type AiProviderOption,
  type AiStreamEvent,
} from '@repo/shared-schemas'
import type { StoredAiMessage } from './ai-chat-session-storage'
import type { AiStreamClientError } from './ai-stream-client'

const SAFE_RELATIVE_ROUTE_REGEX = /^\/[a-z0-9/_-]*$/
const DEFAULT_BURST_RETRY_SECONDS = 60

const FALLBACK_MODEL_HINTS = {
  auto: 'smart-fallback',
  localFallback: 'local-deterministic',
} as const

export const INSTANT_REPLY_PACING = {
  minThinkingMs: 380,
  charsPerTick: 48,
  tickMs: 18,
} as const

export interface BufferedInstantReply {
  meta: AiStreamEvent | null
  done: AiStreamEvent | null
  text: string
}

export interface AiErrorTranslationSpec {
  key:
    | 'errors.tooLongForProvider'
    | 'errors.burstExceeded'
    | 'errors.userDailyLimit'
    | 'errors.ipUmbrellaLimit'
    | 'errors.turnstileRequired'
    | 'errors.turnstileFailed'
    | 'errors.providerUnavailable'
    | 'errors.upstreamTimeout'
    | 'errors.generic'
    | 'turnstile.unavailable'
    | 'turnstile.failed'
  values?: Record<string, string | number> | undefined
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Resolves after `ms` or immediately when `signal` aborts so instant-reply
 * pacing never leaks timers or delays Stop / unmount teardown.
 */
export function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0 || signal.aborted) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    const onAbort = () => {
      window.clearTimeout(timerId)
      resolve()
    }
    const timerId = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * Replays an already-buffered non-live reply (`curated`, `cache`, or `local-fallback`)
 * with a brief abortable thinking beat and smooth character-slice pacing so instant answers
 * feel natural without adding any delay to real `live` LLM streams.
 */
export async function paceBufferedStreamReply(params: {
  reply: BufferedInstantReply
  requestStartedAt: number
  signal: AbortSignal
  onEvent: (event: AiStreamEvent) => void
  onVisibleChunk: () => void
}): Promise<void> {
  const { reply, requestStartedAt, signal, onEvent, onVisibleChunk } = params
  const remainingThinkMs = Math.max(0, INSTANT_REPLY_PACING.minThinkingMs - (Date.now() - requestStartedAt))
  await sleepAbortable(remainingThinkMs, signal)
  if (signal.aborted) {
    return
  }

  if (reply.meta) {
    onEvent(reply.meta)
  }

  for (let offset = 0; offset < reply.text.length; offset += INSTANT_REPLY_PACING.charsPerTick) {
    const slice = reply.text.slice(offset, offset + INSTANT_REPLY_PACING.charsPerTick)
    if (slice.length > 0) {
      onVisibleChunk()
    }
    onEvent({ type: AI_STREAM_EVENT_TYPE.delta, text: slice })
    if (offset + INSTANT_REPLY_PACING.charsPerTick < reply.text.length) {
      await sleepAbortable(INSTANT_REPLY_PACING.tickMs, signal)
      if (signal.aborted) {
        break
      }
    }
  }

  if (!signal.aborted && reply.done) {
    onEvent(reply.done)
  }
}

export function isSafeRelativeRoute(path: string): boolean {
  return !path.startsWith('//') && SAFE_RELATIVE_ROUTE_REGEX.test(path)
}

export function buildFallbackProviders(): AiProviderOption[] {
  return [
    {
      id: AI_PROVIDERS.auto,
      label: AI_PROVIDER_PROFILES.auto.label,
      available: true,
      isDefault: true,
      maxInputChars: AI_PROVIDER_PROFILES.auto.maxInputChars,
      maxOutputTokens: AI_PROVIDER_PROFILES.auto.maxOutputTokens,
      speedTier: AI_PROVIDER_PROFILES.auto.speedTier,
      modelHint: FALLBACK_MODEL_HINTS.auto,
      descriptionKey: AI_PROVIDER_PROFILES.auto.descriptionKey,
    },
    {
      id: AI_PROVIDERS['local-fallback'],
      label: AI_PROVIDER_PROFILES['local-fallback'].label,
      available: true,
      isDefault: false,
      maxInputChars: AI_PROVIDER_PROFILES['local-fallback'].maxInputChars,
      maxOutputTokens: AI_PROVIDER_PROFILES['local-fallback'].maxOutputTokens,
      speedTier: AI_PROVIDER_PROFILES['local-fallback'].speedTier,
      modelHint: FALLBACK_MODEL_HINTS.localFallback,
      descriptionKey: AI_PROVIDER_PROFILES['local-fallback'].descriptionKey,
    },
  ]
}

export function createMessageId(prefix: 'u' | 'a'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export function buildRequestHistory(messages: readonly StoredAiMessage[]): AiChatHistoryItem[] {
  return messages
    .filter((msg) => msg.content.trim().length > 0)
    .slice(-AI_CHAT_LIMITS.maxHistoryMessages)
    .map((msg) => ({
      role: msg.role,
      content: msg.content.slice(0, AI_CHAT_LIMITS.maxHistoryItemLength),
    }))
}

export function applyStreamEventToMessages(
  messages: readonly StoredAiMessage[],
  assistantId: string,
  event: AiStreamEvent,
): StoredAiMessage[] {
  if (event.type === AI_STREAM_EVENT_TYPE.delta) {
    return messages.map((item) =>
      item.id === assistantId ? { ...item, content: `${item.content}${event.text}` } : item,
    )
  }
  if (event.type === AI_STREAM_EVENT_TYPE.meta || event.type === AI_STREAM_EVENT_TYPE.done) {
    return messages.map((item) =>
      item.id === assistantId
        ? {
            ...item,
            provider: event.provider,
            model: event.model,
            source: event.source,
            cached: event.cached,
            degraded: event.degraded,
            citations: event.citations,
          }
        : item,
    )
  }
  return [...messages]
}

export function mapAiErrorToTranslationSpec(error: AiStreamClientError, maxInputChars: number): AiErrorTranslationSpec {
  switch (error.code) {
    case AI_ERROR_CODE.MESSAGE_TOO_LONG_FOR_PROVIDER:
      return { key: 'errors.tooLongForProvider', values: { max: maxInputChars } }
    case AI_ERROR_CODE.BURST_EXCEEDED:
      return {
        key: 'errors.burstExceeded',
        values: { seconds: error.retryAfterSeconds ?? DEFAULT_BURST_RETRY_SECONDS },
      }
    case AI_ERROR_CODE.USER_DAILY_LIMIT_REACHED:
      return { key: 'errors.userDailyLimit', values: { limit: error.quotaLimit ?? AI_CHAT_LIMITS.userDailyLimit } }
    case AI_ERROR_CODE.IP_DAILY_UMBRELLA_EXCEEDED:
      return { key: 'errors.ipUmbrellaLimit' }
    case AI_ERROR_CODE.TURNSTILE_REQUIRED:
      return { key: 'errors.turnstileRequired' }
    case AI_ERROR_CODE.TURNSTILE_FAILED:
      return { key: 'errors.turnstileFailed' }
    case AI_ERROR_CODE.PROVIDER_UNAVAILABLE:
      return { key: 'errors.providerUnavailable' }
    case AI_ERROR_CODE.UPSTREAM_TIMEOUT:
      return { key: 'errors.upstreamTimeout' }
    default:
      return { key: 'errors.generic' }
  }
}
