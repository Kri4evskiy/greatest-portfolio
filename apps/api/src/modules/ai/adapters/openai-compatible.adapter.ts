import { AI_ERROR_CODE, type AiConcreteProviderId } from '@repo/shared-schemas'
import { redactSensitiveErrorText } from '../../../common/utils/log-sanitizer.util.js'
import {
  AI_OPENAI_DEFAULT_TEMPERATURE,
  AI_SSE_DATA_PREFIX,
  AI_SSE_DONE_SENTINEL,
  AI_TTFT_TIMEOUT_MS,
} from '../ai.constants.js'
import {
  type AiProviderAdapter,
  AiProviderError,
  type AiStreamChunk,
  type AiStreamRequest,
} from './ai-provider.interface.js'

const THINK_OPEN = '<think>'
const THINK_CLOSE = '</think>'

export interface OpenAiCompatibleAdapterOptions {
  id: AiConcreteProviderId
  endpointUrl: string
  apiKey: string | undefined
  model: string
  extraHeaders?: Record<string, string> | undefined
  extraBody?: Record<string, unknown> | undefined
  ttftTimeoutMs?: number | undefined
  fetchImpl?: typeof fetch | undefined
}

interface OpenAiDeltaChoice {
  delta?: {
    content?: string | null | undefined
    reasoning_content?: string | null | undefined
  }
}

interface OpenAiSsePayload {
  choices?: OpenAiDeltaChoice[] | undefined
}

type ParsedOpenAiSseLine = { kind: 'done' } | { kind: 'delta'; content: string } | { kind: 'ignore' }

/**
 * Finds the longest suffix of `buffer` that could be the start of `tag` split across
 * consecutive TCP chunks (e.g. chunk 1 ends with `"</thi"`, chunk 2 starts with `"nk>Hello"`).
 * Holds back at most `tag.length - 1` characters until the next chunk confirms or disproves the tag.
 */
function findPotentialTagPrefixLength(buffer: string, tag: string): number {
  const maxCheck = Math.min(buffer.length, tag.length - 1)
  for (let len = maxCheck; len > 0; len -= 1) {
    if (tag.startsWith(buffer.slice(-len))) {
      return len
    }
  }
  return 0
}

/** Parses one SSE line from an OpenAI-compatible stream, suppressing `reasoning_content` and keep-alives. */
function parseOpenAiSseLine(rawLine: string): ParsedOpenAiSseLine {
  const line = rawLine.trim()
  if (!line || line.startsWith(':') || !line.startsWith(AI_SSE_DATA_PREFIX)) {
    return { kind: 'ignore' }
  }
  const payloadStr = line.slice(AI_SSE_DATA_PREFIX.length).trim()
  if (payloadStr === AI_SSE_DONE_SENTINEL) {
    return { kind: 'done' }
  }
  try {
    const parsed = JSON.parse(payloadStr) as OpenAiSsePayload
    const content = parsed.choices?.[0]?.delta?.content
    if (typeof content === 'string' && content.length > 0) {
      return { kind: 'delta', content }
    }
  } catch {
    // Ignore malformed or partial JSON frames from upstream keep-alives.
  }
  return { kind: 'ignore' }
}

/**
 * Stateful streaming filter that removes `<think>...</think>` reasoning blocks emitted by
 * Qwen / DeepSeek-style models even when opening or closing tags span arbitrary TCP chunks.
 */
class ThinkTagFilter {
  private insideThink = false
  private pending = ''

  push(chunk: string): string {
    let input = this.pending + chunk
    this.pending = ''
    let output = ''

    while (input.length > 0) {
      if (this.insideThink) {
        const closeIdx = input.indexOf(THINK_CLOSE)
        if (closeIdx === -1) {
          const keep = findPotentialTagPrefixLength(input, THINK_CLOSE)
          this.pending = keep > 0 ? input.slice(-keep) : ''
          return output
        }
        this.insideThink = false
        input = input.slice(closeIdx + THINK_CLOSE.length)
      } else {
        const openIdx = input.indexOf(THINK_OPEN)
        if (openIdx === -1) {
          const keep = findPotentialTagPrefixLength(input, THINK_OPEN)
          if (keep > 0) {
            output += input.slice(0, -keep)
            this.pending = input.slice(-keep)
          } else {
            output += input
          }
          return output
        }
        output += input.slice(0, openIdx)
        this.insideThink = true
        input = input.slice(openIdx + THINK_OPEN.length)
      }
    }

    return output
  }

  flush(): string {
    if (this.insideThink) {
      this.pending = ''
      return ''
    }
    const rest = this.pending
    this.pending = ''
    return rest
  }
}

/**
 * Zero-dependency streaming adapter over Node 24 native `fetch` for OpenAI-compatible
 * Chat Completions SSE endpoints (Groq, OpenRouter, Cloudflare Workers AI, NVIDIA NIM).
 */
export class OpenAiCompatibleAdapter implements AiProviderAdapter {
  readonly id: AiConcreteProviderId
  readonly model: string
  private readonly endpointUrl: string
  private readonly apiKey: string | undefined
  private readonly extraHeaders: Record<string, string>
  private readonly extraBody: Record<string, unknown> | undefined
  private readonly ttftTimeoutMs: number
  private readonly fetchImpl: typeof fetch

  constructor(options: OpenAiCompatibleAdapterOptions) {
    this.id = options.id
    this.endpointUrl = options.endpointUrl
    this.apiKey = options.apiKey?.trim() || undefined
    this.model = options.model
    this.extraHeaders = options.extraHeaders ?? {}
    this.extraBody = options.extraBody
    this.ttftTimeoutMs = options.ttftTimeoutMs ?? AI_TTFT_TIMEOUT_MS
    this.fetchImpl = options.fetchImpl ?? fetch
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey)
  }

  /**
   * Streams completion deltas from the upstream SSE endpoint with:
   * - a configurable TTFT timer (default 12s, 18s for OpenRouter) cleared on the first visible token,
   * - cross-chunk `<think>...</think>` stripping & `reasoning_content` suppression,
   * - credential/token redaction on any thrown `AiProviderError`.
   */
  async *stream(request: AiStreamRequest): AsyncIterable<AiStreamChunk> {
    if (!this.apiKey) {
      throw new AiProviderError(`Provider "${this.id}" is not configured`, AI_ERROR_CODE.PROVIDER_UNAVAILABLE, true)
    }

    const combinedController = new AbortController()
    let ttftTimedOut = false
    const onParentAbort = (): void => {
      combinedController.abort(request.signal.reason)
    }
    if (request.signal.aborted) {
      combinedController.abort(request.signal.reason)
    } else {
      request.signal.addEventListener('abort', onParentAbort, { once: true })
    }

    let ttftTimer: ReturnType<typeof setTimeout> | undefined = setTimeout(() => {
      ttftTimedOut = true
      combinedController.abort()
    }, this.ttftTimeoutMs)
    ttftTimer.unref()

    const clearTtftTimer = (): void => {
      if (ttftTimer !== undefined) {
        clearTimeout(ttftTimer)
        ttftTimer = undefined
      }
    }

    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
    try {
      const response = await this.fetchImpl(this.endpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${this.apiKey}`,
          ...this.extraHeaders,
        },
        body: JSON.stringify({
          model: this.model,
          messages: request.messages,
          stream: true,
          max_tokens: request.maxOutputTokens,
          temperature: AI_OPENAI_DEFAULT_TEMPERATURE,
          ...(this.extraBody ?? {}),
        }),
        signal: combinedController.signal,
      })

      if (!response.ok) {
        const retryable = response.status === 429 || response.status >= 500 || response.status === 408
        throw new AiProviderError(
          `Provider "${this.id}" returned HTTP ${response.status}`,
          AI_ERROR_CODE.PROVIDER_UNAVAILABLE,
          retryable,
          response.status,
        )
      }

      if (!response.body) {
        throw new AiProviderError(
          `Provider "${this.id}" returned an empty stream body`,
          AI_ERROR_CODE.PROVIDER_UNAVAILABLE,
          true,
        )
      }

      reader = response.body.getReader()
      const decoder = new TextDecoder('utf-8')
      const thinkFilter = new ThinkTagFilter()
      let buffer = ''
      let receivedFirstChunk = false

      while (true) {
        const { done, value } = await reader.read()
        if (done) {
          break
        }
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() ?? ''

        for (const rawLine of lines) {
          const parsed = parseOpenAiSseLine(rawLine)
          if (parsed.kind === 'ignore') {
            continue
          }
          if (parsed.kind === 'done') {
            const tail = thinkFilter.flush()
            if (tail.length > 0) {
              clearTtftTimer()
              yield { text: tail }
            }
            return
          }

          const filtered = thinkFilter.push(parsed.content)
          if (filtered.length > 0) {
            if (!receivedFirstChunk) {
              receivedFirstChunk = true
              clearTtftTimer()
            }
            yield { text: filtered }
          }
        }
      }

      const tail = thinkFilter.flush()
      if (tail.length > 0) {
        clearTtftTimer()
        yield { text: tail }
      }
    } catch (error: unknown) {
      if (error instanceof AiProviderError) {
        throw error
      }
      if (ttftTimedOut) {
        throw new AiProviderError(`Provider "${this.id}" TTFT timed out`, AI_ERROR_CODE.UPSTREAM_TIMEOUT, true)
      }
      if (request.signal.aborted) {
        throw error
      }
      const rawMessage = error instanceof Error ? error.message : String(error)
      throw new AiProviderError(redactSensitiveErrorText(rawMessage), AI_ERROR_CODE.PROVIDER_UNAVAILABLE, true)
    } finally {
      clearTtftTimer()
      request.signal.removeEventListener('abort', onParentAbort)
      if (reader) {
        try {
          await reader.cancel()
        } catch {
          // Ignore stream cancel errors during cleanup
        }
        try {
          reader.releaseLock()
        } catch {
          // Ignore lock release errors
        }
      }
    }
  }
}
