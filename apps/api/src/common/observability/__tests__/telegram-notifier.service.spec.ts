import { Logger } from '@nestjs/common'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  escapeTelegramHtml,
  redactTelegramBotToken,
  TelegramNotifierService,
  truncateTelegramHtmlSafe,
} from '../telegram-notifier.service.js'

describe('TelegramNotifierService (zero-dep fetch, topic routing, HTML escaping & cooldown)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })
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

    // After cooldown expires -> sent again, supports silent mode, and rejects non-https actionButton URLs
    fakeNow += 61_000
    const sentAfterCooldown = await notifier.sendNotification({
      topic: 'alerts',
      silent: true,
      dedupKey: 'sentry:issue-1',
      cooldownMs: 60_000,
      html: 'Recovered',
      actionButton: { text: 'Evil', url: 'javascript:alert(1)' },
    })
    expect(sentAfterCooldown).toBe(true)
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)) as Record<string, unknown>
    expect(secondBody.message_thread_id).toBe(7)
    expect(secondBody.disable_notification).toBe(true)
    expect(secondBody.reply_markup).toBeUndefined()
  })

  it('does not record cooldown on failed delivery, redacts bot tokens in logs, and closes truncated HTML tags safely', async () => {
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('request to https://api.telegram.org/bot123456:secretABC/sendMessage failed'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: false }), { status: 502 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }))

    const notifier = TelegramNotifierService.createForTesting({
      botToken: '123456:secretABC',
      adminChatId: '-1006046035099',
      threads: { errors: 2, visitors: 5, alerts: 7 },
      fetchImpl: fetchMock,
      nowMs: () => 5_000_000,
    })

    // Network failure + HTTP 502 must not suppress the retry within cooldown
    await expect(
      notifier.sendNotification({ topic: 'errors', dedupKey: 'retry-key', cooldownMs: 60_000, html: 'Attempt 1' }),
    ).resolves.toBe(false)
    await expect(
      notifier.sendNotification({ topic: 'errors', dedupKey: 'retry-key', cooldownMs: 60_000, html: 'Attempt 2' }),
    ).resolves.toBe(false)
    await expect(
      notifier.sendNotification({ topic: 'errors', dedupKey: 'retry-key', cooldownMs: 60_000, html: 'Attempt 3' }),
    ).resolves.toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(3)

    // Now cooldown IS active after success
    await expect(
      notifier.sendNotification({ topic: 'errors', dedupKey: 'retry-key', cooldownMs: 60_000, html: 'Attempt 4' }),
    ).resolves.toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(3)

    // Logged exception must never contain the raw bot token
    expect(warnSpy).toHaveBeenCalled()
    expect(String(warnSpy.mock.calls[0]?.[0])).not.toContain('123456:secretABC')
    expect(redactTelegramBotToken('https://api.telegram.org/bot999:token-xyz/sendMessage')).toBe(
      'https://api.telegram.org/bot[REDACTED]/sendMessage',
    )

    // HTML-safe truncation closes open formatting tags cleanly inside maxLength
    const truncated = truncateTelegramHtmlSafe('<b><code>HelloWorld1234567890</code></b>', 26)
    expect(truncated.length).toBeLessThanOrEqual(26)
    expect(truncated).toBe('<b><code>Hello…</code></b>')
  })
})
