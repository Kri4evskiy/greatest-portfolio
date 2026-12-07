import { Inject, Injectable, Logger } from '@nestjs/common'
import { redactSensitiveErrorText, sanitizeLogValue } from '../common/utils/log-sanitizer.util.js'
import {
  BREVO_API_ENDPOINT,
  DEFAULT_MAIL_SENDER_NAME,
  MAIL_FETCH_TIMEOUT_MS,
  type MailModuleOptions,
  type MailSendResult,
  type MailTransportMode,
  type ParsedMailSender,
  type SendPasswordResetEmailInput,
  type SendRawEmailInput,
  type SendVerificationEmailInput,
} from './mail.constants.js'
import { MODULE_OPTIONS_TOKEN } from './mail.module-definition.js'
import { buildPasswordResetEmail, buildVerificationEmail } from './mail-templates.js'

const HEADER_INJECTION_REGEX = /[\r\n]/
const SIMPLE_EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/

/**
 * Parses `"Workfolio <noreply@example.com>"`, `Workfolio <noreply@example.com>`,
 * or plain `noreply@example.com` into a validated sender structure.
 * Rejects CR/LF characters to prevent header injection.
 */
export function parseMailFrom(rawFrom?: string | null): ParsedMailSender | null {
  if (!rawFrom) {
    return null
  }
  const trimmed = rawFrom.trim()
  if (!trimmed || HEADER_INJECTION_REGEX.test(trimmed)) {
    return null
  }

  const angleMatch = /^(.*?)<([^<>]+)>$/.exec(trimmed)
  if (angleMatch) {
    const rawName = angleMatch[1]
      ?.trim()
      .replace(/^["']|["']$/g, '')
      .trim()
    const email = angleMatch[2]?.trim() ?? ''
    if (!SIMPLE_EMAIL_REGEX.test(email)) {
      return null
    }
    return rawName && rawName.length > 0 ? { name: rawName, email } : { email }
  }

  if (!SIMPLE_EMAIL_REGEX.test(trimmed)) {
    return null
  }

  return { email: trimmed }
}

/**
 * Resolves the active transactional mail transport strictly over HTTPS 443
 * (Render Free blocks outbound SMTP ports 25/465/587).
 * In production, `console` is never permitted so OTP codes and reset URLs never leak to stdout.
 */
export function resolveMailTransport(options: MailModuleOptions): MailTransportMode {
  const parsedFrom = parseMailFrom(options.from)
  const hasBrevo = Boolean(options.brevoApiKey?.trim() && parsedFrom)
  const fallback: MailTransportMode = options.isProduction ? 'noop' : 'console'
  const allowExternalDelivery = options.isProduction || options.enableExternalInDev === true

  if (!allowExternalDelivery) {
    return fallback
  }

  switch (options.provider) {
    case 'brevo':
      return hasBrevo ? 'brevo' : fallback
    case 'console':
      return fallback
    default:
      return hasBrevo ? 'brevo' : fallback
  }
}

function scrubMailSecrets(text: string, options: MailModuleOptions): string {
  let scrubbed = redactSensitiveErrorText(text)
  const secrets = [options.brevoApiKey]
  for (const secret of secrets) {
    const trimmed = secret?.trim()
    if (trimmed && trimmed.length >= 6) {
      scrubbed = scrubbed.replaceAll(trimmed, '[Filtered]')
    }
  }
  return sanitizeLogValue(scrubbed, 240)
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name)
  private fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)
  private readonly activeTransport: MailTransportMode
  private readonly parsedSender: ParsedMailSender | null
  private hasWarnedProdNoop = false

  constructor(@Inject(MODULE_OPTIONS_TOKEN) private readonly options: MailModuleOptions) {
    this.parsedSender = parseMailFrom(options.from)
    this.activeTransport = resolveMailTransport(options)
  }

  /**
   * Test factory avoiding NestJS DI metadata pitfalls while allowing deterministic fetch stubbing.
   */
  static createForTest(options: MailModuleOptions, fetchImpl?: typeof fetch): MailService {
    const service = new MailService(options)
    if (fetchImpl) {
      service.fetchImpl = fetchImpl
    }
    return service
  }

  getActiveTransport(): MailTransportMode {
    return this.activeTransport
  }

  isDeliveryConfigured(): boolean {
    return this.activeTransport === 'brevo'
  }

  async sendVerificationEmail(input: SendVerificationEmailInput): Promise<MailSendResult> {
    const template = buildVerificationEmail({
      locale: input.locale,
      displayName: input.displayName,
      otpCode: input.otpCode,
      verifyUrl: input.verifyUrl,
      expiresMinutes: input.expiresMinutes,
    })

    return this.sendRawEmail({
      to: input.to,
      subject: template.subject,
      html: template.html,
      text: template.text,
      devPreviewMeta: {
        kind: 'verification',
        otpCode: input.otpCode,
        actionUrl: input.verifyUrl,
      },
    })
  }

  async sendPasswordResetEmail(input: SendPasswordResetEmailInput): Promise<MailSendResult> {
    const template = buildPasswordResetEmail({
      locale: input.locale,
      displayName: input.displayName,
      resetUrl: input.resetUrl,
      expiresMinutes: input.expiresMinutes,
    })

    return this.sendRawEmail({
      to: input.to,
      subject: template.subject,
      html: template.html,
      text: template.text,
      devPreviewMeta: {
        kind: 'password_reset',
        actionUrl: input.resetUrl,
      },
    })
  }

  async sendRawEmail(input: SendRawEmailInput): Promise<MailSendResult> {
    switch (this.activeTransport) {
      case 'brevo':
        return this.sendViaBrevo(input)
      case 'console':
        return this.sendViaConsole(input)
      case 'noop':
        return this.handleProdNoop()
    }
  }

  private async sendViaBrevo(input: SendRawEmailInput): Promise<MailSendResult> {
    const apiKey = this.options.brevoApiKey?.trim()
    if (!apiKey || !this.parsedSender) {
      return this.handleProdNoop()
    }

    try {
      const response = await this.fetchImpl(BREVO_API_ENDPOINT, {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: {
            name: this.parsedSender.name ?? DEFAULT_MAIL_SENDER_NAME,
            email: this.parsedSender.email,
          },
          to: [{ email: input.to }],
          subject: input.subject,
          htmlContent: input.html,
          textContent: input.text,
        }),
        signal: AbortSignal.timeout(MAIL_FETCH_TIMEOUT_MS),
      })

      if (!response.ok) {
        const errorBody = await this.readSafeErrorExcerpt(response)
        const errorMessage = `Brevo API returned HTTP ${response.status}${errorBody ? `: ${errorBody}` : ''}`
        this.logger.warn(errorMessage)
        return { delivered: false, provider: 'brevo', error: errorMessage }
      }

      const payload = (await response.json().catch(() => null)) as { messageId?: unknown } | null
      const messageId = typeof payload?.messageId === 'string' ? payload.messageId : undefined
      return { delivered: true, provider: 'brevo', messageId }
    } catch (error) {
      const safeError = scrubMailSecrets(error instanceof Error ? error.message : String(error), this.options)
      this.logger.warn(`Brevo API request failed: ${safeError}`)
      return { delivered: false, provider: 'brevo', error: safeError }
    }
  }

  private sendViaConsole(input: SendRawEmailInput): MailSendResult {
    // Defense-in-depth: never log OTP codes or reset URLs in production stdout
    if (this.options.isProduction) {
      return this.handleProdNoop()
    }

    const previewParts = [
      `[DEV MAIL] to=${sanitizeLogValue(input.to, 120)}`,
      `subject="${sanitizeLogValue(input.subject, 120)}"`,
    ]
    if (input.devPreviewMeta?.otpCode) {
      previewParts.push(`otp=${sanitizeLogValue(input.devPreviewMeta.otpCode, 16)}`)
    }
    if (input.devPreviewMeta?.actionUrl) {
      previewParts.push(`url=${sanitizeLogValue(input.devPreviewMeta.actionUrl, 240)}`)
    }

    this.logger.log(previewParts.join(' | '))
    return {
      delivered: true,
      provider: 'console',
      messageId: 'console-dev-preview',
    }
  }

  private handleProdNoop(): MailSendResult {
    if (!this.hasWarnedProdNoop) {
      this.hasWarnedProdNoop = true
      this.logger.warn(
        'Transactional email delivery is disabled in production (configure BREVO_API_KEY with MAIL_FROM). Suppressing email payloads to prevent secret leakage.',
      )
    }
    return {
      delivered: false,
      provider: 'noop',
      error: 'Transactional email provider is not configured',
    }
  }

  private async readSafeErrorExcerpt(response: Response): Promise<string> {
    try {
      const text = await response.text()
      return text ? scrubMailSecrets(text, this.options) : ''
    } catch {
      return ''
    }
  }
}
