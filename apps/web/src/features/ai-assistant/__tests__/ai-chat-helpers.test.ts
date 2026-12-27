import { AI_CHAT_LIMITS, AI_ERROR_CODE } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import {
  applyStreamEventToMessages,
  buildRequestHistory,
  isSafeRelativeRoute,
  mapAiErrorToTranslationSpec,
  sleepAbortable,
} from '../lib/ai-chat-helpers'
import type { StoredAiMessage } from '../lib/ai-chat-session-storage'
import { AiStreamClientError } from '../lib/ai-stream-client'

describe('ai-chat-helpers', () => {
  it('validates safe relative routes strictly', () => {
    expect(isSafeRelativeRoute('/architecture')).toBe(true)
    expect(isSafeRelativeRoute('/knowledge-base/this-project/ai-gateway')).toBe(true)
    expect(isSafeRelativeRoute('https://evil.example')).toBe(false)
    expect(isSafeRelativeRoute('javascript:alert(1)')).toBe(false)
    expect(isSafeRelativeRoute('//evil')).toBe(false)
    expect(isSafeRelativeRoute('//evil.example')).toBe(false)
  })

  it('builds bounded request history dropping empty messages', () => {
    const messages: StoredAiMessage[] = [
      { id: 'u1', role: 'user', content: '   ' },
      { id: 'u2', role: 'user', content: 'Q1' },
      { id: 'a1', role: 'assistant', content: 'A1' },
    ]
    const history = buildRequestHistory(messages)
    expect(history).toEqual([
      { role: 'user', content: 'Q1' },
      { role: 'assistant', content: 'A1' },
    ])
  })

  it('applies meta, delta, and done SSE events immutably to the target assistant message', () => {
    const initial: StoredAiMessage[] = [
      { id: 'u1', role: 'user', content: 'Hi' },
      { id: 'a1', role: 'assistant', content: '' },
    ]
    const withMeta = applyStreamEventToMessages(initial, 'a1', {
      type: 'meta',
      requestId: 'r1',
      provider: 'groq',
      model: 'qwen/qwen3.8-27b',
      source: 'live',
      cached: false,
      degraded: false,
      citations: ['/architecture'],
      remainingToday: 2,
      dailyLimit: 3,
    })
    const withDelta = applyStreamEventToMessages(withMeta, 'a1', { type: 'delta', text: 'Hello!' })
    const withDone = applyStreamEventToMessages(withDelta, 'a1', {
      type: 'done',
      provider: 'groq',
      model: 'qwen/qwen3.8-27b',
      source: 'live',
      cached: false,
      degraded: false,
      citations: ['/architecture', '/cv'],
      latencyMs: 120,
      remainingToday: 2,
      dailyLimit: 3,
    })

    expect(withDone[1]).toMatchObject({
      content: 'Hello!',
      provider: 'groq',
      source: 'live',
      citations: ['/architecture', '/cv'],
    })
    expect(initial[1]?.content).toBe('')
  })

  it('maps AiStreamClientError codes to typed translation specs', () => {
    expect(
      mapAiErrorToTranslationSpec(new AiStreamClientError('x', 400, AI_ERROR_CODE.MESSAGE_TOO_LONG_FOR_PROVIDER), 250),
    ).toEqual({
      key: 'errors.tooLongForProvider',
      values: { max: 250 },
    })

    expect(mapAiErrorToTranslationSpec(new AiStreamClientError('x', 429, AI_ERROR_CODE.BURST_EXCEEDED), 250)).toEqual({
      key: 'errors.burstExceeded',
      values: { seconds: 60 },
    })

    expect(
      mapAiErrorToTranslationSpec(new AiStreamClientError('x', 429, AI_ERROR_CODE.USER_DAILY_LIMIT_REACHED), 250),
    ).toEqual({
      key: 'errors.userDailyLimit',
      values: { limit: AI_CHAT_LIMITS.userDailyLimit },
    })
  })

  it('resolves sleepAbortable immediately when the AbortSignal fires', async () => {
    const controller = new AbortController()
    const startedAt = Date.now()
    const pending = sleepAbortable(5_000, controller.signal)
    controller.abort()
    await pending
    expect(Date.now() - startedAt).toBeLessThan(500)
  })
})
