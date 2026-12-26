import { type AiStreamEvent, ROLES } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import { type AiProviderAdapter, AiProviderError } from '../adapters/ai-provider.interface.js'
import { LocalFallbackAdapter } from '../adapters/local-fallback.adapter.js'
import { AiCacheService } from '../services/ai-cache.service.js'
import { AiContextBuilderService } from '../services/ai-context-builder.service.js'
import { AiGatewayService } from '../services/ai-gateway.service.js'
import { AiQuotaService } from '../services/ai-quota.service.js'
import { TurnstileService } from '../services/turnstile.service.js'

describe('AiGatewayService (Failover, Circuit Breaker, Tier 0/1 & Global Degradation)', () => {
  it('fails over from Groq to LocalFallbackAdapter pre-first-chunk and opens 60s circuit breaker', async () => {
    let groqCalls = 0
    const failingGroq: AiProviderAdapter = {
      id: 'groq',
      model: 'qwen/qwen3.8-27b',
      isConfigured: () => true,
      stream() {
        return {
          [Symbol.asyncIterator]() {
            return {
              async next() {
                groqCalls += 1
                throw new AiProviderError('HTTP 429', 'PROVIDER_UNAVAILABLE', true, 429)
              },
            }
          },
        }
      },
    }

    const gateway = AiGatewayService.createForTesting({
      quotaService: AiQuotaService.createForTesting({ globalDailyLimit: 180 }),
      cacheService: AiCacheService.createForTesting(),
      contextBuilder: new AiContextBuilderService(),
      turnstileService: TurnstileService.createForTesting({ secretKey: undefined }),
      adapters: new Map([
        ['groq', failingGroq],
        ['local-fallback', new LocalFallbackAdapter()],
      ]),
    })

    const events1: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'r-1',
      body: { message: 'Tell me about Redis Lua', locale: 'en', provider: 'auto', history: [] },
      actor: { role: ROLES.GUEST, ipHash: 'ip-1', cookieIdHash: 'cid-1' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => events1.push(ev),
    })

    expect(groqCalls).toBe(1)
    expect(events1[0]).toMatchObject({ type: 'meta', provider: 'local-fallback', degraded: true })
    expect(events1.at(-1)).toMatchObject({ type: 'done', provider: 'local-fallback', degraded: true })

    // Second call skips Groq while 60s circuit breaker is open
    const events2: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'r-2',
      body: { message: 'Tell me about NestJS architecture', locale: 'en', provider: 'auto', history: [] },
      actor: { role: ROLES.GUEST, ipHash: 'ip-1', cookieIdHash: 'cid-1' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => events2.push(ev),
    })

    expect(groqCalls).toBe(1)
    expect(events2[0]).toMatchObject({ type: 'meta', provider: 'local-fallback' })
  })

  it('serves Tier 0 curated starters without decrementing guest daily quota and caches live responses', async () => {
    let liveCalls = 0
    const mockGroq: AiProviderAdapter = {
      id: 'groq',
      model: 'qwen/qwen3.8-27b',
      isConfigured: () => true,
      async *stream() {
        liveCalls += 1
        yield { text: 'Live ' }
        yield { text: 'answer!' }
      },
    }

    const quotaService = AiQuotaService.createForTesting({ globalDailyLimit: 180 })
    const gateway = AiGatewayService.createForTesting({
      quotaService,
      cacheService: AiCacheService.createForTesting(),
      contextBuilder: new AiContextBuilderService(),
      turnstileService: TurnstileService.createForTesting({ secretKey: undefined }),
      adapters: new Map([
        ['groq', mockGroq],
        ['local-fallback', new LocalFallbackAdapter()],
      ]),
    })

    const actor = { role: ROLES.GUEST, ipHash: 'ip-t', cookieIdHash: 'cid-t' }
    const curatedEvents: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'cur-1',
      body: {
        message: 'Overview of stack',
        locale: 'en',
        provider: 'auto',
        starterId: 'stack_overview',
        history: [],
      },
      actor,
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => curatedEvents.push(ev),
    })

    expect(curatedEvents[0]).toMatchObject({ type: 'meta', source: 'curated', cached: true, remainingToday: 3 })
    expect(liveCalls).toBe(0)

    const liveEvents: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'live-1',
      body: { message: 'Explain the caching layer', locale: 'en', provider: 'auto', history: [] },
      actor,
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => liveEvents.push(ev),
    })
    expect(liveEvents[0]).toMatchObject({ type: 'meta', provider: 'groq', source: 'live', remainingToday: 2 })
    expect(liveCalls).toBe(1)

    const cachedEvents: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'cache-1',
      body: { message: 'explain the caching layer!!', locale: 'en', provider: 'auto', history: [] },
      actor,
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => cachedEvents.push(ev),
    })
    expect(cachedEvents[0]).toMatchObject({
      type: 'meta',
      provider: 'groq',
      source: 'cache',
      cached: true,
      remainingToday: 1,
    })
    expect(liveCalls).toBe(1)
  })
})
