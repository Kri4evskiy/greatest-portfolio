import { createHmac } from 'node:crypto'
import { BadRequestException } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'
import type {
  TelegramNotificationInput,
  TelegramNotifierService,
} from '../../../common/observability/telegram-notifier.service.js'
import type { RedisService } from '../../../redis/redis.service.js'
import { REDIS_KEYS } from '../../../redis/redis-keys.js'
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
            title: 'InternalServerErrorException: Database pool exhausted',
            culprit: 'GET /api/knowledge/metrics',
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
        silent: false,
      }),
    )
    const secondCallArg = sendNotification.mock.calls[1]?.[0]
    expect(secondCallArg?.actionButton).toBeUndefined()

    // Business visitor signal (`cv_pdf_downloaded`) routes silently to `#visitors` instead of `#alerts`
    await service.handlePosthogWebhook({
      event: {
        event: 'cv_pdf_downloaded',
        distinct_id: 'anon-123',
        url: 'https://eu.posthog.com/project/1/events/abc',
      },
    })

    expect(sendNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({
        topic: 'visitors',
        silent: true,
        actionButton: { text: 'Open in PostHog', url: 'https://eu.posthog.com/project/1/events/abc' },
      }),
    )
  })

  it('enforces replay window, Zod record validation, Redis delivery deduplication, and non-blocking Telegram dispatch', async () => {
    const sendNotification = vi.fn<(input: TelegramNotificationInput) => Promise<boolean>>(async () => {
      throw new Error('Telegram network error')
    })
    const setIfNotExists = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const redis = {
      isReady: vi.fn().mockReturnValue(true),
      setIfNotExists,
    } as unknown as RedisService

    const service = new WebhooksService({ sendNotification } as unknown as TelegramNotifierService, redis)

    // Replay tolerance (+/- 5 minutes)
    const fixedNow = 1_700_000_000_000
    expect(service.verifyReplayWindow(undefined, fixedNow)).toBe(true)
    expect(service.verifyReplayWindow(String(Math.floor(fixedNow / 1000) - 60), fixedNow)).toBe(true)
    expect(service.verifyReplayWindow(new Date(fixedNow - 120_000).toISOString(), fixedNow)).toBe(true)
    expect(service.verifyReplayWindow(String(Math.floor(fixedNow / 1000) - 400), fixedNow)).toBe(false)
    expect(service.verifyReplayWindow('not-a-timestamp', fixedNow)).toBe(false)

    // Non-object payloads fail Zod validation
    await expect(service.handleSentryWebhook(['invalid'])).rejects.toThrow(BadRequestException)
    await expect(service.handlePosthogWebhook('invalid')).rejects.toThrow(BadRequestException)

    // Delivery dedup via Redis SET NX EX 600 + non-blocking dispatch handles async rejection safely
    await expect(service.handleSentryWebhook({ action: 'created' }, 'issue', 'deliv-1')).resolves.toBeUndefined()
    expect(setIfNotExists).toHaveBeenCalledWith(REDIS_KEYS.webhookDeliveryDedup('sentry', 'deliv-1'), '1', 600)
    expect(sendNotification).toHaveBeenCalledTimes(1)

    await expect(service.handleSentryWebhook({ action: 'created' }, 'issue', 'deliv-1')).resolves.toBeUndefined()
    expect(sendNotification).toHaveBeenCalledTimes(1)

    // Replayed identical payload without deliveryId header is still deduplicated via deterministic SHA-256 body hash
    const rawReplayBody = Buffer.from(JSON.stringify({ action: 'replayed' }), 'utf8')
    setIfNotExists.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    await expect(
      service.handleSentryWebhook({ action: 'replayed' }, 'issue', undefined, rawReplayBody),
    ).resolves.toBeUndefined()
    await expect(
      service.handleSentryWebhook({ action: 'replayed' }, 'issue', undefined, rawReplayBody),
    ).resolves.toBeUndefined()
    expect(sendNotification).toHaveBeenCalledTimes(2)
  })
})
