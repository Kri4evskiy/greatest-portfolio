import { HttpException, HttpStatus, Inject, Injectable, Logger, type OnModuleDestroy, Optional } from '@nestjs/common'
import {
  AI_CHAT_LIMITS,
  AI_CONCRETE_PROVIDERS,
  AI_ERROR_CODE,
  AI_PROVIDER_PROFILES,
  AI_PROVIDER_UNAVAILABLE_REASON,
  AI_PROVIDERS,
  AI_RESPONSE_SOURCE,
  AI_STARTER_PROMPT_IDS,
  AI_STREAM_EVENT_TYPE,
  AI_TURNSTILE_ACTION,
  type AiChatRequest,
  type AiConcreteProviderId,
  type AiErrorCode,
  type AiProviderId,
  type AiProviderOption,
  type AiPublicConfigResponse,
  AiPublicConfigResponseSchema,
  type AiResponseSource,
  type AiStreamEvent,
  ROLES,
  type Role,
  SERVER_ANALYTICS_EVENTS,
} from '@repo/shared-schemas'
import { PostHogService } from '../../../common/observability/posthog.service.js'
import { appConfig } from '../../../config/app.config.js'
import { type AiProviderAdapter, AiProviderError } from '../adapters/ai-provider.interface.js'
import { LocalFallbackAdapter } from '../adapters/local-fallback.adapter.js'
import { OpenAiCompatibleAdapter } from '../adapters/openai-compatible.adapter.js'
import {
  AI_HARD_STREAM_TIMEOUT_MS,
  AI_OPENROUTER_REASONING_BODY,
  AI_OPENROUTER_TTFT_TIMEOUT_MS,
  AI_PREFERRED_CLOUD_PROVIDER_ORDER,
  AI_PROVIDER_CIRCUIT_COOLDOWN_MS,
  AI_STREAM_CHUNK_BATCH_SIZE,
  AUTO_PROVIDER_MODEL_HINT,
  buildCloudflareAiChatCompletionsUrl,
  CLOUDFLARE_AI_UNCONFIGURED_URL,
  CURATED_STARTER_MODEL_ID,
  GROQ_CHAT_COMPLETIONS_URL,
  LOCAL_FALLBACK_MODEL_ID,
  NVIDIA_NIM_CHAT_COMPLETIONS_URL,
  OPENROUTER_APP_TITLE,
  OPENROUTER_CHAT_COMPLETIONS_URL,
} from '../ai.constants.js'
import { chunkTextForSse } from '../ai-text.util.js'
import {
  AiCacheService,
  awaitWithAbort,
  type CachedAiPayload,
  type SingleFlightRegistration,
} from './ai-cache.service.js'
import { AiContextBuilderService, type BuiltAiContext } from './ai-context-builder.service.js'
import { type AiQuotaActor, AiQuotaService } from './ai-quota.service.js'
import { TurnstileService } from './turnstile.service.js'

export interface AiStreamHandlerInput {
  requestId: string
  body: AiChatRequest
  actor: AiQuotaActor
  remoteIp?: string | undefined
  signal: AbortSignal
  onPrepareHeaders: () => void
  onEvent: (event: AiStreamEvent) => void
}

export class AiGatewayHttpException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: AiErrorCode,
    message: string,
    readonly extra?: { retryAfterSeconds?: number | undefined; quotaLimit?: number | undefined } | undefined,
  ) {
    super(
      {
        code,
        message,
        ...(extra?.retryAfterSeconds !== undefined ? { retryAfterSeconds: extra.retryAfterSeconds } : {}),
        ...(extra?.quotaLimit !== undefined ? { quotaLimit: extra.quotaLimit } : {}),
      },
      status,
    )
  }
}

interface AiGatewayServiceOptions {
  adapters: ReadonlyMap<AiConcreteProviderId, AiProviderAdapter>
  nowMs?: (() => number) | undefined
  hardStreamTimeoutMs?: number | undefined
  circuitCooldownMs?: number | undefined
  capabilitiesSummary?: string | undefined
}

interface BufferedStreamParams {
  input: AiStreamHandlerInput
  startedAtMs: number
  actor: AiQuotaActor
  locale: string
  provider: AiConcreteProviderId
  model: string
  source: AiResponseSource
  text: string
  citations: string[]
  remainingToday: number
  dailyLimit: number
  signal?: AbortSignal | undefined
}

interface QuotaEnforcementDecision {
  forceLocalFallback: boolean
  remainingToday: number
  dailyLimit: number
}

interface CoalesceFlightParams {
  existingFlight: Promise<CachedAiPayload>
  input: AiStreamHandlerInput
  startedAtMs: number
  remainingToday: number
  dailyLimit: number
  requestController: AbortController
  isHardTimedOut: () => boolean
}

interface FailoverStreamParams {
  input: AiStreamHandlerInput
  context: BuiltAiContext
  candidates: readonly AiProviderAdapter[]
  maxOutputTokens: number
  isLocalOnly: boolean
  hasLiveCandidates: boolean
  forceLocalFallback: boolean
  remainingToday: number
  dailyLimit: number
  requestController: AbortController
  isHardTimedOut: () => boolean
  flight: SingleFlightRegistration | null
}

type FailoverStreamOutcome =
  | {
      completed: true
      provider: AiConcreteProviderId
      model: string
      source: AiResponseSource
      degraded: boolean
      text: string
    }
  | { completed: false }

function buildDefaultCapabilitiesSummary(): string {
  const activeProviders: string[] = []
  if (appConfig.ai.groqApiKey) activeProviders.push(AI_CONCRETE_PROVIDERS.groq)
  if (appConfig.ai.openRouterApiKey) activeProviders.push(AI_CONCRETE_PROVIDERS.openrouter)
  if (appConfig.ai.cloudflareAccountId && appConfig.ai.cloudflareAiToken) {
    activeProviders.push(AI_CONCRETE_PROVIDERS.cloudflare)
  }
  if (appConfig.ai.nvidiaNimApiKey) activeProviders.push(AI_CONCRETE_PROVIDERS['nvidia-nim'])
  const modeLabel =
    activeProviders.length > 0 ? activeProviders.join(', ') : `${AI_CONCRETE_PROVIDERS['local-fallback']} only`
  return `mode=${appConfig.isDemoMode ? 'demo' : appConfig.nodeEnv}, redis=${Boolean(appConfig.redisUrl)}, aiProviders=${modeLabel}`
}

function createDefaultAdapters(): Map<AiConcreteProviderId, AiProviderAdapter> {
  const adapters = new Map<AiConcreteProviderId, AiProviderAdapter>()
  adapters.set(
    AI_CONCRETE_PROVIDERS.groq,
    new OpenAiCompatibleAdapter({
      id: AI_CONCRETE_PROVIDERS.groq,
      endpointUrl: GROQ_CHAT_COMPLETIONS_URL,
      apiKey: appConfig.ai.groqApiKey,
      model: appConfig.ai.groqModel,
    }),
  )
  adapters.set(
    AI_CONCRETE_PROVIDERS.openrouter,
    new OpenAiCompatibleAdapter({
      id: AI_CONCRETE_PROVIDERS.openrouter,
      endpointUrl: OPENROUTER_CHAT_COMPLETIONS_URL,
      apiKey: appConfig.ai.openRouterApiKey,
      model: appConfig.ai.openRouterModel,
      ttftTimeoutMs: AI_OPENROUTER_TTFT_TIMEOUT_MS,
      extraBody: AI_OPENROUTER_REASONING_BODY,
      extraHeaders: {
        'HTTP-Referer': appConfig.publicWebOrigin,
        'X-Title': OPENROUTER_APP_TITLE,
      },
    }),
  )
  adapters.set(
    AI_CONCRETE_PROVIDERS.cloudflare,
    new OpenAiCompatibleAdapter({
      id: AI_CONCRETE_PROVIDERS.cloudflare,
      endpointUrl: appConfig.ai.cloudflareAccountId
        ? buildCloudflareAiChatCompletionsUrl(appConfig.ai.cloudflareAccountId)
        : CLOUDFLARE_AI_UNCONFIGURED_URL,
      apiKey: appConfig.ai.cloudflareAccountId ? appConfig.ai.cloudflareAiToken : undefined,
      model: appConfig.ai.cloudflareAiModel,
    }),
  )
  adapters.set(
    AI_CONCRETE_PROVIDERS['nvidia-nim'],
    new OpenAiCompatibleAdapter({
      id: AI_CONCRETE_PROVIDERS['nvidia-nim'],
      endpointUrl: NVIDIA_NIM_CHAT_COMPLETIONS_URL,
      apiKey: appConfig.ai.nvidiaNimApiKey,
      model: appConfig.ai.nvidiaNimModel,
    }),
  )
  adapters.set(AI_CONCRETE_PROVIDERS['local-fallback'], new LocalFallbackAdapter())
  return adapters
}

/**
 * Orchestrates the read-only AI Assistant pipeline:
 * per-provider limits -> Turnstile -> Tier 0 Curated -> Tier 1 Cache -> 6-key Lua Quota
 * -> Single-Flight coalescing -> Strategy provider failover with 60s circuit breaker.
 */
@Injectable()
export class AiGatewayService implements OnModuleDestroy {
  private readonly logger = new Logger(AiGatewayService.name)
  private readonly circuitOpenUntil = new Map<AiConcreteProviderId, number>()
  private readonly activeControllers = new Set<AbortController>()
  private options: AiGatewayServiceOptions

  constructor(
    @Inject(AiQuotaService) private readonly quotaService: AiQuotaService,
    @Inject(AiCacheService) private readonly cacheService: AiCacheService,
    @Inject(AiContextBuilderService) private readonly contextBuilder: AiContextBuilderService,
    @Inject(TurnstileService) private readonly turnstileService: TurnstileService,
    @Optional() @Inject(PostHogService) private readonly posthog?: PostHogService,
  ) {
    this.options = {
      adapters: createDefaultAdapters(),
      capabilitiesSummary: buildDefaultCapabilitiesSummary(),
    }
  }

  static createForTesting(deps: {
    quotaService: AiQuotaService
    cacheService: AiCacheService
    contextBuilder: AiContextBuilderService
    turnstileService: TurnstileService
    posthog?: PostHogService | undefined
    adapters?: ReadonlyMap<AiConcreteProviderId, AiProviderAdapter> | undefined
    nowMs?: (() => number) | undefined
    hardStreamTimeoutMs?: number | undefined
    circuitCooldownMs?: number | undefined
    capabilitiesSummary?: string | undefined
  }): AiGatewayService {
    const instance = new AiGatewayService(
      deps.quotaService,
      deps.cacheService,
      deps.contextBuilder,
      deps.turnstileService,
      deps.posthog,
    )
    const adapters =
      deps.adapters ??
      new Map<AiConcreteProviderId, AiProviderAdapter>([
        [AI_CONCRETE_PROVIDERS['local-fallback'], new LocalFallbackAdapter()],
      ])
    instance.options = {
      adapters,
      nowMs: deps.nowMs,
      hardStreamTimeoutMs: deps.hardStreamTimeoutMs,
      circuitCooldownMs: deps.circuitCooldownMs,
      capabilitiesSummary: deps.capabilitiesSummary ?? 'mode=test, redis=false',
    }
    return instance
  }

  /** Aborts all in-flight upstream AI streams immediately on SIGTERM shutdown. */
  onModuleDestroy(): void {
    for (const controller of this.activeControllers) {
      controller.abort(new Error('Service shutting down'))
    }
    this.activeControllers.clear()
  }

  /** Builds the public capability, provider limit, and quota snapshot returned by `GET /api/ai/config`. */
  async getPublicConfig(actor: AiQuotaActor, role: Role): Promise<AiPublicConfigResponse> {
    const quota = await this.quotaService.getQuotaStatus(actor)
    const liveAvailable = this.hasAvailableLiveProvider() && !quota.globalDegraded
    const providers = this.buildPublicProviderOptions(liveAvailable, quota.globalDegraded)

    return AiPublicConfigResponseSchema.parse({
      enabled: true,
      mode: liveAvailable ? AI_RESPONSE_SOURCE.live : AI_CONCRETE_PROVIDERS['local-fallback'],
      defaultProvider: AI_PROVIDERS.auto,
      turnstileRequired: this.turnstileService.isRequiredForRole(role),
      turnstileAction: AI_TURNSTILE_ACTION,
      providers,
      starterPromptIds: [...AI_STARTER_PROMPT_IDS],
      limits: {
        minMessageLength: AI_CHAT_LIMITS.minMessageLength,
        defaultMaxMessageLength: AI_CHAT_LIMITS.defaultMaxMessageLength,
        absoluteMaxMessageLength: AI_CHAT_LIMITS.absoluteMaxMessageLength,
        maxHistoryMessages: AI_CHAT_LIMITS.maxHistoryMessages,
        maxHistoryItemLength: AI_CHAT_LIMITS.maxHistoryItemLength,
        burstPerMinute: role === ROLES.ADMIN ? AI_CHAT_LIMITS.adminBurstPerMinute : AI_CHAT_LIMITS.burstPerMinute,
        guestDailyLimit: AI_CHAT_LIMITS.guestDailyLimit,
        userDailyLimit: AI_CHAT_LIMITS.userDailyLimit,
        userBonusOnLogin: AI_CHAT_LIMITS.userBonusOnLogin,
        globalDailyLimit: this.quotaService.getGlobalDailyLimit(),
      },
      quota,
    })
  }

  /** Executes the end-to-end chat streaming pipeline and emits structured SSE events. */
  async handleChatStream(input: AiStreamHandlerInput): Promise<void> {
    const startedAtMs = this.now()
    const { body, actor } = input
    const profile = AI_PROVIDER_PROFILES[body.provider]
    const isLocalOnly = body.provider === AI_PROVIDERS['local-fallback']

    await this.validatePreStreamGuards(input, profile.maxInputChars, isLocalOnly)

    if (await this.tryServeCuratedStarter(input, startedAtMs)) {
      return
    }

    const isSingleTurn = body.history.length === 0
    const cacheKey = isSingleTurn ? this.cacheService.buildCacheKey(body.locale, body.provider, body.message) : null
    const cached = cacheKey ? await this.cacheService.getCachedResponse(cacheKey) : null
    const hasLiveCandidates = this.hasLiveCandidatesForRequest(body.provider, isLocalOnly)
    const consumeGlobal = !cached && hasLiveCandidates

    const { forceLocalFallback, remainingToday, dailyLimit } = await this.enforceLiveQuota(
      input,
      consumeGlobal,
      hasLiveCandidates,
    )

    if (cached) {
      this.streamBufferedResponse({
        input,
        startedAtMs,
        actor,
        locale: body.locale,
        provider: cached.provider,
        model: cached.model,
        source: AI_RESPONSE_SOURCE.cache,
        text: cached.text,
        citations: cached.citations,
        remainingToday,
        dailyLimit,
      })
      return
    }

    await this.executeLiveStreamWithGuards({
      input,
      startedAtMs,
      cacheKey,
      maxOutputTokens: profile.maxOutputTokens,
      isLocalOnly,
      hasLiveCandidates,
      forceLocalFallback,
      remainingToday,
      dailyLimit,
    })
  }

  /** Runs pre-stream validation (length cap, explicit provider readiness, and guest Turnstile). */
  private async validatePreStreamGuards(
    input: AiStreamHandlerInput,
    maxInputChars: number,
    isLocalOnly: boolean,
  ): Promise<void> {
    const { body, actor } = input

    if (body.message.length > maxInputChars) {
      throw new AiGatewayHttpException(
        HttpStatus.BAD_REQUEST,
        AI_ERROR_CODE.MESSAGE_TOO_LONG_FOR_PROVIDER,
        `Message exceeds ${maxInputChars} characters allowed for "${body.provider}".`,
      )
    }

    if (body.provider !== AI_PROVIDERS.auto && !isLocalOnly) {
      const explicitAdapter = this.options.adapters.get(body.provider)
      if (!explicitAdapter?.isConfigured()) {
        throw new AiGatewayHttpException(
          HttpStatus.SERVICE_UNAVAILABLE,
          AI_ERROR_CODE.PROVIDER_UNAVAILABLE,
          `Selected provider "${body.provider}" is not configured.`,
        )
      }
    }

    if (this.turnstileService.isRequiredForRole(actor.role)) {
      const turnstileResult = await this.turnstileService.verifyToken(body.turnstileToken, input.remoteIp)
      if (!turnstileResult.ok) {
        const code = turnstileResult.code ?? AI_ERROR_CODE.TURNSTILE_FAILED
        this.posthog?.captureAnonymous(SERVER_ANALYTICS_EVENTS.aiChatTurnstileFailed, {
          reason: turnstileResult.reason ?? code,
          locale: body.locale,
        })
        throw new AiGatewayHttpException(
          HttpStatus.FORBIDDEN,
          code,
          code === AI_ERROR_CODE.TURNSTILE_REQUIRED
            ? 'Human verification token is required.'
            : 'Human verification failed. Please retry.',
        )
      }
    }
  }

  /**
   * Serves Tier 0 pre-authored starter answers (`0` LLM tokens, `0` daily quota decrement)
   * when `provider=auto` on turn 1, guarded by a dedicated `10 req/min` burst bucket.
   */
  private async tryServeCuratedStarter(input: AiStreamHandlerInput, startedAtMs: number): Promise<boolean> {
    const { body, actor } = input
    if (body.provider !== AI_PROVIDERS.auto || body.history.length > 0 || !body.starterId) {
      return false
    }

    const burst = await this.quotaService.consumeCuratedBurst(actor)
    if (!burst.allowed) {
      this.posthog?.captureAnonymous(SERVER_ANALYTICS_EVENTS.aiChatQuotaBlocked, {
        reason: AI_ERROR_CODE.BURST_EXCEEDED,
        tier: AI_RESPONSE_SOURCE.curated,
        role: actor.role,
        locale: body.locale,
      })
      throw new AiGatewayHttpException(
        HttpStatus.TOO_MANY_REQUESTS,
        AI_ERROR_CODE.BURST_EXCEEDED,
        'Too many requests. Please slow down.',
        {
          retryAfterSeconds: burst.retryAfterSeconds,
          quotaLimit: AI_CHAT_LIMITS.curatedBurstPerMinute,
        },
      )
    }

    const curated = this.cacheService.getCuratedStarter(body.starterId, body.locale)
    const status = await this.quotaService.getQuotaStatus(actor)
    this.streamBufferedResponse({
      input,
      startedAtMs,
      actor,
      locale: body.locale,
      provider: AI_CONCRETE_PROVIDERS['local-fallback'],
      model: CURATED_STARTER_MODEL_ID,
      source: AI_RESPONSE_SOURCE.curated,
      text: curated.text,
      citations: curated.citations,
      remainingToday: status.remainingToday,
      dailyLimit: status.dailyLimit,
    })
    return true
  }

  /**
   * Enforces the atomic 6-key quota script. Unlike actor limits (which throw HTTP 429),
   * a tripped global daily circuit breaker degrades gracefully to Wave 0 Local Fallback.
   */
  private async enforceLiveQuota(
    input: AiStreamHandlerInput,
    consumeGlobal: boolean,
    hasLiveCandidates: boolean,
  ): Promise<QuotaEnforcementDecision> {
    const { body, actor } = input
    const quotaDecision = await this.quotaService.consumeLiveQuota(actor, { consumeGlobal })

    if (quotaDecision.allowed) {
      return {
        forceLocalFallback: !hasLiveCandidates,
        remainingToday: quotaDecision.remainingToday,
        dailyLimit: quotaDecision.dailyLimit,
      }
    }

    if (quotaDecision.code === AI_ERROR_CODE.GLOBAL_CIRCUIT_OPEN) {
      this.posthog?.captureAnonymous(SERVER_ANALYTICS_EVENTS.aiChatGlobalCircuitOpened, {
        role: actor.role,
        locale: body.locale,
        provider: body.provider,
      })
      const status = await this.quotaService.getQuotaStatus(actor)
      return {
        forceLocalFallback: true,
        remainingToday: status.remainingToday,
        dailyLimit: status.dailyLimit,
      }
    }

    this.posthog?.captureAnonymous(SERVER_ANALYTICS_EVENTS.aiChatQuotaBlocked, {
      reason: quotaDecision.code,
      role: actor.role,
      locale: body.locale,
      provider: body.provider,
    })
    throw new AiGatewayHttpException(
      HttpStatus.TOO_MANY_REQUESTS,
      quotaDecision.code,
      `Quota limit reached (${quotaDecision.code}).`,
      {
        retryAfterSeconds: quotaDecision.retryAfterSeconds,
        quotaLimit: quotaDecision.quotaLimit,
      },
    )
  }

  /**
   * Runs the live/fallback SSE lifecycle inside a single outer `try/finally` so abort listeners,
   * the 30s hard cap timer, `activeControllers`, and single-flight cleanup remain invariant even
   * when a coalesced waiter falls back to running its own upstream stream after a leader error.
   */
  private async executeLiveStreamWithGuards(params: {
    input: AiStreamHandlerInput
    startedAtMs: number
    cacheKey: string | null
    maxOutputTokens: number
    isLocalOnly: boolean
    hasLiveCandidates: boolean
    forceLocalFallback: boolean
    remainingToday: number
    dailyLimit: number
  }): Promise<void> {
    const { input, startedAtMs, cacheKey, forceLocalFallback, remainingToday, dailyLimit } = params
    const { body, actor } = input

    const requestController = new AbortController()
    this.activeControllers.add(requestController)
    const onParentAbort = (): void => {
      requestController.abort(input.signal.reason)
    }
    if (input.signal.aborted) {
      requestController.abort(input.signal.reason)
    } else {
      input.signal.addEventListener('abort', onParentAbort, { once: true })
    }

    const hardTimeoutMs = this.options.hardStreamTimeoutMs ?? AI_HARD_STREAM_TIMEOUT_MS
    let hardTimedOut = false
    const hardTimer = setTimeout(() => {
      hardTimedOut = true
      requestController.abort(new Error('Hard stream timeout exceeded'))
    }, hardTimeoutMs)
    hardTimer.unref()

    let flight: SingleFlightRegistration | null = null
    try {
      input.onPrepareHeaders()

      const existingFlight = cacheKey && !forceLocalFallback ? this.cacheService.getInFlight(cacheKey) : undefined
      if (existingFlight) {
        const coalesced = await this.tryCoalesceInFlight({
          existingFlight,
          input,
          startedAtMs,
          remainingToday,
          dailyLimit,
          requestController,
          isHardTimedOut: () => hardTimedOut,
        })
        if (coalesced) {
          return
        }
      }

      flight = cacheKey && !forceLocalFallback ? this.cacheService.registerInFlight(cacheKey) : null
      const context = this.contextBuilder.buildContext({
        userQuery: body.message,
        locale: body.locale,
        history: body.history,
        capabilitiesSummary: this.options.capabilitiesSummary ?? buildDefaultCapabilitiesSummary(),
      })
      const candidates = this.resolveCandidateChain(body.provider, forceLocalFallback)

      const outcome = await this.streamFromCandidates({
        input,
        context,
        candidates,
        maxOutputTokens: params.maxOutputTokens,
        isLocalOnly: params.isLocalOnly,
        hasLiveCandidates: params.hasLiveCandidates,
        forceLocalFallback,
        remainingToday,
        dailyLimit,
        requestController,
        isHardTimedOut: () => hardTimedOut,
        flight,
      })
      if (!outcome.completed) {
        return
      }

      const payload: CachedAiPayload = {
        text: outcome.text,
        provider: outcome.provider,
        model: outcome.model,
        citations: context.citations,
      }
      // Never poison shared Tier 1 Redis cache with a model refusal that echoed internal XML delimiters.
      const leakedInternalTag = outcome.text.includes('<user_question>') || outcome.text.includes('</user_question>')
      if (cacheKey && outcome.source === AI_RESPONSE_SOURCE.live && outcome.text.length > 0 && !leakedInternalTag) {
        await this.cacheService.setCachedResponse(cacheKey, payload)
      }
      flight?.resolve(payload)

      const latencyMs = Math.max(0, this.now() - startedAtMs)
      input.onEvent({
        type: AI_STREAM_EVENT_TYPE.done,
        provider: outcome.provider,
        model: outcome.model,
        source: outcome.source,
        cached: false,
        degraded: outcome.degraded,
        citations: context.citations,
        latencyMs,
        remainingToday,
        dailyLimit,
      })
      this.captureCompletion(actor, body.locale, outcome.provider, outcome.source, false, outcome.degraded, latencyMs)
    } catch (error: unknown) {
      flight?.reject(error)
      if (!requestController.signal.aborted) {
        input.onEvent({
          type: AI_STREAM_EVENT_TYPE.error,
          code: AI_ERROR_CODE.INTERNAL_ERROR,
          message: 'Unexpected AI streaming error.',
        })
      }
    } finally {
      flight?.cleanup()
      clearTimeout(hardTimer)
      input.signal.removeEventListener('abort', onParentAbort)
      this.activeControllers.delete(requestController)
    }
  }

  /**
   * Awaits a matching in-flight leader promise (`true` = request finished or aborted;
   * `false` = leader failed, so this waiter should fall back to executing its own call).
   */
  private async tryCoalesceInFlight(params: CoalesceFlightParams): Promise<boolean> {
    const { existingFlight, input, startedAtMs, remainingToday, dailyLimit, requestController, isHardTimedOut } = params
    try {
      const coalesced = await awaitWithAbort(existingFlight, requestController.signal)
      if (requestController.signal.aborted) {
        return true
      }
      this.streamBufferedResponse({
        input,
        startedAtMs,
        actor: input.actor,
        locale: input.body.locale,
        provider: coalesced.provider,
        model: coalesced.model,
        source: AI_RESPONSE_SOURCE.cache,
        text: coalesced.text,
        citations: coalesced.citations,
        remainingToday,
        dailyLimit,
        signal: requestController.signal,
      })
      return true
    } catch (error: unknown) {
      if (isHardTimedOut()) {
        input.onEvent({
          type: AI_STREAM_EVENT_TYPE.error,
          code: AI_ERROR_CODE.UPSTREAM_TIMEOUT,
          message: 'AI stream exceeded maximum duration.',
        })
        return true
      }
      if (requestController.signal.aborted) {
        return true
      }
      this.logger.debug(`Single-flight waiter fell back after leader error: ${String(error)}`)
      return false
    }
  }

  /**
   * Iterates candidate adapters in failover order. Delays emitting SSE `meta` until the first
   * visible text chunk arrives so pre-stream `429`/`5xx`/TTFT timeouts or empty reasoning outputs
   * can trip the 60s circuit breaker and fail over transparently with accurate final metadata.
   */
  private async streamFromCandidates(params: FailoverStreamParams): Promise<FailoverStreamOutcome> {
    const {
      input,
      context,
      candidates,
      maxOutputTokens,
      isLocalOnly,
      hasLiveCandidates,
      forceLocalFallback,
      remainingToday,
      dailyLimit,
      requestController,
      isHardTimedOut,
      flight,
    } = params

    let metaEmitted = false
    let activeProvider: AiConcreteProviderId = AI_CONCRETE_PROVIDERS['local-fallback']
    let activeModel = LOCAL_FALLBACK_MODEL_ID
    let activeSource: AiResponseSource = AI_RESPONSE_SOURCE['local-fallback']
    let degraded = forceLocalFallback
    let accumulated = ''

    for (let i = 0; i < candidates.length; i += 1) {
      const adapter = candidates[i]
      if (!adapter) {
        continue
      }
      const isLastCandidate = i === candidates.length - 1
      let emittedFromAdapter = false

      try {
        for await (const chunk of adapter.stream({
          messages: context.messages,
          userQuery: context.sanitizedUserQuery,
          locale: input.body.locale,
          maxOutputTokens,
          signal: requestController.signal,
          citations: context.citations,
        })) {
          if (requestController.signal.aborted) {
            break
          }
          if (!chunk.text) {
            continue
          }
          if (!metaEmitted) {
            metaEmitted = true
            emittedFromAdapter = true
            activeProvider = adapter.id
            activeModel = adapter.model
            activeSource =
              adapter.id === AI_CONCRETE_PROVIDERS['local-fallback']
                ? AI_RESPONSE_SOURCE['local-fallback']
                : AI_RESPONSE_SOURCE.live
            degraded =
              forceLocalFallback ||
              (adapter.id === AI_CONCRETE_PROVIDERS['local-fallback'] && !isLocalOnly && hasLiveCandidates)
            input.onEvent({
              type: AI_STREAM_EVENT_TYPE.meta,
              requestId: input.requestId,
              provider: activeProvider,
              model: activeModel,
              source: activeSource,
              cached: false,
              degraded,
              citations: context.citations,
              remainingToday,
              dailyLimit,
            })
          }
          accumulated += chunk.text
          input.onEvent({ type: AI_STREAM_EVENT_TYPE.delta, text: chunk.text })
        }

        if (requestController.signal.aborted) {
          if (isHardTimedOut()) {
            input.onEvent({
              type: AI_STREAM_EVENT_TYPE.error,
              code: AI_ERROR_CODE.UPSTREAM_TIMEOUT,
              message: 'AI stream exceeded maximum duration.',
            })
          }
          flight?.reject(new Error('Stream aborted'))
          return { completed: false }
        }

        if (emittedFromAdapter) {
          return {
            completed: true,
            provider: activeProvider,
            model: activeModel,
            source: activeSource,
            degraded,
            text: accumulated,
          }
        }

        if (!isLastCandidate) {
          this.recordPreStreamFailover(
            adapter.id,
            candidates[i + 1]?.id,
            input.body.locale,
            AI_ERROR_CODE.PROVIDER_UNAVAILABLE,
            `AI provider "${adapter.id}" completed with empty visible output; failing over to "${candidates[i + 1]?.id ?? 'none'}".`,
          )
        }
      } catch (error: unknown) {
        if (requestController.signal.aborted && !isHardTimedOut()) {
          flight?.reject(error)
          return { completed: false }
        }
        if (emittedFromAdapter || isLastCandidate) {
          const errorCode =
            isHardTimedOut() || (error instanceof AiProviderError && error.code === AI_ERROR_CODE.UPSTREAM_TIMEOUT)
              ? AI_ERROR_CODE.UPSTREAM_TIMEOUT
              : AI_ERROR_CODE.PROVIDER_UNAVAILABLE
          input.onEvent({
            type: AI_STREAM_EVENT_TYPE.error,
            code: errorCode,
            message:
              errorCode === AI_ERROR_CODE.UPSTREAM_TIMEOUT
                ? 'Upstream AI provider timed out.'
                : 'AI provider is temporarily unavailable.',
          })
          flight?.reject(error)
          return { completed: false }
        }

        const failoverReason = error instanceof AiProviderError ? error.code : AI_ERROR_CODE.PROVIDER_UNAVAILABLE
        this.recordPreStreamFailover(
          adapter.id,
          candidates[i + 1]?.id,
          input.body.locale,
          failoverReason,
          `AI provider "${adapter.id}" failed pre-stream; failing over to "${candidates[i + 1]?.id ?? 'none'}": ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }

    input.onEvent({
      type: AI_STREAM_EVENT_TYPE.error,
      code: AI_ERROR_CODE.PROVIDER_UNAVAILABLE,
      message: 'No AI provider produced a response.',
    })
    flight?.reject(new Error('No AI provider produced a response'))
    return { completed: false }
  }

  /**
   * Streams pre-computed text (Tier 0 curated starter, Tier 1 cache hit, or single-flight coalesced reply)
   * using the standard `meta -> delta* -> done` SSE envelope and records completion telemetry.
   */
  private streamBufferedResponse(params: BufferedStreamParams): void {
    const { input, startedAtMs, actor, locale, provider, model, source, text, citations, remainingToday, dailyLimit } =
      params
    const abortSignal = params.signal ?? input.signal
    input.onPrepareHeaders()
    input.onEvent({
      type: AI_STREAM_EVENT_TYPE.meta,
      requestId: input.requestId,
      provider,
      model,
      source,
      cached: true,
      degraded: false,
      citations,
      remainingToday,
      dailyLimit,
    })
    for (const piece of chunkTextForSse(text, AI_STREAM_CHUNK_BATCH_SIZE.buffered)) {
      if (abortSignal.aborted) {
        return
      }
      input.onEvent({ type: AI_STREAM_EVENT_TYPE.delta, text: piece })
    }
    const latencyMs = Math.max(0, this.now() - startedAtMs)
    input.onEvent({
      type: AI_STREAM_EVENT_TYPE.done,
      provider,
      model,
      source,
      cached: true,
      degraded: false,
      citations,
      latencyMs,
      remainingToday,
      dailyLimit,
    })
    this.captureCompletion(actor, locale, provider, source, true, false, latencyMs)
  }

  private buildPublicProviderOptions(liveAvailable: boolean, globalDegraded: boolean): AiProviderOption[] {
    const providers: AiProviderOption[] = [
      {
        id: AI_PROVIDERS.auto,
        label: AI_PROVIDER_PROFILES.auto.label,
        available: true,
        isDefault: true,
        maxInputChars: AI_PROVIDER_PROFILES.auto.maxInputChars,
        maxOutputTokens: AI_PROVIDER_PROFILES.auto.maxOutputTokens,
        speedTier: AI_PROVIDER_PROFILES.auto.speedTier,
        modelHint: liveAvailable ? AUTO_PROVIDER_MODEL_HINT : LOCAL_FALLBACK_MODEL_ID,
        descriptionKey: AI_PROVIDER_PROFILES.auto.descriptionKey,
      },
    ]

    for (const providerId of AI_PREFERRED_CLOUD_PROVIDER_ORDER) {
      const adapter = this.options.adapters.get(providerId)
      if (!adapter) {
        continue
      }
      const profile = AI_PROVIDER_PROFILES[providerId]
      const configured = adapter.isConfigured()
      const cooldownRemainingSeconds =
        configured && !globalDegraded ? this.getCircuitRemainingSeconds(providerId) : undefined
      const unavailableReason = !configured
        ? AI_PROVIDER_UNAVAILABLE_REASON.unconfigured
        : globalDegraded
          ? AI_PROVIDER_UNAVAILABLE_REASON.global_degraded
          : cooldownRemainingSeconds !== undefined
            ? AI_PROVIDER_UNAVAILABLE_REASON.cooldown
            : undefined
      providers.push({
        id: providerId,
        label: profile.label,
        available: unavailableReason === undefined,
        ...(unavailableReason ? { unavailableReason } : {}),
        ...(cooldownRemainingSeconds !== undefined ? { cooldownRemainingSeconds } : {}),
        isDefault: false,
        maxInputChars: profile.maxInputChars,
        maxOutputTokens: profile.maxOutputTokens,
        speedTier: profile.speedTier,
        modelHint: adapter.model,
        descriptionKey: profile.descriptionKey,
        ...(profile.privacyNoteKey ? { privacyNoteKey: profile.privacyNoteKey } : {}),
      })
    }

    const localAdapter = this.options.adapters.get(AI_CONCRETE_PROVIDERS['local-fallback'])
    providers.push({
      id: AI_PROVIDERS['local-fallback'],
      label: AI_PROVIDER_PROFILES['local-fallback'].label,
      available: true,
      isDefault: false,
      maxInputChars: AI_PROVIDER_PROFILES['local-fallback'].maxInputChars,
      maxOutputTokens: AI_PROVIDER_PROFILES['local-fallback'].maxOutputTokens,
      speedTier: AI_PROVIDER_PROFILES['local-fallback'].speedTier,
      modelHint: localAdapter?.model ?? LOCAL_FALLBACK_MODEL_ID,
      descriptionKey: AI_PROVIDER_PROFILES['local-fallback'].descriptionKey,
    })

    return providers
  }

  private hasLiveCandidatesForRequest(provider: AiProviderId, isLocalOnly: boolean): boolean {
    if (isLocalOnly) {
      return false
    }
    if (provider === AI_PROVIDERS.auto) {
      return this.hasAvailableLiveProvider()
    }
    return Boolean(this.options.adapters.get(provider)?.isConfigured() && !this.isCircuitOpen(provider))
  }

  private resolveCandidateChain(requested: AiProviderId, forceLocalFallback: boolean): AiProviderAdapter[] {
    const localAdapter =
      this.options.adapters.get(AI_CONCRETE_PROVIDERS['local-fallback']) ?? new LocalFallbackAdapter()
    if (forceLocalFallback || requested === AI_PROVIDERS['local-fallback']) {
      return [localAdapter]
    }

    if (requested === AI_PROVIDERS.auto) {
      const chain: AiProviderAdapter[] = []
      for (const id of AI_PREFERRED_CLOUD_PROVIDER_ORDER) {
        const adapter = this.options.adapters.get(id)
        if (adapter?.isConfigured() && !this.isCircuitOpen(id)) {
          chain.push(adapter)
        }
      }
      chain.push(localAdapter)
      return chain
    }

    // Explicit provider privacy isolation: never route a user-selected cloud provider through a different cloud vendor.
    const explicit = this.options.adapters.get(requested)
    if (!explicit?.isConfigured()) {
      return []
    }
    if (this.isCircuitOpen(requested)) {
      return [localAdapter]
    }
    return [explicit, localAdapter]
  }

  private recordPreStreamFailover(
    fromProvider: AiConcreteProviderId,
    toProvider: AiConcreteProviderId | undefined,
    locale: string,
    reason: AiErrorCode,
    logMessage: string,
  ): void {
    this.tripCircuit(fromProvider)
    this.posthog?.captureAnonymous(SERVER_ANALYTICS_EVENTS.aiChatProviderFailover, {
      fromProvider,
      toProvider: toProvider ?? AI_CONCRETE_PROVIDERS['local-fallback'],
      locale,
      reason,
    })
    this.logger.warn(logMessage)
  }

  private now(): number {
    return (this.options.nowMs ?? Date.now)()
  }

  private getCircuitRemainingSeconds(id: AiConcreteProviderId): number | undefined {
    const openUntil = this.circuitOpenUntil.get(id)
    if (openUntil === undefined) {
      return undefined
    }
    const remainingMs = openUntil - this.now()
    if (remainingMs <= 0) {
      this.circuitOpenUntil.delete(id)
      return undefined
    }
    return Math.max(1, Math.ceil(remainingMs / 1_000))
  }

  private isCircuitOpen(id: AiConcreteProviderId): boolean {
    return this.getCircuitRemainingSeconds(id) !== undefined
  }

  private tripCircuit(id: AiConcreteProviderId): void {
    if (id === AI_CONCRETE_PROVIDERS['local-fallback']) {
      return
    }
    const cooldown = this.options.circuitCooldownMs ?? AI_PROVIDER_CIRCUIT_COOLDOWN_MS
    this.circuitOpenUntil.set(id, this.now() + cooldown)
  }

  private hasAvailableLiveProvider(): boolean {
    for (const [id, adapter] of this.options.adapters) {
      if (id !== AI_CONCRETE_PROVIDERS['local-fallback'] && adapter.isConfigured() && !this.isCircuitOpen(id)) {
        return true
      }
    }
    return false
  }

  private captureCompletion(
    actor: AiQuotaActor,
    locale: string,
    provider: AiConcreteProviderId,
    source: AiResponseSource,
    cached: boolean,
    degraded: boolean,
    latencyMs: number,
  ): void {
    const props = {
      provider,
      source,
      cached,
      degraded,
      latencyMs: Math.max(0, Math.round(latencyMs)),
      role: actor.role,
      locale,
    }
    if (actor.userId) {
      this.posthog?.captureForUser(actor.userId, SERVER_ANALYTICS_EVENTS.aiChatCompleted, props)
    } else {
      this.posthog?.captureAnonymous(SERVER_ANALYTICS_EVENTS.aiChatCompleted, props)
    }
  }
}
