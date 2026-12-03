import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { Inject, Injectable, Logger } from '@nestjs/common'
import { escapeTelegramHtml, TelegramNotifierService } from '../../common/observability/telegram-notifier.service.js'
import { sanitizeLogValue } from '../../common/utils/log-sanitizer.util.js'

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

  constructor(
    @Inject(TelegramNotifierService)
    private readonly telegram: TelegramNotifierService,
  ) {}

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

  async handleSentryWebhook(payload: unknown, resourceHeader?: string): Promise<void> {
    const root = asRecord(payload)
    const data = asRecord(root?.data)
    const issue = asRecord(data?.issue)
    const eventObj = asRecord(data?.event)

    const action = asNonEmptyString(root?.action) ?? 'triggered'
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
      asNonEmptyString(root?.project_slug) ??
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

    await this.telegram.sendNotification({
      topic: 'errors',
      dedupKey: `sentry:${projectName}:${issueId}:${action}`,
      cooldownMs: 60_000,
      html: lines.join('\n'),
      ...(safeUrl ? { actionButton: { text: 'Open in Sentry', url: safeUrl } } : {}),
    })
  }

  async handlePosthogWebhook(payload: unknown): Promise<void> {
    const root = asRecord(payload)
    const eventObj = asRecord(root?.event)
    const personObj = asRecord(root?.person)
    const personProps = asRecord(personObj?.properties)

    const eventName =
      asNonEmptyString(eventObj?.event) ??
      asNonEmptyString(root?.event) ??
      asNonEmptyString(root?.name) ??
      'PostHog Alert'
    const actorName =
      asNonEmptyString(personProps?.name) ??
      asNonEmptyString(personObj?.name) ??
      asNonEmptyString(eventObj?.distinct_id) ??
      asNonEmptyString(root?.distinct_id)
    const summaryText = asNonEmptyString(root?.text) ?? asNonEmptyString(root?.message)
    const rawUrl = asNonEmptyString(eventObj?.url) ?? asNonEmptyString(personObj?.url) ?? asNonEmptyString(root?.url)
    const safeUrl = isAllowedHostUrl(rawUrl, ['posthog.com'])

    this.logger.log(`[Webhook:PostHog] event=${sanitizeLogValue(eventName, 64)}`)

    const lines = ['📊 <b>PostHog Alert</b>', `Event: <code>${escapeTelegramHtml(eventName.slice(0, 80))}</code>`]
    if (actorName) {
      lines.push(`Person: <b>${escapeTelegramHtml(actorName.slice(0, 120))}</b>`)
    }
    if (summaryText) {
      lines.push(escapeTelegramHtml(summaryText.slice(0, 300)))
    }

    await this.telegram.sendNotification({
      topic: 'alerts',
      dedupKey: `posthog:${eventName}:${actorName ?? 'anon'}`,
      cooldownMs: 30_000,
      html: lines.join('\n'),
      ...(safeUrl ? { actionButton: { text: 'Open in PostHog', url: safeUrl } } : {}),
    })
  }
}
