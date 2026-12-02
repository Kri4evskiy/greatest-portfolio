import { createHmac } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import type {
  TelegramNotificationInput,
  TelegramNotifierService,
} from '../../../common/observability/telegram-notifier.service.js'
import { WebhooksService } from '../webhooks.service.js'

describe('WebhooksService (HMAC-SHA256 Sentry & constant-time PostHog webhook verification)', () => {
  it('verifies Sentry HMAC-SHA256 signatures strictly against rawBody and fails closed on tampering', () => {
    const telegram = { sendNotification: vi.fn(async () => true) } as unknown as TelegramNotifierService
    const service = new WebhooksService(telegram)
    const secret = 'sentry-client-secret-2026'
    const rawBody = Buffer.from(JSON.stringify({ action: 'created', data: { issue: { title: 'Boom' } } }), 'utf8')
    const validSig = createHmac('sha256', secret).update(rawBody).digest('hex')

    expect(service.verifySentrySignature(rawBody, validSig, secret)).toBe(true)
    expect(service.verifySentrySignature(rawBody, validSig.toUpperCase(), secret)).toBe(true)
    expect(service.verifySentrySignature(Buffer.from('tampered'), validSig, secret)).toBe(false)
    expect(service.verifySentrySignature(rawBody, 'deadbeef', secret)).toBe(false)
    expect(service.verifySentrySignature(rawBody, validSig, undefined)).toBe(false)
    expect(service.verifySentrySignature(undefined, validSig, secret)).toBe(false)
  })

  it('verifies PostHog shared secret in constant time and fails closed when missing', () => {
    const telegram = { sendNotification: vi.fn(async () => true) } as unknown as TelegramNotifierService
    const service = new WebhooksService(telegram)

    expect(service.verifyPosthogSecret('super-secret-hex-key', 'super-secret-hex-key')).toBe(true)
    expect(service.verifyPosthogSecret('wrong-secret', 'super-secret-hex-key')).toBe(false)
    expect(service.verifyPosthogSecret(undefined, 'super-secret-hex-key')).toBe(false)
    expect(service.verifyPosthogSecret('super-secret-hex-key', undefined)).toBe(false)
  })

  it('forwards verified Sentry and PostHog payloads to the right Telegram topics with safe allowlisted links', async () => {
    const sendNotification = vi.fn<(input: TelegramNotificationInput) => Promise<boolean>>(async () => true)
    const service = new WebhooksService({ sendNotification } as unknown as TelegramNotifierService)

    await service.handleSentryWebhook(
      {
        action: 'created',
        data: {
          issue: {
            shortId: 'WORKFOLIO-API-1',
            title: 'InternalServerErrorException: Admin smoke test',
            culprit: 'POST /api/telemetry/admin-test-error',
            level: 'error',
            permalink: 'https://kri4evskiy.sentry.io/issues/123/',
            project: { slug: 'workfolio-api' },
          },
        },
      },
      'issue',
    )

    expect(sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'errors',
        dedupKey: 'sentry:workfolio-api:WORKFOLIO-API-1:created',
        actionButton: { text: 'Open in Sentry', url: 'https://kri4evskiy.sentry.io/issues/123/' },
      }),
    )

    // Untrusted phishing URL must be dropped from inline keyboard
    await service.handlePosthogWebhook({
      event: { event: 'admin_escalation_failed', distinct_id: 'system:anonymous', url: 'https://evil.example/phish' },
      text: 'Repeated admin login failures detected',
    })

    expect(sendNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        topic: 'alerts',
      }),
    )
    const secondCallArg = sendNotification.mock.calls[1]?.[0]
    expect(secondCallArg?.actionButton).toBeUndefined()
  })
})
