'use client'

import {
  AI_CHAT_LIMITS,
  AI_ERROR_CODE,
  AI_PROVIDER_PROFILES,
  AI_PROVIDERS,
  AI_RESPONSE_SOURCE,
  AI_STREAM_EVENT_TYPE,
  type AiProviderId,
  type AiResponseSource,
  type AiStarterPromptId,
  type AiStreamEvent,
  hasMeaningfulAiMessage,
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
  INSTANT_REPLY_PACING,
  mapAiErrorToTranslationSpec,
  prefersReducedMotion,
  sleepAbortable,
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
  const [thinkingStartedAt, setThinkingStartedAt] = useState<number | null>(null)
  const [isVerifyingTurnstile, setIsVerifyingTurnstile] = useState(false)
  const [errorSpec, setErrorSpec] = useState<AiErrorTranslationSpec | null>(null)
  const [showGuestUpsell, setShowGuestUpsell] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const turnstileRef = useRef<AiTurnstileBridgeHandle | null>(null)
  const pendingTurnRef = useRef<{
    userId: string
    assistantId: string
    promptText: string
    isStarter: boolean
    hasVisibleText: boolean
  } | null>(null)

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

  const usedStarterIds = useMemo(() => {
    const ids = new Set<AiStarterPromptId>()
    for (const msg of messages) {
      if (msg.role === 'user' && msg.starterId) {
        ids.add(msg.starterId)
      }
    }
    return ids
  }, [messages])

  const rollbackUnansweredTurn = useCallback(() => {
    const pending = pendingTurnRef.current
    pendingTurnRef.current = null
    if (!pending) {
      setMessages((prev) => prev.filter((item) => item.role !== 'assistant' || item.content.length > 0))
      return
    }
    if (!pending.hasVisibleText) {
      setMessages((prev) => prev.filter((item) => item.id !== pending.userId && item.id !== pending.assistantId))
      if (!pending.isStarter) {
        setDraft((current) => (current.trim().length === 0 ? pending.promptText : current))
      }
    }
  }, [])

  const stopStream = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setIsStreaming(false)
    setThinkingStartedAt(null)
    rollbackUnansweredTurn()
  }, [rollbackUnansweredTurn])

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
      if (!hasMeaningfulAiMessage(trimmed) || isStreaming || isVerifyingTurnstile) {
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
        ...(starterId ? { starterId } : {}),
      }
      const assistantId = createMessageId('a')
      const assistantStub = createAssistantMessageStub(assistantId)
      pendingTurnRef.current = {
        userId: userMessage.id,
        assistantId,
        promptText: trimmed,
        isStarter: Boolean(starterId),
        hasVisibleText: false,
      }

      setDraft('')
      setMessages((prev) => [...prev, userMessage, assistantStub].slice(-AI_CHAT_LIMITS.maxHistoryMessages))
      const requestStartedAt = Date.now()
      setThinkingStartedAt(requestStartedAt)
      setIsStreaming(true)

      trackEvent(CLIENT_ANALYTICS_EVENTS.aiAssistantPromptSubmitted, {
        provider: effectiveProvider,
        locale,
        charCount: trimmed.length,
        hasHistory: historySnapshot.length > 0,
      })

      const controller = new AbortController()
      abortRef.current = controller

      const shouldPaceInstant = !prefersReducedMotion()
      let bufferedSource: AiResponseSource | null = null
      let bufferedMeta: AiStreamEvent | null = null
      let bufferedDone: AiStreamEvent | null = null
      let bufferedText = ''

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
                rollbackUnansweredTurn()
                setErrorSpec(
                  mapAiErrorToTranslationSpec(new AiStreamClientError(event.message, 502, event.code), maxInputChars),
                )
                return
              }
              if (event.type === AI_STREAM_EVENT_TYPE.meta) {
                if (shouldPaceInstant && event.source !== AI_RESPONSE_SOURCE.live) {
                  bufferedSource = event.source
                  bufferedMeta = event
                  return
                }
                setMessages((prev) => applyStreamEventToMessages(prev, assistantId, event))
                return
              }
              if (event.type === AI_STREAM_EVENT_TYPE.delta && bufferedSource !== null) {
                bufferedText += event.text
                return
              }
              if (event.type === AI_STREAM_EVENT_TYPE.done && bufferedSource !== null) {
                bufferedDone = event
                return
              }
              if (event.type === AI_STREAM_EVENT_TYPE.delta && event.text.length > 0 && pendingTurnRef.current) {
                pendingTurnRef.current.hasVisibleText = true
              }
              setMessages((prev) => applyStreamEventToMessages(prev, assistantId, event))
            },
          },
        )

        if (bufferedSource !== null && !controller.signal.aborted) {
          const remainingThinkMs = Math.max(0, INSTANT_REPLY_PACING.minThinkingMs - (Date.now() - requestStartedAt))
          await sleepAbortable(remainingThinkMs, controller.signal)
          if (controller.signal.aborted) {
            rollbackUnansweredTurn()
            return
          }
          if (bufferedMeta) {
            const metaEvent = bufferedMeta
            setMessages((prev) => applyStreamEventToMessages(prev, assistantId, metaEvent))
          }
          for (let offset = 0; offset < bufferedText.length; offset += INSTANT_REPLY_PACING.charsPerTick) {
            const slice = bufferedText.slice(offset, offset + INSTANT_REPLY_PACING.charsPerTick)
            if (slice.length > 0 && pendingTurnRef.current) {
              pendingTurnRef.current.hasVisibleText = true
            }
            setMessages((prev) =>
              applyStreamEventToMessages(prev, assistantId, { type: AI_STREAM_EVENT_TYPE.delta, text: slice }),
            )
            if (offset + INSTANT_REPLY_PACING.charsPerTick < bufferedText.length) {
              await sleepAbortable(INSTANT_REPLY_PACING.tickMs, controller.signal)
              if (controller.signal.aborted) {
                break
              }
            }
          }
          if (!controller.signal.aborted && bufferedDone) {
            const doneEvent = bufferedDone
            setMessages((prev) => applyStreamEventToMessages(prev, assistantId, doneEvent))
          }
        }
        if (pendingTurnRef.current?.assistantId === assistantId && !pendingTurnRef.current.hasVisibleText) {
          rollbackUnansweredTurn()
        } else {
          pendingTurnRef.current = null
        }
      } catch (error: unknown) {
        if (controller.signal.aborted) {
          rollbackUnansweredTurn()
          return
        }
        if (error instanceof AiStreamClientError) {
          if (error.code === AI_ERROR_CODE.GUEST_DAILY_LIMIT_REACHED) {
            setShowGuestUpsell(true)
            rollbackUnansweredTurn()
            trackEvent(CLIENT_ANALYTICS_EVENTS.aiAssistantQuotaUpsellShown, {
              reason: error.code,
              locale,
            })
            return
          }
          rollbackUnansweredTurn()
          setErrorSpec(mapAiErrorToTranslationSpec(error, maxInputChars))
        } else {
          rollbackUnansweredTurn()
          setErrorSpec({ key: 'errors.generic' })
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
        }
        if (pendingTurnRef.current?.assistantId === assistantId) {
          pendingTurnRef.current = null
        }
        setIsStreaming(false)
        setThinkingStartedAt(null)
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
      rollbackUnansweredTurn,
      shouldMountTurnstile,
    ],
  )

  return {
    config,
    quota,
    isUnlocked,
    providers,
    selectedProvider: effectiveProvider,
    setSelectedProvider,
    messages,
    usedStarterIds,
    draft,
    setDraft,
    maxInputChars,
    isOverLimit,
    isConfigPending,
    isConfigError,
    isLocalFallbackMode,
    isStreaming,
    thinkingStartedAt,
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
