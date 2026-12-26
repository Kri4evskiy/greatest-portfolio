import {
  AI_CHAT_LIMITS,
  AI_CONCRETE_PROVIDERS,
  AI_PROVIDERS,
  AI_RESPONSE_SOURCE,
  AiConcreteProviderIdEnum,
  type AiProviderId,
  AiProviderIdEnum,
  type AiResponseSource,
  AiResponseSourceEnum,
} from '@repo/shared-schemas'
import { z } from 'zod'

export const AI_CHAT_SESSION_STORAGE_KEY = 'workfolio:ai:chat:v1'
export const AI_TOOLTIP_SEEN_STORAGE_KEY = 'workfolio:ai:tooltip-seen:v1'

export const StoredAiMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  provider: AiConcreteProviderIdEnum.optional(),
  model: z.string().optional(),
  source: AiResponseSourceEnum.optional(),
  cached: z.boolean().optional(),
  degraded: z.boolean().optional(),
  citations: z.array(z.string()).optional(),
})
export type StoredAiMessage = z.infer<typeof StoredAiMessageSchema>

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
    return validated.success ? validated.data : createEmptyStoredAiChatState()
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
      messages: state.messages.slice(-AI_CHAT_LIMITS.maxHistoryMessages),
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

export function createAssistantMessageStub(id: string): StoredAiMessage {
  return {
    id,
    role: 'assistant',
    content: '',
    provider: AI_CONCRETE_PROVIDERS['local-fallback'],
    source: AI_RESPONSE_SOURCE['local-fallback'],
  }
}

export type { AiProviderId, AiResponseSource }
