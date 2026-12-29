import {
  AI_CONCRETE_PROVIDERS,
  AI_PROVIDER_PROFILES,
  AI_PROVIDER_UNAVAILABLE_REASON,
  AI_PROVIDERS,
  type AiConcreteProviderId,
  type AiProviderId,
  type AiProviderOption,
} from '@repo/shared-schemas'
import { appConfig } from '../../../config/app.config.js'
import {
  AI_OPENROUTER_REASONING_BODY,
  AI_OPENROUTER_TTFT_TIMEOUT_MS,
  AI_PREFERRED_CLOUD_PROVIDER_ORDER,
  AI_PROVIDER_CIRCUIT_COOLDOWN_MS,
  AI_PROVIDER_FATAL_CIRCUIT_COOLDOWN_MS,
  AUTO_PROVIDER_MODEL_HINT,
  buildCloudflareAiChatCompletionsUrl,
  CLOUDFLARE_AI_UNCONFIGURED_URL,
  GROQ_CHAT_COMPLETIONS_URL,
  LOCAL_FALLBACK_MODEL_ID,
  NVIDIA_NIM_CHAT_COMPLETIONS_URL,
  OPENROUTER_APP_TITLE,
  OPENROUTER_CHAT_COMPLETIONS_URL,
} from '../ai.constants.js'
import type { AiProviderAdapter } from './ai-provider.interface.js'
import { LocalFallbackAdapter } from './local-fallback.adapter.js'
import { OpenAiCompatibleAdapter } from './openai-compatible.adapter.js'

export interface AiProviderRegistryOptions {
  adapters: ReadonlyMap<AiConcreteProviderId, AiProviderAdapter>
  nowMs?: (() => number) | undefined
  circuitCooldownMs?: number | undefined
  fatalCircuitCooldownMs?: number | undefined
}

/** Summarizes runtime mode, Redis presence, and configured cloud LLM providers for grounding context. */
export function buildDefaultCapabilitiesSummary(): string {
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

/** Instantiates the default Strategy adapter map from validated `appConfig.ai` environment settings. */
export function createDefaultAdapters(): Map<AiConcreteProviderId, AiProviderAdapter> {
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
 * Owns the configured LLM adapter map, per-provider circuit breaker cooldowns
 * (`60s` transient / `15m` fatal HTTP 400/401/403/404), failover candidate chain resolution,
 * and public `/api/ai/config` provider projection.
 */
export class AiProviderRegistry {
  private readonly circuitOpenUntil = new Map<AiConcreteProviderId, number>()
  private readonly adapters: ReadonlyMap<AiConcreteProviderId, AiProviderAdapter>
  private readonly nowMs: () => number
  private readonly circuitCooldownMs: number
  private readonly fatalCircuitCooldownMs: number

  constructor(options: AiProviderRegistryOptions) {
    this.adapters = options.adapters
    this.nowMs = options.nowMs ?? Date.now
    this.circuitCooldownMs = options.circuitCooldownMs ?? AI_PROVIDER_CIRCUIT_COOLDOWN_MS
    this.fatalCircuitCooldownMs = options.fatalCircuitCooldownMs ?? AI_PROVIDER_FATAL_CIRCUIT_COOLDOWN_MS
  }

  getAdapter(id: AiConcreteProviderId): AiProviderAdapter | undefined {
    return this.adapters.get(id)
  }

  hasAvailableLiveProvider(): boolean {
    for (const [id, adapter] of this.adapters) {
      if (id !== AI_CONCRETE_PROVIDERS['local-fallback'] && adapter.isConfigured() && !this.isCircuitOpen(id)) {
        return true
      }
    }
    return false
  }

  hasLiveCandidatesForRequest(provider: AiProviderId, isLocalOnly: boolean): boolean {
    if (isLocalOnly) {
      return false
    }
    if (provider === AI_PROVIDERS.auto) {
      return this.hasAvailableLiveProvider()
    }
    return Boolean(this.adapters.get(provider)?.isConfigured() && !this.isCircuitOpen(provider))
  }

  /**
   * Resolves ordered adapters for the request:
   * - `auto`: configured non-tripped cloud providers in priority order, ending with `local-fallback`.
   * - explicit cloud provider: strictly `[explicit, local-fallback]` (privacy isolation — never silently
   *   reroutes a user-chosen vendor through another cloud vendor).
   */
  resolveCandidateChain(requested: AiProviderId, forceLocalFallback: boolean): AiProviderAdapter[] {
    const localAdapter = this.adapters.get(AI_CONCRETE_PROVIDERS['local-fallback']) ?? new LocalFallbackAdapter()
    if (forceLocalFallback || requested === AI_PROVIDERS['local-fallback']) {
      return [localAdapter]
    }

    if (requested === AI_PROVIDERS.auto) {
      const chain: AiProviderAdapter[] = []
      for (const id of AI_PREFERRED_CLOUD_PROVIDER_ORDER) {
        const adapter = this.adapters.get(id)
        if (adapter?.isConfigured() && !this.isCircuitOpen(id)) {
          chain.push(adapter)
        }
      }
      chain.push(localAdapter)
      return chain
    }

    const explicit = this.adapters.get(requested)
    if (!explicit?.isConfigured()) {
      return []
    }
    if (this.isCircuitOpen(requested)) {
      return [localAdapter]
    }
    return [explicit, localAdapter]
  }

  /** Builds the ordered list of provider options exposed by `GET /api/ai/config`. */
  buildPublicProviderOptions(liveAvailable: boolean, globalDegraded: boolean): AiProviderOption[] {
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
      const adapter = this.adapters.get(providerId)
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

    const localAdapter = this.adapters.get(AI_CONCRETE_PROVIDERS['local-fallback'])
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

  /** Opens the circuit breaker for a failing cloud provider (`local-fallback` never trips). */
  tripCircuit(id: AiConcreteProviderId, options?: { fatal?: boolean | undefined }): void {
    if (id === AI_CONCRETE_PROVIDERS['local-fallback']) {
      return
    }
    const cooldownMs = options?.fatal ? this.fatalCircuitCooldownMs : this.circuitCooldownMs
    this.circuitOpenUntil.set(id, this.nowMs() + cooldownMs)
  }

  isCircuitOpen(id: AiConcreteProviderId): boolean {
    return this.getCircuitRemainingSeconds(id) !== undefined
  }

  /** Returns remaining cooldown seconds (rounded up) or `undefined` once expired/closed. */
  getCircuitRemainingSeconds(id: AiConcreteProviderId): number | undefined {
    const openUntil = this.circuitOpenUntil.get(id)
    if (openUntil === undefined) {
      return undefined
    }
    const remainingMs = openUntil - this.nowMs()
    if (remainingMs <= 0) {
      this.circuitOpenUntil.delete(id)
      return undefined
    }
    return Math.max(1, Math.ceil(remainingMs / 1_000))
  }
}
