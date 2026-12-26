import type { AiConcreteProviderId, SupportedLocale } from '@repo/shared-schemas'

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AiStreamRequest {
  messages: AiChatMessage[]
  userQuery: string
  locale: SupportedLocale
  maxOutputTokens: number
  signal: AbortSignal
  citations?: string[] | undefined
}

export interface AiStreamChunk {
  text: string
}

export interface AiProviderAdapter {
  readonly id: AiConcreteProviderId
  readonly model: string
  isConfigured(): boolean
  stream(request: AiStreamRequest): AsyncIterable<AiStreamChunk>
}

export class AiProviderError extends Error {
  constructor(
    message: string,
    readonly code: 'UPSTREAM_TIMEOUT' | 'PROVIDER_UNAVAILABLE',
    readonly retryable: boolean,
    readonly statusCode?: number | undefined,
  ) {
    super(message)
    this.name = 'AiProviderError'
  }
}
