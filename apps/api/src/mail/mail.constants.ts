import type { SupportedLocale } from '@repo/shared-schemas'

export const MAIL_FETCH_TIMEOUT_MS = 5_000
export const RESEND_API_ENDPOINT = 'https://api.resend.com/emails'
export const BREVO_API_ENDPOINT = 'https://api.brevo.com/v3/smtp/email'
export const DEFAULT_MAIL_SENDER_NAME = 'Workfolio'
export const DEFAULT_AUTH_TOKEN_TTL_MINUTES = 15

export type MailProviderPreference = 'auto' | 'brevo' | 'resend' | 'console'
export type MailTransportMode = 'brevo' | 'resend' | 'console' | 'noop'

export interface MailModuleOptions {
  provider: MailProviderPreference
  from?: string | undefined
  brevoApiKey?: string | undefined
  resendApiKey?: string | undefined
  isProduction: boolean
  enableExternalInDev?: boolean | undefined
}

export interface ParsedMailSender {
  name?: string | undefined
  email: string
}

export interface DevMailPreviewMeta {
  kind: 'verification' | 'password_reset'
  otpCode?: string | undefined
  actionUrl?: string | undefined
}

export interface SendRawEmailInput {
  to: string
  subject: string
  html: string
  text: string
  devPreviewMeta?: DevMailPreviewMeta | undefined
}

export interface MailSendResult {
  delivered: boolean
  provider: MailTransportMode
  messageId?: string | undefined
  error?: string | undefined
}

export interface SendVerificationEmailInput {
  to: string
  locale: SupportedLocale
  displayName?: string | null | undefined
  otpCode: string
  verifyUrl: string
  expiresMinutes?: number | undefined
}

export interface SendPasswordResetEmailInput {
  to: string
  locale: SupportedLocale
  displayName?: string | null | undefined
  resetUrl: string
  expiresMinutes?: number | undefined
}

export interface RenderedEmailTemplate {
  subject: string
  html: string
  text: string
}
