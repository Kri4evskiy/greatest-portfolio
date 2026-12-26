import {
  AI_ERROR_CODE,
  AI_STREAM_EVENT_TYPE,
  type AiChatRequest,
  type AiErrorCode,
  AiErrorCodeEnum,
  type AiStreamEvent,
  AiStreamEventSchema,
  API_ENDPOINTS,
} from '@repo/shared-schemas'
import { refreshSessionSingleFlight } from '@/shared/lib/auth-refresh-coordinator'

const SSE_DATA_PREFIX = 'data:'

export class AiStreamClientError extends Error {
  readonly status: number
  readonly code: AiErrorCode
  readonly retryAfterSeconds: number | undefined
  readonly quotaLimit: number | undefined

  constructor(
    message: string,
    status: number,
    code: AiErrorCode,
    options?: { retryAfterSeconds?: number | undefined; quotaLimit?: number | undefined },
  ) {
    super(message)
    this.name = 'AiStreamClientError'
    this.status = status
    this.code = code
    this.retryAfterSeconds = options?.retryAfterSeconds
    this.quotaLimit = options?.quotaLimit
  }
}

export interface StreamAiChatOptions {
  signal: AbortSignal
  onEvent: (event: AiStreamEvent) => void
}

interface ErrorResponseShape {
  code?: unknown
  message?: unknown
  retryAfterSeconds?: unknown
  quotaLimit?: unknown
}

function parsePositiveIntHeader(raw: string | null): number | undefined {
  if (!raw) {
    return undefined
  }
  const parsed = Number.parseInt(raw, 10)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
}

function resolveFallbackErrorCode(status: number): AiErrorCode {
  if (status === 401) {
    return AI_ERROR_CODE.ACCESS_TOKEN_EXPIRED
  }
  if (status === 429) {
    return AI_ERROR_CODE.BURST_EXCEEDED
  }
  if (status === 503) {
    return AI_ERROR_CODE.PROVIDER_UNAVAILABLE
  }
  return AI_ERROR_CODE.INTERNAL_ERROR
}

function parseSseDataLine(rawLine: string): AiStreamEvent | null {
  const line = rawLine.trim()
  if (!line || line.startsWith(':') || !line.startsWith(SSE_DATA_PREFIX)) {
    return null
  }
  const rawJson = line.slice(SSE_DATA_PREFIX.length).trim()
  if (!rawJson) {
    return null
  }
  try {
    const parsed = AiStreamEventSchema.safeParse(JSON.parse(rawJson))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

async function parseErrorResponse(response: Response): Promise<AiStreamClientError> {
  const retryAfterHeader = parsePositiveIntHeader(response.headers.get('retry-after'))
  let payload: ErrorResponseShape | null = null
  try {
    const parsed: unknown = await response.json()
    if (typeof parsed === 'object' && parsed !== null) {
      payload = parsed as ErrorResponseShape
    }
  } catch {
    payload = null
  }

  const parsedCode = AiErrorCodeEnum.safeParse(payload?.code)
  const code = parsedCode.success ? parsedCode.data : resolveFallbackErrorCode(response.status)
  const message =
    typeof payload?.message === 'string' && payload.message.trim().length > 0
      ? payload.message
      : `AI request failed (${response.status})`

  const retryAfterSeconds =
    typeof payload?.retryAfterSeconds === 'number' && payload.retryAfterSeconds > 0
      ? Math.ceil(payload.retryAfterSeconds)
      : retryAfterHeader
  const quotaLimit = typeof payload?.quotaLimit === 'number' && payload.quotaLimit > 0 ? payload.quotaLimit : undefined

  return new AiStreamClientError(message, response.status, code, { retryAfterSeconds, quotaLimit })
}

async function postAiChat(request: AiChatRequest, signal: AbortSignal): Promise<Response> {
  return fetch(API_ENDPOINTS.aiChat, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify(request),
    signal,
  })
}

/**
 * Streams `POST /api/ai/chat` over Fetch + `ReadableStream` SSE with:
 * - single-attempt transparent `401` Silent Refresh retry via `refreshSessionSingleFlight()`,
 * - structured pre-stream JSON error extraction (`code`, `Retry-After`, `quotaLimit`),
 * - Zod validation of every SSE `data:` frame,
 * - deterministic reader cleanup in `finally`.
 */
export async function streamAiChat(request: AiChatRequest, options: StreamAiChatOptions): Promise<void> {
  let response = await postAiChat(request, options.signal)

  if (response.status === 401) {
    const refreshed = await refreshSessionSingleFlight()
    if (refreshed) {
      response = await postAiChat(request, options.signal)
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response)
  }

  if (!response.body) {
    throw new AiStreamClientError('Empty SSE stream body', 502, AI_ERROR_CODE.INTERNAL_ERROR)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''

      for (const rawLine of lines) {
        const event = parseSseDataLine(rawLine)
        if (!event) {
          continue
        }
        options.onEvent(event)
        if (event.type === AI_STREAM_EVENT_TYPE.done || event.type === AI_STREAM_EVENT_TYPE.error) {
          return
        }
      }
    }

    const trailingEvent = parseSseDataLine(buffer)
    if (trailingEvent) {
      options.onEvent(trailingEvent)
    }
  } finally {
    try {
      await reader.cancel()
    } catch {
      // Ignore cancel errors on closed stream
    }
    try {
      reader.releaseLock()
    } catch {
      // Ignore release errors
    }
  }
}
