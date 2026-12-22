import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { BadRequestException, Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { CLIENT_ANALYTICS_EVENTS } from '@repo/shared-schemas'
import { z } from 'zod'
import { escapeTelegramHtml, TelegramNotifierService } from '../../common/observability/telegram-notifier.service.js'
import { BoundedTtlStore } from '../../common/utils/bounded-ttl-store.util.js'
import { sanitizeLogValue } from '../../common/utils/log-sanitizer.util.js'
import { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'

const WebhookRecordSchema = z.record(z.string(), z.unknown())
const WEBHOOK_REPLAY_WINDOW_MS = 5 * 60 * 1000 // +/- 5 minutes
const WEBHOOK_DELIVERY_DEDUP_TTL_SECONDS = 10 * 60 // 10 minutes
const MAX_LOCAL_DELIVERY_DEDUP_ENTRIES = 2_000

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

function isAllowedHostUrl(rawUrl: string | undefined, allowedSuffixes: readonly string[]): string | undefined {
  if (!rawUrl) {
    return undefined
  }
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:') {
      return undefined
    }
    const hostname = parsed.hostname.toLowerCase()
    const matches = allowedSuffixes.some((suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`))
    return matches ? parsed.toString() : undefined
  } catch {
    return undefined
  }
}

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name)
  private readonly localDeliveryDedup = new BoundedTtlStore(MAX_LOCAL_DELIVERY_DEDUP_ENTRIES)

  constructor(
    @Inject(TelegramNotifierService)
    private readonly telegram: TelegramNotifierService,
    @Optional()
    @Inject(RedisService)
    private readonly redis?: RedisService,
  ) {}

  /**
   * Enforces a +/- 5 minute replay tolerance when a webhook timestamp header is provided.
   * Accepts Unix timestamps (seconds or milliseconds) or ISO-8601 strings; invalid headers fail closed.
   */
  verifyReplayWindow(timestampHeader: string | undefined, nowMs = Date.now()): boolean {
    if (timestampHeader === undefined) {
      return true
    }

    const trimmed = timestampHeader.trim()
    if (!trimmed) {
      return false
    }

    let parsedMs = Number.NaN
    if (/^\d+(?:\.\d+)?$/.test(trimmed)) {
      const numeric = Number(trimmed)
      parsedMs = numeric < 1e12 ? numeric * 1_000 : numeric
    } else {
      parsedMs = Date.parse(trimmed)
    }

    if (!Number.isFinite(parsedMs)) {
      return false
    }

    return Math.abs(nowMs - parsedMs) <= WEBHOOK_REPLAY_WINDOW_MS
  }

  private computeBodyFallbackDeliveryId(payload: Record<string, unknown>, rawBody?: Buffer): string {
    const digestInput = rawBody && rawBody.length > 0 ? rawBody : JSON.stringify(payload)
    return `body:${createHash('sha256').update(digestInput).digest('hex').slice(0, 32)}`
  }

  private async claimWebhookDelivery(provider: 'sentry' | 'posthog', deliveryId: string | undefined): Promise<boolean> {
    const cleanId = deliveryId?.trim().slice(0, 128)
    if (!cleanId) {
      return true
    }

    if (this.redis?.isReady()) {
      const redisClaimed = await this.redis.setIfNotExists(
        REDIS_KEYS.webhookDeliveryDedup(provider, cleanId),
        '1',
        WEBHOOK_DELIVERY_DEDUP_TTL_SECONDS,
      )
      if (redisClaimed !== null) {
        return redisClaimed
      }
    }

    return this.localDeliveryDedup.claim(`${provider}:${cleanId}`, WEBHOOK_DELIVERY_DEDUP_TTL_SECONDS * 1_000)
  }

  /**
   * Verifies incoming Sentry webhook HMAC-SHA256 signature against the exact raw request body.
   * Fails closed when secret, raw body, or signature header is missing or malformed.
   */
  verifySentrySignature(
    rawBody: Buffer | undefined,
    signatureHeader: string | undefined,
    secret: string | undefined,
  ): boolean {
    if (!rawBody || rawBody.length === 0 || !signatureHeader || !secret) {
      return false
    }

    const normalizedSig = signatureHeader.trim().toLowerCase()
    if (!/^[0-9a-f]{64}$/.test(normalizedSig)) {
      return false
    }

    const expectedHex = createHmac('sha256', secret).update(rawBody).digest('hex')
    return timingSafeEqual(Buffer.from(normalizedSig, 'hex'), Buffer.from(expectedHex, 'hex'))
  }

  /**
   * Verifies incoming PostHog webhook shared secret (`X-PostHog-Webhook-Secret`) in constant time.
   * Fails closed when either header or configured secret is empty.
   */
  verifyPosthogSecret(headerValue: string | undefined, expectedSecret: string | undefined): boolean {
    const candidate = headerValue?.trim()
    const expected = expectedSecret?.trim()
    if (!candidate || !expected) {
      return false
    }

    const candidateHash = createHash('sha256').update(candidate).digest()
    const expectedHash = createHash('sha256').update(expected).digest()
    return timingSafeEqual(candidateHash, expectedHash)
  }

  async handleSentryWebhook(
    payload: unknown,
    resourceHeader?: string,
    deliveryId?: string,
    rawBody?: Buffer,
  ): Promise<void> {
    const parsed = WebhookRecordSchema.safeParse(payload)
    if (!parsed.success) {
      throw new BadRequestException('Invalid Sentry webhook payload')
    }

    const resolvedDeliveryId = deliveryId?.trim() || this.computeBodyFallbackDeliveryId(parsed.data, rawBody)
    const claimed = await this.claimWebhookDelivery('sentry', resolvedDeliveryId)
    if (!claimed) {
      this.logger.debug(`Duplicate Sentry webhook delivery ignored: ${sanitizeLogValue(resolvedDeliveryId, 64)}`)
      return
    }

    const root = parsed.data
    const data = asRecord(root.data)
    const issue = asRecord(data?.issue)
    const eventObj = asRecord(data?.event)

    const action = asNonEmptyString(root.action) ?? 'triggered'
    const resource = asNonEmptyString(resourceHeader) ?? 'issue'
    const title =
      asNonEmptyString(issue?.title) ??
      asNonEmptyString(eventObj?.title) ??
      asNonEmptyString(data?.description_text) ??
      'Sentry Alert'
    const culprit = asNonEmptyString(issue?.culprit) ?? asNonEmptyString(eventObj?.culprit)
    const projectObj = asRecord(issue?.project)
    const projectName =
      asNonEmptyString(projectObj?.slug) ??
      asNonEmptyString(projectObj?.name) ??
      asNonEmptyString(root.project_slug) ??
      'workfolio'
    const level = asNonEmptyString(issue?.level) ?? asNonEmptyString(eventObj?.level) ?? 'error'
    const issueId =
      asNonEmptyString(issue?.shortId) ??
      asNonEmptyString(issue?.id) ??
      asNonEmptyString(eventObj?.event_id) ??
      title.slice(0, 48)

    const rawUrl =
      asNonEmptyString(issue?.permalink) ?? asNonEmptyString(eventObj?.web_url) ?? asNonEmptyString(data?.web_url)
    const safeUrl = isAllowedHostUrl(rawUrl, ['sentry.io'])

    this.logger.log(
      `[Webhook:Sentry] resource=${sanitizeLogValue(resource, 32)} action=${sanitizeLogValue(action, 32)} project=${sanitizeLogValue(projectName, 48)}`,
    )

    const lines = [
      `🔥 <b>Sentry ${escapeTelegramHtml(level.slice(0, 24).toUpperCase())}</b> (<code>${escapeTelegramHtml(projectName.slice(0, 64))}</code>)`,
      `<b>${escapeTelegramHtml(title.slice(0, 240))}</b>`,
      `Resource: <code>${escapeTelegramHtml(resource.slice(0, 32))}</code> • Action: <code>${escapeTelegramHtml(action.slice(0, 32))}</code>`,
    ]
    if (culprit) {
      lines.push(`Location: <code>${escapeTelegramHtml(culprit.slice(0, 200))}</code>`)
    }

    void this.telegram
      .sendNotification({
        topic: 'errors',
        dedupKey: `sentry:${projectName}:${issueId}:${action}`,
        cooldownMs: 60_000,
        html: lines.join('\n'),
        ...(safeUrl ? { actionButton: { text: 'Open in Sentry', url: safeUrl } } : {}),
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        this.logger.warn(`Async Sentry Telegram dispatch failed: ${sanitizeLogValue(message, 160)}`)
      })
  }

  async handlePosthogWebhook(payload: unknown, deliveryId?: string, rawBody?: Buffer): Promise<void> {
    const parsed = WebhookRecordSchema.safeParse(payload)
    if (!parsed.success) {
      throw new BadRequestException('Invalid PostHog webhook payload')
    }

    const root = parsed.data
    const eventObj = asRecord(root.event)
    const resolvedDeliveryId =
      deliveryId?.trim() ||
      asNonEmptyString(root.uuid) ||
      asNonEmptyString(eventObj?.uuid) ||
      this.computeBodyFallbackDeliveryId(root, rawBody)
    const claimed = await this.claimWebhookDelivery('posthog', resolvedDeliveryId)
    if (!claimed) {
      this.logger.debug(`Duplicate PostHog webhook delivery ignored: ${sanitizeLogValue(resolvedDeliveryId, 64)}`)
      return
    }

    const personObj = asRecord(root.person)
    const personProps = asRecord(personObj?.properties)

    const eventName =
      asNonEmptyString(eventObj?.event) ??
      asNonEmptyString(root.event) ??
      asNonEmptyString(root.name) ??
      'PostHog Alert'
    const actorName =
      asNonEmptyString(personProps?.name) ??
      asNonEmptyString(personObj?.name) ??
      asNonEmptyString(eventObj?.distinct_id) ??
      asNonEmptyString(root.distinct_id)
    const summaryText = asNonEmptyString(root.text) ?? asNonEmptyString(root.message)
    const rawUrl = asNonEmptyString(eventObj?.url) ?? asNonEmptyString(personObj?.url) ?? asNonEmptyString(root.url)
    const safeUrl = isAllowedHostUrl(rawUrl, ['posthog.com'])

    this.logger.log(`[Webhook:PostHog] event=${sanitizeLogValue(eventName, 64)}`)

    const isVisitorSignal = eventName === CLIENT_ANALYTICS_EVENTS.cvPdfDownloaded
    const lines = [
      isVisitorSignal ? '📄 <b>PostHog Visitor Signal</b>' : '📊 <b>PostHog Alert</b>',
      `Event: <code>${escapeTelegramHtml(eventName.slice(0, 80))}</code>`,
    ]
    if (actorName) {
      lines.push(`Person: <b>${escapeTelegramHtml(actorName.slice(0, 120))}</b>`)
    }
    if (summaryText) {
      lines.push(escapeTelegramHtml(summaryText.slice(0, 300)))
    }

    void this.telegram
      .sendNotification({
        topic: isVisitorSignal ? 'visitors' : 'alerts',
        silent: isVisitorSignal,
        dedupKey: `posthog:${eventName}:${actorName ?? 'anon'}`,
        cooldownMs: 30_000,
        html: lines.join('\n'),
        ...(safeUrl ? { actionButton: { text: 'Open in PostHog', url: safeUrl } } : {}),
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        this.logger.warn(`Async PostHog Telegram dispatch failed: ${sanitizeLogValue(message, 160)}`)
      })
  }
}
