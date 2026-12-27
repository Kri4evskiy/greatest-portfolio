import { describe, expect, it } from 'vitest'
import { AiCacheService, awaitWithAbort } from '../services/ai-cache.service.js'

describe('AiCacheService (Normalization, Tier 1 & Single-Flight)', () => {
  it('normalizes punctuation, case, whitespace, and invisible Unicode tag smuggling identically', () => {
    const cache = AiCacheService.createForTesting()
    const base = cache.normalizeQuestionHash('What is your tech stack?')
    const variant = cache.normalizeQuestionHash('  \u200Bwhat   is, your!! tech\u{E0041} stack?! \uFEFF ')
    expect(base).toBe(variant)
    expect(base).toHaveLength(16)
  })

  it('stores and returns Tier 1 cached responses and honors TTL expiration', async () => {
    let now = 1_000_000
    const cache = AiCacheService.createForTesting({ nowMs: () => now })
    const key = cache.buildCacheKey('en', 'auto', 'Stack overview')
    expect(key).not.toBeNull()
    if (!key) return

    await cache.setCachedResponse(key, {
      text: 'Cached answer',
      provider: 'groq',
      model: 'qwen/qwen3.8-27b',
      citations: ['/architecture'],
    })

    expect(await cache.getCachedResponse(key)).toMatchObject({ text: 'Cached answer', provider: 'groq' })
    now += 86_400_001
    expect(await cache.getCachedResponse(key)).toBeNull()
  })

  it('returns null cache key for punctuation-only or empty normalized inputs to prevent hash collisions', () => {
    const cache = AiCacheService.createForTesting()
    expect(cache.buildCacheKey('en', 'auto', '??')).toBeNull()
    expect(cache.buildCacheKey('en', 'auto', '...')).toBeNull()
    expect(cache.buildCacheKey('ru', 'groq', ' !?\u200B ')).toBeNull()
    expect(cache.buildCacheKey('en', 'auto', 'CV?')).not.toBeNull()
  })

  it('coalesces concurrent single-flight requests and isolates waiter aborts', async () => {
    const cache = AiCacheService.createForTesting()
    const key = cache.buildCacheKey('en', 'groq', 'concurrent question')
    expect(key).not.toBeNull()
    if (!key) return
    const flight = cache.registerInFlight(key)
    expect(flight).not.toBeNull()
    expect(cache.getInFlightSize()).toBe(1)

    const waiterController = new AbortController()
    const waiterPromise = awaitWithAbort(cache.getInFlight(key) as Promise<unknown>, waiterController.signal)
    waiterController.abort(new Error('waiter disconnected'))
    await expect(waiterPromise).rejects.toThrow('waiter disconnected')

    // Leader flight stays alive and resolves cleanly
    expect(cache.getInFlight(key)).toBeDefined()
    flight?.resolve({
      text: 'leader response',
      provider: 'groq',
      model: 'qwen/qwen3.8-27b',
      citations: ['/architecture'],
    })
    expect(cache.getInFlightSize()).toBe(0)
  })
})
