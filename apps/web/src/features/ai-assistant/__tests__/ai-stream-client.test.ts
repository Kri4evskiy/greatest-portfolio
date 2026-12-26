import { AI_ERROR_CODE, type AiStreamEvent } from '@repo/shared-schemas'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { AiStreamClientError, streamAiChat } from '../lib/ai-stream-client'

vi.mock('@/shared/lib/auth-refresh-coordinator', () => ({
  refreshSessionSingleFlight: vi.fn(async () => true),
}))

const server = setupServer()

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function createChunkedSseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk))
      }
      controller.close()
    },
  })
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
  })
}

describe('streamAiChat (SSE Parsing, 401 Silent Refresh & Structured Errors)', () => {
  it('parses split SSE chunks across boundaries into validated AiStreamEvents', async () => {
    server.use(
      http.post('http://localhost:3000/api/ai/chat', () =>
        createChunkedSseResponse([
          'data: {"type":"meta","requestId":"r1","provider":"local-fallback","model":"local-deterministic-v1",',
          '"source":"curated","cached":true,"degraded":false,"citations":["/architecture"],"remainingToday":3,"dailyLimit":3}\n\n',
          'data: {"type":"delta","text":"Hello "}\n\n',
          'data: {"type":"delta","text":"world"}\n\n',
          'data: {"type":"done","provider":"local-fallback","model":"local-deterministic-v1","source":"curated","cached":true,"degraded":false,"citations":["/architecture"],"latencyMs":5,"remainingToday":3,"dailyLimit":3}\n\n',
        ]),
      ),
    )

    const events: AiStreamEvent[] = []
    await streamAiChat(
      { message: 'Stack overview', locale: 'en', provider: 'auto', history: [] },
      { signal: new AbortController().signal, onEvent: (ev) => events.push(ev) },
    )

    expect(events.map((e) => e.type)).toEqual(['meta', 'delta', 'delta', 'done'])
  })

  it('retries once after 401 using refreshSessionSingleFlight', async () => {
    let attempts = 0
    server.use(
      http.post('http://localhost:3000/api/ai/chat', () => {
        attempts += 1
        if (attempts === 1) {
          return HttpResponse.json({ code: 'ACCESS_TOKEN_EXPIRED', message: 'Expired' }, { status: 401 })
        }
        return createChunkedSseResponse([
          'data: {"type":"done","provider":"local-fallback","model":"local-deterministic-v1","source":"cache","cached":true,"degraded":false,"citations":[],"latencyMs":2,"remainingToday":7,"dailyLimit":10}\n\n',
        ])
      }),
    )

    const events: AiStreamEvent[] = []
    await streamAiChat(
      { message: 'Retry test', locale: 'en', provider: 'auto', history: [] },
      { signal: new AbortController().signal, onEvent: (ev) => events.push(ev) },
    )

    expect(attempts).toBe(2)
    expect(events[0]?.type).toBe('done')
  })

  it('throws structured AiStreamClientError on 429 GUEST_DAILY_LIMIT_REACHED and 400 MESSAGE_TOO_LONG_FOR_PROVIDER', async () => {
    server.use(
      http.post('http://localhost:3000/api/ai/chat', () =>
        HttpResponse.json(
          { code: 'GUEST_DAILY_LIMIT_REACHED', message: 'Limit reached', quotaLimit: 3 },
          { status: 429, headers: { 'Retry-After': '3600' } },
        ),
      ),
    )

    await expect(
      streamAiChat(
        { message: 'Fourth question', locale: 'en', provider: 'auto', history: [] },
        { signal: new AbortController().signal, onEvent: vi.fn() },
      ),
    ).rejects.toMatchObject({
      status: 429,
      code: AI_ERROR_CODE.GUEST_DAILY_LIMIT_REACHED,
      retryAfterSeconds: 3600,
      quotaLimit: 3,
    })

    server.use(
      http.post('http://localhost:3000/api/ai/chat', () =>
        HttpResponse.json({ code: 'MESSAGE_TOO_LONG_FOR_PROVIDER', message: 'Too long' }, { status: 400 }),
      ),
    )

    try {
      await streamAiChat(
        { message: 'x'.repeat(460), locale: 'en', provider: 'groq', history: [] },
        { signal: new AbortController().signal, onEvent: vi.fn() },
      )
      expect.unreachable('Should have thrown')
    } catch (error) {
      expect(error).toBeInstanceOf(AiStreamClientError)
      expect((error as AiStreamClientError).code).toBe(AI_ERROR_CODE.MESSAGE_TOO_LONG_FOR_PROVIDER)
    }
  })
})
