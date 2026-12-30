import { Inject, Injectable, Optional } from '@nestjs/common'
import {
  AI_CHAT_LIMITS,
  type AiConcreteProviderId,
  type AiStarterPromptId,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { sha256Hex } from '../../../common/utils/crypto.util.js'
import { RedisService } from '../../../redis/redis.service.js'
import { REDIS_KEYS } from '../../../redis/redis-keys.js'
import {
  AI_CACHE_HASH_LENGTH,
  AI_CACHE_JITTER_RATIO,
  AI_CACHE_PROMPT_EPOCH,
  AI_CACHE_TTL_SECONDS,
  AI_IN_MEMORY_CACHE_MAX_ENTRIES,
  AI_SINGLE_FLIGHT_MAX_ENTRIES,
} from '../ai.constants.js'
import { type CuratedStarterAnswer, getCuratedStarterAnswer } from '../data/curated-starter-answers.js'
import { stripInvisibleUnicode } from '../utils/ai-text.util.js'

const PUNCTUATION_REGEX = /[^\p{L}\p{N}\s]+/gu
const WHITESPACE_REGEX = /\s+/g

export interface CachedAiPayload {
  text: string
  provider: AiConcreteProviderId
  model: string
  citations: string[]
}

interface InMemoryCacheEntry {
  payload: CachedAiPayload
  expiresAtMs: number
}

export interface SingleFlightRegistration {
  promise: Promise<CachedAiPayload>
  resolve: (payload: CachedAiPayload) => void
  reject: (error: unknown) => void
  cleanup: () => void
}

/**
 * Races an in-flight leader promise against a waiter's AbortSignal so a disconnecting
 * waiter stops immediately without aborting the shared upstream LLM call.
 */
export function awaitWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(signal.reason ?? new Error('Stream aborted'))
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => {
      reject(signal.reason ?? new Error('Stream aborted'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      },
    )
  })
}

/**
 * Multi-tier AI response cache & single-flight coalescer:
 * - Tier 0: pre-authored curated starter answers (`0` tokens, `0` daily quota).
 * - Tier 1: normalized question cache (`24h ± 10%` TTL jitter in Redis, bounded memory fallback).
 * - Single-Flight: coalesces simultaneous cold misses into a single upstream LLM call.
 */
@Injectable()
export class AiCacheService {
  private readonly memoryCache = new Map<string, InMemoryCacheEntry>()
  private readonly inFlight = new Map<string, Promise<CachedAiPayload>>()
  private redis: RedisService | undefined
  private nowMs: () => number

  constructor(@Optional() @Inject(RedisService) redis?: RedisService) {
    this.redis = redis
    this.nowMs = Date.now
  }

  static createForTesting(options?: {
    redis?: RedisService | undefined
    nowMs?: (() => number) | undefined
  }): AiCacheService {
    const instance = new AiCacheService(options?.redis)
    instance.nowMs = options?.nowMs ?? Date.now
    return instance
  }

  /** Strips invisible Unicode, punctuation, and case/whitespace variance before cache hashing. */
  normalizeQuestion(raw: string): string {
    return stripInvisibleUnicode(raw)
      .trim()
      .toLowerCase()
      .replace(PUNCTUATION_REGEX, ' ')
      .replace(WHITESPACE_REGEX, ' ')
      .trim()
  }

  /** Computes the 16-hex SHA-256 digest of the normalized question text. */
  normalizeQuestionHash(raw: string): string {
    return sha256Hex(this.normalizeQuestion(raw)).slice(0, AI_CACHE_HASH_LENGTH)
  }

  /**
   * Builds the Tier 1 Redis cache key, returning `null` for punctuation-only or overly short
   * normalized queries so inputs like `"??"` and `"..."` never collide on an empty hash.
   */
  buildCacheKey(locale: SupportedLocale, providerKey: string, question: string): string | null {
    const normalized = this.normalizeQuestion(question)
    if (normalized.length < AI_CHAT_LIMITS.minMeaningfulChars) {
      return null
    }
    const hash = sha256Hex(`${AI_CACHE_PROMPT_EPOCH}:${normalized}`).slice(0, AI_CACHE_HASH_LENGTH)
    return REDIS_KEYS.aiResponseCache(locale, providerKey, hash)
  }

  getCuratedStarter(starterId: AiStarterPromptId, locale: SupportedLocale): CuratedStarterAnswer {
    return getCuratedStarterAnswer(starterId, locale)
  }

  /** Looks up a normalized Tier 1 cached response in Redis first, falling back to in-memory cache. */
  async getCachedResponse(cacheKey: string): Promise<CachedAiPayload | null> {
    if (this.redis?.isReady()) {
      const fromRedis = await this.redis.getJson<CachedAiPayload>(cacheKey)
      if (fromRedis && typeof fromRedis.text === 'string') {
        return fromRedis
      }
    }

    const entry = this.memoryCache.get(cacheKey)
    if (!entry) {
      return null
    }
    if (entry.expiresAtMs <= this.nowMs()) {
      this.memoryCache.delete(cacheKey)
      return null
    }
    return entry.payload
  }

  /** Persists a completed live response for `24h ± 10%` jitter in Redis (or bounded in-memory map). */
  async setCachedResponse(cacheKey: string, payload: CachedAiPayload): Promise<void> {
    if (this.redis?.isReady()) {
      await this.redis.setJsonWithJitter(cacheKey, payload, AI_CACHE_TTL_SECONDS, AI_CACHE_JITTER_RATIO)
      return
    }

    const now = this.nowMs()
    if (!this.memoryCache.has(cacheKey) && this.memoryCache.size >= AI_IN_MEMORY_CACHE_MAX_ENTRIES) {
      for (const [k, v] of this.memoryCache) {
        if (v.expiresAtMs <= now) {
          this.memoryCache.delete(k)
        }
      }
      while (this.memoryCache.size >= AI_IN_MEMORY_CACHE_MAX_ENTRIES) {
        const oldestKey = this.memoryCache.keys().next().value
        if (oldestKey === undefined) {
          break
        }
        this.memoryCache.delete(oldestKey)
      }
    }

    this.memoryCache.set(cacheKey, {
      payload,
      expiresAtMs: now + AI_CACHE_TTL_SECONDS * 1_000,
    })
  }

  getInFlight(cacheKey: string): Promise<CachedAiPayload> | undefined {
    return this.inFlight.get(cacheKey)
  }

  getInFlightSize(): number {
    return this.inFlight.size
  }

  /** Registers a bounded in-process leader promise so concurrent misses coalesce onto one LLM call. */
  registerInFlight(cacheKey: string): SingleFlightRegistration | null {
    if (this.inFlight.size >= AI_SINGLE_FLIGHT_MAX_ENTRIES && !this.inFlight.has(cacheKey)) {
      return null
    }

    let resolveFn: ((payload: CachedAiPayload) => void) | undefined
    let rejectFn: ((error: unknown) => void) | undefined
    const promise = new Promise<CachedAiPayload>((resolve, reject) => {
      resolveFn = resolve
      rejectFn = reject
    })
    // Prevent unhandled rejection when no waiter is attached
    promise.catch(() => undefined)
    this.inFlight.set(cacheKey, promise)

    let cleaned = false
    const cleanup = (): void => {
      if (cleaned) {
        return
      }
      cleaned = true
      if (this.inFlight.get(cacheKey) === promise) {
        this.inFlight.delete(cacheKey)
      }
    }

    return {
      promise,
      resolve: (payload: CachedAiPayload) => {
        resolveFn?.(payload)
        cleanup()
      },
      reject: (error: unknown) => {
        rejectFn?.(error)
        cleanup()
      },
      cleanup,
    }
  }
}
