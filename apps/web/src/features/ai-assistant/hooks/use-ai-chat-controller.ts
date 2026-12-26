'use client'

import {
  AI_CHAT_LIMITS,
  AI_ERROR_CODE,
  AI_PROVIDER_PROFILES,
  AI_PROVIDERS,
  AI_STREAM_EVENT_TYPE,
  type AiProviderId,
  type AiStarterPromptId,
  ROLES,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { resolveTurnstileSiteKey } from '@/shared/config/env'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import {
  type AiErrorTranslationSpec,
  applyStreamEventToMessages,
  buildFallbackProviders,
  buildRequestHistory,
  createMessageId,
  mapAiErrorToTranslationSpec,
} from '../lib/ai-chat-helpers'
import {
  clearAiChatSessionState,
  createAssistantMessageStub,
  readAiChatSessionState,
  type StoredAiMessage,
  writeAiChatSessionState,
} from '../lib/ai-chat-session-storage'
import { AiStreamClientError, streamAiChat } from '../lib/ai-stream-client'
import { aiConfigQueryKey, useAiConfig } from '../queries/use-ai-config'
import type { AiTurnstileBridgeHandle } from '../ui/ai-turnstile-bridge'

interface UseAiChatControllerParams {
  locale: SupportedLocale
  isOpen: boolean
}

export function useAiChatController({ locale, isOpen }: UseAiChatControllerParams) {
  const queryClient = useQueryClient()
  const { isUnlocked } = useCachedAuth()
  const { data: config, isPending: isConfigPending, isError: isConfigError } = useAiConfig(isUnlocked, isOpen)

  const [messages, setMessages] = useState<StoredAiMessage[]>([])
  const [draft, setDraft] = useState('')
  const [selectedProvider, setSelectedProvider] = useState<AiProviderId>(AI_PROVIDERS.auto)
  const [hasHydratedSession, setHasHydratedSession] = useState(false)
  const [isStreaming, setIsStreaming] = useState(false)
  const [isVerifyingTurnstile, setIsVerifyingTurnstile] = useState(false)
  const [errorSpec, setErrorSpec] = useState<AiErrorTranslationSpec | null>(null)
  const [showGuestUpsell, setShowGuestUpsell] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const turnstileRef = useRef<AiTurnstileBridgeHandle | null>(null)

  const turnstileSiteKey = resolveTurnstileSiteKey()
  const shouldMountTurnstile = Boolean(config?.turnstileRequired && turnstileSiteKey && !isUnlocked)

  const providers = useMemo(() => config?.providers ?? buildFallbackProviders(), [config?.providers])

  // Derive active provider during render instead of syncing via useEffect.
  const effectiveProvider: AiProviderId =
    config && !config.providers.find((item) => item.id === selectedProvider)?.available
      ? AI_PROVIDERS.auto
      : selectedProvider

  const activeProviderOption =
    providers.find((item) => item.id === effectiveProvider) ?? providers.find((item) => item.isDefault) ?? providers[0]
  const maxInputChars = activeProviderOption?.maxInputChars ?? AI_PROVIDER_PROFILES[effectiveProvider].maxInputChars
  const isOverLimit = draft.trim().length > maxInputChars

  const quota = config?.quota
  // Derive guest limit state during render so login automatically clears upsell with zero effect churn.
  const guestLimitReached =
    !isUnlocked && (showGuestUpsell || (quota?.role === ROLES.GUEST && quota.remainingToday === 0))
  const isLocalFallbackMode = config?.mode === AI_PROVIDERS['local-fallback'] || Boolean(quota?.globalDegraded)

  useEffect(() => {
    const restored = readAiChatSessionState()
    setMessages(restored.messages)
    setDraft(restored.draft)
    setSelectedProvider(restored.provider)
    setHasHydratedSession(true)
  }, [])

  useEffect(() => {
    if (!hasHydratedSession) {
      return
    }
    writeAiChatSessionState({
      messages,
      draft,
      provider: effectiveProvider,
    })
  }, [draft, effectiveProvider, hasHydratedSession, messages])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const stopStream = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setIsStreaming(false)
  }, [])

  const clearConversation = useCallback(() => {
    stopStream()
    setMessages([])
    setDraft('')
    setErrorSpec(null)
    setShowGuestUpsell(false)
    clearAiChatSessionState()
  }, [stopStream])

  const submitPrompt = useCallback(
    async (rawText: string, starterId?: AiStarterPromptId) => {
      const trimmed = rawText.trim()
      if (trimmed.length < AI_CHAT_LIMITS.minMessageLength || isStreaming || isVerifyingTurnstile) {
        return
      }
      if (trimmed.length > maxInputChars) {
        setErrorSpec({ key: 'errors.tooLongForProvider', values: { max: maxInputChars } })
        return
      }

      setErrorSpec(null)
      let turnstileToken: string | undefined

      if (shouldMountTurnstile) {
        if (!turnstileRef.current) {
          setErrorSpec({ key: 'turnstile.unavailable' })
          return
        }
        setIsVerifyingTurnstile(true)
        try {
          turnstileToken = await turnstileRef.current.requestToken()
        } catch {
          setErrorSpec({ key: 'turnstile.failed' })
          setIsVerifyingTurnstile(false)
          return
        }
        setIsVerifyingTurnstile(false)
      }

      const historySnapshot = buildRequestHistory(messages)
      const userMessage: StoredAiMessage = {
        id: createMessageId('u'),
        role: 'user',
        content: trimmed,
      }
      const assistantId = createMessageId('a')
      const assistantStub = createAssistantMessageStub(assistantId)

      setDraft('')
      setMessages((prev) => [...prev, userMessage, assistantStub].slice(-AI_CHAT_LIMITS.maxHistoryMessages))
      setIsStreaming(true)

      trackEvent(CLIENT_ANALYTICS_EVENTS.aiAssistantPromptSubmitted, {
        provider: effectiveProvider,
        locale,
        charCount: trimmed.length,
        hasHistory: historySnapshot.length > 0,
      })

      const controller = new AbortController()
      abortRef.current = controller

      try {
        await streamAiChat(
          {
            message: trimmed,
            locale,
            provider: effectiveProvider,
            history: historySnapshot,
            ...(starterId ? { starterId } : {}),
            ...(turnstileToken ? { turnstileToken } : {}),
          },
          {
            signal: controller.signal,
            onEvent: (event) => {
              if (event.type === AI_STREAM_EVENT_TYPE.error) {
                setErrorSpec(
                  mapAiErrorToTranslationSpec(new AiStreamClientError(event.message, 502, event.code), maxInputChars),
                )
                return
              }
              setMessages((prev) => applyStreamEventToMessages(prev, assistantId, event))
            },
          },
        )
      } catch (error: unknown) {
        if (controller.signal.aborted) {
          return
        }
        if (error instanceof AiStreamClientError) {
          if (error.code === AI_ERROR_CODE.GUEST_DAILY_LIMIT_REACHED) {
            setShowGuestUpsell(true)
            setDraft(trimmed)
            setMessages((prev) => prev.filter((item) => item.id !== userMessage.id && item.id !== assistantId))
            trackEvent(CLIENT_ANALYTICS_EVENTS.aiAssistantQuotaUpsellShown, {
              reason: error.code,
              locale,
            })
            return
          }
          setMessages((prev) => prev.filter((item) => item.id !== assistantId || item.content.length > 0))
          setErrorSpec(mapAiErrorToTranslationSpec(error, maxInputChars))
        } else {
          setMessages((prev) => prev.filter((item) => item.id !== assistantId || item.content.length > 0))
          setErrorSpec({ key: 'errors.generic' })
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
        }
        setIsStreaming(false)
        void queryClient.invalidateQueries({ queryKey: aiConfigQueryKey(isUnlocked) })
      }
    },
    [
      effectiveProvider,
      isStreaming,
      isUnlocked,
      isVerifyingTurnstile,
      locale,
      maxInputChars,
      messages,
      queryClient,
      shouldMountTurnstile,
    ],
  )

  return {
    config,
    quota,
    providers,
    selectedProvider: effectiveProvider,
    setSelectedProvider,
    messages,
    draft,
    setDraft,
    maxInputChars,
    isOverLimit,
    isConfigPending,
    isConfigError,
    isLocalFallbackMode,
    isStreaming,
    isVerifyingTurnstile,
    guestLimitReached,
    errorSpec: isUnlocked && errorSpec?.key === 'errors.turnstileRequired' ? null : errorSpec,
    shouldMountTurnstile,
    turnstileSiteKey,
    turnstileRef,
    submitPrompt,
    stopStream,
    clearConversation,
  }
}
