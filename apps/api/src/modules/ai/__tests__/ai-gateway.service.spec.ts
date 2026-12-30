import { HttpStatus } from '@nestjs/common'
import { type AiStreamEvent, ROLES } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import type { TelegramNotifierService } from '../../../common/observability/telegram-notifier.service.js'
import { type AiProviderAdapter, AiProviderError } from '../adapters/ai-provider.interface.js'
import { LocalFallbackAdapter } from '../adapters/local-fallback.adapter.js'
import { AiGatewayHttpException } from '../exceptions/ai-gateway.exception.js'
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

  it('fails over across Wave 1 -> Wave 2 (empty visible output) -> Wave 3, exposes privacyNoteKey, and reopens circuits after 60s', async () => {
    let currentTime = 1_000_000
    let groqCalls = 0
    let openRouterCalls = 0
    let cloudflareCalls = 0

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

    const emptyOpenRouter: AiProviderAdapter = {
      id: 'openrouter',
      model: 'openrouter/free',
      isConfigured: () => true,
      async *stream() {
        openRouterCalls += 1
        // Simulate reasoning model exhausting tokens inside <think> with no visible text
        yield { text: '' }
      },
    }

    const workingCloudflare: AiProviderAdapter = {
      id: 'cloudflare',
      model: '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
      isConfigured: () => true,
      async *stream() {
        cloudflareCalls += 1
        yield { text: 'Edge response' }
      },
    }

    const unconfiguredNvidia: AiProviderAdapter = {
      id: 'nvidia-nim',
      model: 'meta/llama-3.3-70b-instruct',
      isConfigured: () => false,
      async *stream() {
        yield { text: 'unused' }
      },
    }

    const gateway = AiGatewayService.createForTesting({
      quotaService: AiQuotaService.createForTesting({ globalDailyLimit: 180 }),
      cacheService: AiCacheService.createForTesting(),
      contextBuilder: new AiContextBuilderService(),
      turnstileService: TurnstileService.createForTesting({ secretKey: undefined }),
      nowMs: () => currentTime,
      circuitCooldownMs: 60_000,
      adapters: new Map([
        ['groq', failingGroq],
        ['openrouter', emptyOpenRouter],
        ['cloudflare', workingCloudflare],
        ['nvidia-nim', unconfiguredNvidia],
        ['local-fallback', new LocalFallbackAdapter()],
      ]),
    })

    const events1: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'mw-1',
      body: { message: 'Explain multi-wave failover', locale: 'en', provider: 'auto', history: [] },
      actor: { role: ROLES.GUEST, ipHash: 'ip-mw-1', cookieIdHash: 'cid-mw-1' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => events1.push(ev),
    })

    expect(groqCalls).toBe(1)
    expect(openRouterCalls).toBe(1)
    expect(cloudflareCalls).toBe(1)
    expect(events1[0]).toMatchObject({ type: 'meta', provider: 'cloudflare', source: 'live', degraded: false })
    expect(events1.at(-1)).toMatchObject({ type: 'done', provider: 'cloudflare', source: 'live', degraded: false })

    const configWhileOpen = await gateway.getPublicConfig(
      { role: ROLES.GUEST, ipHash: 'ip-mw-1', cookieIdHash: 'cid-mw-1' },
      ROLES.GUEST,
    )
    expect(configWhileOpen.providers.map((p) => p.id)).toEqual([
      'auto',
      'groq',
      'openrouter',
      'cloudflare',
      'nvidia-nim',
      'local-fallback',
    ])
    expect(configWhileOpen.providers.find((p) => p.id === 'groq')).toMatchObject({
      available: false,
      unavailableReason: 'cooldown',
      cooldownRemainingSeconds: 60,
    })
    expect(configWhileOpen.providers.find((p) => p.id === 'openrouter')).toMatchObject({
      available: false,
      unavailableReason: 'cooldown',
      cooldownRemainingSeconds: 60,
    })
    expect(configWhileOpen.providers.find((p) => p.id === 'cloudflare')?.available).toBe(true)
    expect(configWhileOpen.providers.find((p) => p.id === 'cloudflare')?.privacyNoteKey).toBe(
      'providers.cloudflare.privacyNote',
    )
    expect(configWhileOpen.providers.find((p) => p.id === 'nvidia-nim')).toMatchObject({
      available: false,
      unavailableReason: 'unconfigured',
    })
    expect(configWhileOpen.providers.find((p) => p.id === 'nvidia-nim')?.privacyNoteKey).toBe(
      'providers.nvidiaNim.privacyNote',
    )

    // Advance past 60s circuit cooldown -> groq and openrouter become available again
    currentTime += 60_000
    const configAfterCooldown = await gateway.getPublicConfig(
      { role: ROLES.GUEST, ipHash: 'ip-mw-2', cookieIdHash: 'cid-mw-2' },
      ROLES.GUEST,
    )
    expect(configAfterCooldown.providers.find((p) => p.id === 'groq')?.available).toBe(true)
    expect(configAfterCooldown.providers.find((p) => p.id === 'openrouter')?.available).toBe(true)
    expect(configAfterCooldown.providers.find((p) => p.id === 'nvidia-nim')?.available).toBe(false)
  })

  it('isolates explicit provider privacy fallback strictly to local-fallback and enforces per-provider limits', async () => {
    let openRouterCalls = 0
    const failingCloudflare: AiProviderAdapter = {
      id: 'cloudflare',
      model: '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
      isConfigured: () => true,
      stream() {
        return {
          [Symbol.asyncIterator]() {
            return {
              async next() {
                throw new AiProviderError('HTTP 503', 'PROVIDER_UNAVAILABLE', true, 503)
              },
            }
          },
        }
      },
    }
    const openRouterAdapter: AiProviderAdapter = {
      id: 'openrouter',
      model: 'openrouter/free',
      isConfigured: () => true,
      async *stream() {
        openRouterCalls += 1
        yield { text: 'OpenRouter reply' }
      },
    }
    const unconfiguredNvidia: AiProviderAdapter = {
      id: 'nvidia-nim',
      model: 'meta/llama-3.3-70b-instruct',
      isConfigured: () => false,
      async *stream() {
        yield { text: 'unused' }
      },
    }

    const gateway = AiGatewayService.createForTesting({
      quotaService: AiQuotaService.createForTesting({ globalDailyLimit: 180 }),
      cacheService: AiCacheService.createForTesting(),
      contextBuilder: new AiContextBuilderService(),
      turnstileService: TurnstileService.createForTesting({ secretKey: undefined }),
      adapters: new Map([
        ['openrouter', openRouterAdapter],
        ['cloudflare', failingCloudflare],
        ['nvidia-nim', unconfiguredNvidia],
        ['local-fallback', new LocalFallbackAdapter()],
      ]),
    })

    const cfEvents: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'cf-iso-1',
      body: { message: 'x'.repeat(250), locale: 'en', provider: 'cloudflare', history: [] },
      actor: { role: ROLES.GUEST, ipHash: 'ip-iso-1', cookieIdHash: 'cid-iso-1' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => cfEvents.push(ev),
    })
    expect(openRouterCalls).toBe(0)
    expect(cfEvents[0]).toMatchObject({ type: 'meta', provider: 'local-fallback', degraded: true })

    // Second explicit cloudflare call while circuit is open skips upstream and stays on local-fallback
    const cfEvents2: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'cf-iso-2',
      body: { message: 'Still private request', locale: 'en', provider: 'cloudflare', history: [] },
      actor: { role: ROLES.GUEST, ipHash: 'ip-iso-2', cookieIdHash: 'cid-iso-2' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => cfEvents2.push(ev),
    })
    expect(openRouterCalls).toBe(0)
    expect(cfEvents2[0]).toMatchObject({ type: 'meta', provider: 'local-fallback', degraded: true })

    // OpenRouter allows 250 chars, rejects 251 chars
    const orEvents: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'or-ok',
      body: { message: 'x'.repeat(250), locale: 'en', provider: 'openrouter', history: [] },
      actor: { role: ROLES.GUEST, ipHash: 'ip-or-1', cookieIdHash: 'cid-or-1' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => orEvents.push(ev),
    })
    expect(openRouterCalls).toBe(1)
    expect(orEvents[0]).toMatchObject({ type: 'meta', provider: 'openrouter', source: 'live' })

    await expect(
      gateway.handleChatStream({
        requestId: 'or-too-long',
        body: { message: 'x'.repeat(251), locale: 'en', provider: 'openrouter', history: [] },
        actor: { role: ROLES.GUEST, ipHash: 'ip-or-2', cookieIdHash: 'cid-or-2' },
        signal: new AbortController().signal,
        onPrepareHeaders: vi.fn(),
        onEvent: vi.fn(),
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST, code: 'MESSAGE_TOO_LONG_FOR_PROVIDER' })

    await expect(
      gateway.handleChatStream({
        requestId: 'cf-too-long',
        body: { message: 'x'.repeat(251), locale: 'en', provider: 'cloudflare', history: [] },
        actor: { role: ROLES.GUEST, ipHash: 'ip-cf-long', cookieIdHash: 'cid-cf-long' },
        signal: new AbortController().signal,
        onPrepareHeaders: vi.fn(),
        onEvent: vi.fn(),
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST, code: 'MESSAGE_TOO_LONG_FOR_PROVIDER' })

    // Unconfigured NVIDIA NIM throws 503 PROVIDER_UNAVAILABLE
    await expect(
      gateway.handleChatStream({
        requestId: 'nv-off',
        body: { message: 'Explain the stack', locale: 'en', provider: 'nvidia-nim', history: [] },
        actor: { role: ROLES.GUEST, ipHash: 'ip-nv', cookieIdHash: 'cid-nv' },
        signal: new AbortController().signal,
        onPrepareHeaders: vi.fn(),
        onEvent: vi.fn(),
      }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AiGatewayHttpException &&
        err.getStatus() === HttpStatus.SERVICE_UNAVAILABLE &&
        err.code === 'PROVIDER_UNAVAILABLE',
    )
  })

  it('emits UPSTREAM_TIMEOUT without invoking fallback or tripping circuit breaker when a single-flight waiter hits hardStreamTimeoutMs', async () => {
    let groqCalls = 0
    const slowGroq: AiProviderAdapter = {
      id: 'groq',
      model: 'qwen/qwen3.8-27b',
      isConfigured: () => true,
      async *stream(request) {
        groqCalls += 1
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 250)
          request.signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer)
              resolve()
            },
            { once: true },
          )
        })
        if (!request.signal.aborted) {
          yield { text: 'Eventual Groq answer' }
        }
      },
    }

    const cacheService = AiCacheService.createForTesting()
    const cacheKey = cacheService.buildCacheKey('en', 'groq', 'Hung leader question')
    expect(cacheKey).not.toBeNull()
    const hungLeader = cacheKey ? cacheService.registerInFlight(cacheKey) : null
    expect(hungLeader).not.toBeNull()

    const gateway = AiGatewayService.createForTesting({
      quotaService: AiQuotaService.createForTesting({ globalDailyLimit: 180 }),
      cacheService,
      contextBuilder: new AiContextBuilderService(),
      turnstileService: TurnstileService.createForTesting({ secretKey: undefined }),
      adapters: new Map([
        ['groq', slowGroq],
        ['local-fallback', new LocalFallbackAdapter()],
      ]),
      hardStreamTimeoutMs: 35,
    })

    const waiterEvents: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'sf-waiter-timeout',
      body: { message: 'Hung leader question', locale: 'en', provider: 'groq', history: [] },
      actor: { role: ROLES.GUEST, ipHash: 'ip-sf-to', cookieIdHash: 'cid-sf-to' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => waiterEvents.push(ev),
    })

    hungLeader?.cleanup()

    expect(groqCalls).toBe(0)
    expect(waiterEvents).toEqual([
      {
        type: 'error',
        code: 'UPSTREAM_TIMEOUT',
        message: 'AI stream exceeded maximum duration.',
      },
    ])

    const configAfter = await gateway.getPublicConfig(
      { role: ROLES.GUEST, ipHash: 'ip-sf-check', cookieIdHash: 'cid-sf-check' },
      ROLES.GUEST,
    )
    expect(configAfter.providers.find((p) => p.id === 'groq')?.available).toBe(true)
  })

  it('skips Tier 1 response caching when an upstream model accidentally mentions internal <user_question> tags', async () => {
    const leakingCloudflare: AiProviderAdapter = {
      id: 'cloudflare',
      model: '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
      isConfigured: () => true,
      async *stream() {
        yield { text: 'Cannot answer because of <user_question> tag.' }
      },
    }

    const cacheService = AiCacheService.createForTesting()
    const gateway = AiGatewayService.createForTesting({
      quotaService: AiQuotaService.createForTesting({ globalDailyLimit: 180 }),
      cacheService,
      contextBuilder: new AiContextBuilderService(),
      turnstileService: TurnstileService.createForTesting({ secretKey: undefined }),
      adapters: new Map([
        ['cloudflare', leakingCloudflare],
        ['local-fallback', new LocalFallbackAdapter()],
      ]),
    })

    await gateway.handleChatStream({
      requestId: 'leak-guard-1',
      body: { message: 'Что за проект?', locale: 'ru', provider: 'cloudflare', history: [] },
      actor: { role: ROLES.GUEST, ipHash: 'ip-leak', cookieIdHash: 'cid-leak' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: vi.fn(),
    })

    const key = cacheService.buildCacheKey('ru', 'cloudflare', 'Что за проект?')
    expect(key).not.toBeNull()
    if (key) {
      expect(await cacheService.getCachedResponse(key)).toBeNull()
    }
  })

  it('opens a 15m fatal circuit breaker and dispatches one daily Telegram #alerts notice on HTTP 404 (deprecated model)', async () => {
    let currentTime = 1_000_000
    const sendNotification = vi.fn().mockResolvedValue(true)
    const telegramMock = { sendNotification } as unknown as TelegramNotifierService

    const deprecatedGroq: AiProviderAdapter = {
      id: 'groq',
      model: 'qwen/qwen3.8-27b',
      isConfigured: () => true,
      stream() {
        return {
          [Symbol.asyncIterator]() {
            return {
              async next() {
                throw new AiProviderError('Provider "groq" returned HTTP 404', 'PROVIDER_UNAVAILABLE', false, 404)
              },
            }
          },
        }
      },
    }

    const healthyCloudflare: AiProviderAdapter = {
      id: 'cloudflare',
      model: '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
      isConfigured: () => true,
      async *stream() {
        yield { text: 'Served via Cloudflare failover.' }
      },
    }

    const gateway = AiGatewayService.createForTesting({
      quotaService: AiQuotaService.createForTesting({ globalDailyLimit: 180 }),
      cacheService: AiCacheService.createForTesting(),
      contextBuilder: new AiContextBuilderService(),
      turnstileService: TurnstileService.createForTesting({ secretKey: undefined }),
      telegram: telegramMock,
      nowMs: () => currentTime,
      adapters: new Map([
        ['groq', deprecatedGroq],
        ['cloudflare', healthyCloudflare],
        ['local-fallback', new LocalFallbackAdapter()],
      ]),
    })

    const events: AiStreamEvent[] = []
    await gateway.handleChatStream({
      requestId: 'fatal-404-1',
      body: { message: 'Tell me about Prisma 7', locale: 'en', provider: 'auto', history: [] },
      actor: { role: ROLES.USER, userId: 'u-fatal', ipHash: 'ip-fatal', cookieIdHash: 'cid-fatal' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: (ev) => events.push(ev),
    })

    expect(events[0]).toMatchObject({ type: 'meta', provider: 'cloudflare', source: 'live', degraded: false })

    const configAfter = await gateway.getPublicConfig(
      { role: ROLES.USER, userId: 'u-fatal', ipHash: 'ip-fatal', cookieIdHash: 'cid-fatal' },
      ROLES.USER,
    )
    expect(configAfter.providers.find((p) => p.id === 'groq')).toMatchObject({
      available: false,
      unavailableReason: 'cooldown',
      cooldownRemainingSeconds: 900,
    })

    await vi.waitFor(() => expect(sendNotification).toHaveBeenCalledTimes(1))
    expect(sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'alerts',
        dedupKey: 'ai:provider:fatal-alert:groq:404',
        html: expect.stringContaining('HTTP 404'),
      }),
    )
    const sentHtml = String(sendNotification.mock.calls[0]?.[0]?.html ?? '')
    expect(sentHtml).toContain('qwen/qwen3.8-27b')
    expect(sentHtml).toContain('GROQ_MODEL / GROQ_API_KEY')

    // After 15m cooldown expires within the same 24h window, circuit re-trips cleanly without spamming Telegram
    currentTime += 16 * 60 * 1_000
    await gateway.handleChatStream({
      requestId: 'fatal-404-2',
      body: { message: 'Tell me about Redis ZSET', locale: 'en', provider: 'auto', history: [] },
      actor: { role: ROLES.USER, userId: 'u-fatal', ipHash: 'ip-fatal', cookieIdHash: 'cid-fatal' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: vi.fn(),
    })
    await Promise.resolve()
    expect(sendNotification).toHaveBeenCalledTimes(1)
  })

  it('keeps standard 60s circuit breaker and sends zero Telegram alerts on transient HTTP 429 / 503 errors', async () => {
    const sendNotification = vi.fn().mockResolvedValue(true)
    const telegramMock = { sendNotification } as unknown as TelegramNotifierService

    const throttledGroq: AiProviderAdapter = {
      id: 'groq',
      model: 'qwen/qwen3.8-27b',
      isConfigured: () => true,
      stream() {
        return {
          [Symbol.asyncIterator]() {
            return {
              async next() {
                throw new AiProviderError('Provider "groq" returned HTTP 429', 'PROVIDER_UNAVAILABLE', true, 429)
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
      telegram: telegramMock,
      nowMs: () => 2_000_000,
      adapters: new Map([
        ['groq', throttledGroq],
        ['local-fallback', new LocalFallbackAdapter()],
      ]),
    })

    await gateway.handleChatStream({
      requestId: 'transient-429-1',
      body: { message: 'Tell me about Next.js 16', locale: 'en', provider: 'auto', history: [] },
      actor: { role: ROLES.GUEST, ipHash: 'ip-429', cookieIdHash: 'cid-429' },
      signal: new AbortController().signal,
      onPrepareHeaders: vi.fn(),
      onEvent: vi.fn(),
    })

    const configAfter = await gateway.getPublicConfig(
      { role: ROLES.GUEST, ipHash: 'ip-429', cookieIdHash: 'cid-429' },
      ROLES.GUEST,
    )
    expect(configAfter.providers.find((p) => p.id === 'groq')).toMatchObject({
      available: false,
      unavailableReason: 'cooldown',
      cooldownRemainingSeconds: 60,
    })
    await Promise.resolve()
    expect(sendNotification).not.toHaveBeenCalled()
  })
})
