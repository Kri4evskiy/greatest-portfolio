import { describe, expect, it, vi } from 'vitest'
import { escapeTelegramHtml, TelegramNotifierService } from '../telegram-notifier.service.js'

describe('TelegramNotifierService (zero-dep fetch, topic routing, HTML escaping & cooldown)', () => {
  it('operates as graceful no-op when botToken or adminChatId is missing', async () => {
    const fetchMock = vi.fn<typeof fetch>()
    const notifier = TelegramNotifierService.createForTesting({
      botToken: undefined,
      adminChatId: '-10012345',
      threads: { errors: 2, visitors: 5, alerts: 7 },
      fetchImpl: fetchMock,
    })

    expect(notifier.isConfigured()).toBe(false)
    await expect(notifier.sendNotification({ topic: 'errors', html: 'Test' })).resolves.toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('routes to configured topic thread, attaches safe https inline button, and suppresses cooldown duplicates', async () => {
    let fakeNow = 1_000_000
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }))
    const notifier = TelegramNotifierService.createForTesting({
      botToken: '123:test-token',
      adminChatId: '-1006046035099',
      threads: { errors: 2, visitors: 5, alerts: 7 },
      fetchImpl: fetchMock,
      nowMs: () => fakeNow,
    })

    const sentFirst = await notifier.sendNotification({
      topic: 'errors',
      dedupKey: 'sentry:issue-1',
      cooldownMs: 60_000,
      html: `Error: ${escapeTelegramHtml('<script>alert("xss")</script>')}`,
      actionButton: { text: 'Open in Sentry', url: 'https://kri4evskiy.sentry.io/issues/1/' },
    })

    expect(sentFirst).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe('https://api.telegram.org/bot123:test-token/sendMessage')
    const parsedBody = JSON.parse(String(init?.body)) as Record<string, unknown>
    expect(parsedBody).toMatchObject({
      chat_id: '-1006046035099',
      message_thread_id: 2,
      parse_mode: 'HTML',
      text: 'Error: &lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;',
      reply_markup: {
        inline_keyboard: [[{ text: 'Open in Sentry', url: 'https://kri4evskiy.sentry.io/issues/1/' }]],
      },
    })

    // Within cooldown window -> suppressed
    const sentDuplicate = await notifier.sendNotification({
      topic: 'errors',
      dedupKey: 'sentry:issue-1',
      cooldownMs: 60_000,
      html: 'Duplicate',
    })
    expect(sentDuplicate).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // After cooldown expires -> sent again, and rejects non-https actionButton URLs
    fakeNow += 61_000
    const sentAfterCooldown = await notifier.sendNotification({
      topic: 'alerts',
      dedupKey: 'sentry:issue-1',
      cooldownMs: 60_000,
      html: 'Recovered',
      actionButton: { text: 'Evil', url: 'javascript:alert(1)' },
    })
    expect(sentAfterCooldown).toBe(true)
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as Record<string, unknown>
    expect(secondBody.message_thread_id).toBe(7)
    expect(secondBody.reply_markup).toBeUndefined()
  })
})
