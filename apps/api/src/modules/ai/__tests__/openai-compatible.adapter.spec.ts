import { describe, expect, it, vi } from 'vitest'
import { AiProviderError } from '../adapters/ai-provider.interface.js'
import { OpenAiCompatibleAdapter } from '../adapters/openai-compatible.adapter.js'
import {
  AI_OPENROUTER_REASONING_BODY,
  buildCloudflareAiChatCompletionsUrl,
  OPENROUTER_APP_TITLE,
  OPENROUTER_CHAT_COMPLETIONS_URL,
} from '../ai.constants.js'

function createSseStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk))
      }
      controller.close()
    },
  })
}

describe('OpenAiCompatibleAdapter (Native fetch SSE + ThinkTagFilter)', () => {
  it('parses split SSE chunks, ignores reasoning_content, strips <think>...</think>, and stops on [DONE]', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(
        createSseStream([
          ': keepalive\n\n',
          'data: {"choices":[{"delta":{"reasoning_content":"internal"}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"<thi"}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"nk>secret thought</think>Hello "}}]}\n\n',
          'data: {"choices":[{"delta":{"content":"world!"}}]}\n\n',
          'data: [DONE]\n\n',
        ]),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      )
    })

    const adapter = new OpenAiCompatibleAdapter({
      id: 'groq',
      endpointUrl: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: 'gsk_test_key',
      model: 'qwen/qwen3.8-27b',
      fetchImpl: fetchMock,
    })

    let combined = ''
    for await (const chunk of adapter.stream({
      messages: [{ role: 'user', content: 'hi' }],
      userQuery: 'hi',
      locale: 'en',
      maxOutputTokens: 200,
      signal: new AbortController().signal,
    })) {
      combined += chunk.text
    }

    expect(combined).toBe('Hello world!')
  })

  it('throws retryable AiProviderError on HTTP 429 and redacts secret URL credentials on network error', async () => {
    const rateLimited = new OpenAiCompatibleAdapter({
      id: 'groq',
      endpointUrl: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: 'gsk_test_key',
      model: 'qwen/qwen3.8-27b',
      fetchImpl: vi.fn(async () => new Response('rate limit', { status: 429 })),
    })

    await expect(async () => {
      for await (const _ of rateLimited.stream({
        messages: [{ role: 'user', content: 'hi' }],
        userQuery: 'hi',
        locale: 'en',
        maxOutputTokens: 100,
        signal: new AbortController().signal,
      })) {
        // noop
      }
    }).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE', retryable: true, statusCode: 429 })

    const networkFail = new OpenAiCompatibleAdapter({
      id: 'groq',
      endpointUrl: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: 'gsk_test_key',
      model: 'qwen/qwen3.8-27b',
      fetchImpl: vi.fn(async () => {
        throw new Error('Failed Authorization: Bearer gsk_super_secret_token')
      }),
    })

    try {
      for await (const _ of networkFail.stream({
        messages: [{ role: 'user', content: 'hi' }],
        userQuery: 'hi',
        locale: 'en',
        maxOutputTokens: 100,
        signal: new AbortController().signal,
      })) {
        // noop
      }
      expect.unreachable('should have thrown')
    } catch (error) {
      expect(error).toBeInstanceOf(AiProviderError)
      expect((error as AiProviderError).message).not.toContain('gsk_super_secret_token')
      expect((error as AiProviderError).message).toContain('[Filtered]')
    }
  })

  it('forwards extraHeaders (HTTP-Referer, X-Title) for OpenRouter requests', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response(createSseStream(['data: {"choices":[{"delta":{"content":"ok"}}]}\n\n', 'data: [DONE]\n\n']), {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      })
    })

    const adapter = new OpenAiCompatibleAdapter({
      id: 'openrouter',
      endpointUrl: OPENROUTER_CHAT_COMPLETIONS_URL,
      apiKey: 'sk-or-v1-testkey123456',
      model: 'openrouter/free',
      extraBody: AI_OPENROUTER_REASONING_BODY,
      extraHeaders: {
        'HTTP-Referer': 'https://greatest-workfolio.vercel.app',
        'X-Title': OPENROUTER_APP_TITLE,
      },
      fetchImpl: fetchMock,
    })

    let combined = ''
    for await (const chunk of adapter.stream({
      messages: [{ role: 'user', content: 'hi' }],
      userQuery: 'hi',
      locale: 'en',
      maxOutputTokens: 100,
      signal: new AbortController().signal,
    })) {
      combined += chunk.text
    }

    expect(combined).toBe('ok')
    const [, requestInit] = fetchMock.mock.calls[0] ?? []
    expect(requestInit?.headers).toMatchObject({
      Authorization: 'Bearer sk-or-v1-testkey123456',
      'HTTP-Referer': 'https://greatest-workfolio.vercel.app',
      'X-Title': OPENROUTER_APP_TITLE,
    })
    expect(JSON.parse(String(requestInit?.body ?? '{}'))).toMatchObject({
      reasoning: { effort: 'low', exclude: true },
    })
  })

  it('redacts bare sk-or-v1- and nvapi- API keys without Bearer on network errors', async () => {
    const adapter = new OpenAiCompatibleAdapter({
      id: 'openrouter',
      endpointUrl: OPENROUTER_CHAT_COMPLETIONS_URL,
      apiKey: 'sk-or-v1-testkey123456',
      model: 'openrouter/free',
      fetchImpl: vi.fn(async () => {
        throw new Error('Upstream rejected sk-or-v1-secretkey999 and nvapi-secretkey888')
      }),
    })

    try {
      for await (const _ of adapter.stream({
        messages: [{ role: 'user', content: 'hi' }],
        userQuery: 'hi',
        locale: 'en',
        maxOutputTokens: 100,
        signal: new AbortController().signal,
      })) {
        // noop
      }
      expect.unreachable('should have thrown')
    } catch (error) {
      expect(error).toBeInstanceOf(AiProviderError)
      const message = (error as AiProviderError).message
      expect(message).not.toContain('sk-or-v1-secretkey999')
      expect(message).not.toContain('nvapi-secretkey888')
      expect(message).toBe('Upstream rejected [Filtered] and [Filtered]')
    }
  })

  it('builds encoded Cloudflare Workers AI OpenAI-compatible chat completions URLs', () => {
    expect(buildCloudflareAiChatCompletionsUrl('abc123def456')).toBe(
      'https://api.cloudflare.com/client/v4/accounts/abc123def456/ai/v1/chat/completions',
    )
    expect(buildCloudflareAiChatCompletionsUrl('acc/with space')).toBe(
      'https://api.cloudflare.com/client/v4/accounts/acc%2Fwith%20space/ai/v1/chat/completions',
    )
  })
})
