import {
  AI_CHAT_LIMITS,
  AI_PROVIDERS,
  AiConcreteProviderIdEnum,
  type AiProviderId,
  AiProviderIdEnum,
  type AiResponseSource,
  AiResponseSourceEnum,
  AiStarterPromptIdEnum,
} from '@repo/shared-schemas'
import { z } from 'zod'

export const AI_CHAT_SESSION_STORAGE_KEY = 'workfolio:ai:chat'
export const AI_TOOLTIP_SEEN_STORAGE_KEY = 'workfolio:ai:tooltip-seen'

export const StoredAiMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  starterId: AiStarterPromptIdEnum.optional(),
  provider: AiConcreteProviderIdEnum.optional(),
  model: z.string().optional(),
  source: AiResponseSourceEnum.optional(),
  cached: z.boolean().optional(),
  degraded: z.boolean().optional(),
  citations: z.array(z.string()).optional(),
})
export type StoredAiMessage = z.infer<typeof StoredAiMessageSchema>

/**
 * Strips empty assistant stubs and any trailing unanswered user turn left over
 * from a mid-stream tab reload or aborted request so orphan bubbles never persist.
 */
export function sanitizeStoredMessages(messages: readonly StoredAiMessage[]): StoredAiMessage[] {
  const filtered = messages.filter((item) => item.role !== 'assistant' || item.content.trim().length > 0)
  while (filtered.length > 0 && filtered[filtered.length - 1]?.role === 'user') {
    filtered.pop()
  }
  return filtered.slice(-AI_CHAT_LIMITS.maxHistoryMessages)
}

export const StoredAiChatStateSchema = z.object({
  messages: z.array(StoredAiMessageSchema).max(AI_CHAT_LIMITS.maxHistoryMessages),
  draft: z.string().max(AI_CHAT_LIMITS.absoluteMaxMessageLength),
  provider: AiProviderIdEnum,
})
export type StoredAiChatState = z.infer<typeof StoredAiChatStateSchema>

export function createEmptyStoredAiChatState(): StoredAiChatState {
  return {
    messages: [],
    draft: '',
    provider: AI_PROVIDERS.auto,
  }
}

export function readAiChatSessionState(): StoredAiChatState {
  if (typeof window === 'undefined') {
    return createEmptyStoredAiChatState()
  }
  try {
    const raw = window.sessionStorage.getItem(AI_CHAT_SESSION_STORAGE_KEY)
    if (!raw) {
      return createEmptyStoredAiChatState()
    }
    const parsedJson: unknown = JSON.parse(raw)
    const validated = StoredAiChatStateSchema.safeParse(parsedJson)
    if (!validated.success) {
      return createEmptyStoredAiChatState()
    }
    return {
      ...validated.data,
      messages: sanitizeStoredMessages(validated.data.messages),
    }
  } catch {
    return createEmptyStoredAiChatState()
  }
}

export function writeAiChatSessionState(state: StoredAiChatState): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    const bounded: StoredAiChatState = {
      messages: sanitizeStoredMessages(state.messages),
      draft: state.draft.slice(0, AI_CHAT_LIMITS.absoluteMaxMessageLength),
      provider: state.provider,
    }
    window.sessionStorage.setItem(AI_CHAT_SESSION_STORAGE_KEY, JSON.stringify(bounded))
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function clearAiChatSessionState(): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.sessionStorage.removeItem(AI_CHAT_SESSION_STORAGE_KEY)
  } catch {
    // Ignore
  }
}

export function hasSeenAiIntroTooltip(): boolean {
  if (typeof window === 'undefined') {
    return true
  }
  try {
    return window.localStorage.getItem(AI_TOOLTIP_SEEN_STORAGE_KEY) === '1'
  } catch {
    return true
  }
}

export function markAiIntroTooltipSeen(): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.setItem(AI_TOOLTIP_SEEN_STORAGE_KEY, '1')
  } catch {
    // Ignore
  }
}

/** Leaves `provider` and `source` unset until SSE `meta` arrives so no false badge flashes during Thinking. */
export function createAssistantMessageStub(id: string): StoredAiMessage {
  return {
    id,
    role: 'assistant',
    content: '',
  }
}

export type { AiProviderId, AiResponseSource }
