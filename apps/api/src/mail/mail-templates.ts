import type { SupportedLocale } from '@repo/shared-schemas'
import { DEFAULT_AUTH_TOKEN_TTL_MINUTES, type RenderedEmailTemplate } from './mail.constants.js'

interface VerificationTemplateParams {
  locale: SupportedLocale
  displayName?: string | null | undefined
  otpCode: string
  verifyUrl: string
  expiresMinutes?: number | undefined
}

interface PasswordResetTemplateParams {
  locale: SupportedLocale
  displayName?: string | null | undefined
  resetUrl: string
  expiresMinutes?: number | undefined
}

interface VerificationCopy {
  subject: string
  eyebrow: string
  heading: string
  greeting: (name: string | null) => string
  intro: string
  codeLabel: string
  buttonLabel: string
  orCopyLink: string
  expiryNotice: (minutes: number) => string
  ignoreNotice: string
  footer: string
}

interface PasswordResetCopy {
  subject: string
  eyebrow: string
  heading: string
  greeting: (name: string | null) => string
  intro: string
  buttonLabel: string
  orCopyLink: string
  expiryNotice: (minutes: number) => string
  ignoreNotice: string
  footer: string
}

const VERIFICATION_COPY: Record<SupportedLocale, VerificationCopy> = {
  en: {
    subject: 'Verify your Workfolio account',
    eyebrow: 'WORKFOLIO · EMAIL VERIFICATION',
    heading: 'Confirm your email address',
    greeting: (name) => (name ? `Hi ${name},` : 'Hi there,'),
    intro: 'Enter this 6-digit verification code in Workfolio or click the button below to activate your account.',
    codeLabel: 'Verification code',
    buttonLabel: 'Verify email address',
    orCopyLink: 'Or open this link directly:',
    expiryNotice: (minutes) => `This code and link expire in ${minutes} minutes.`,
    ignoreNotice: 'If you did not create a Workfolio account, you can safely ignore this message.',
    footer: 'Sent by Workfolio Engineering Knowledge Base · Automated security message',
  },
  ru: {
    subject: 'Подтвердите ваш аккаунт Workfolio',
    eyebrow: 'WORKFOLIO · ПОДТВЕРЖДЕНИЕ EMAIL',
    heading: 'Подтвердите адрес электронной почты',
    greeting: (name) => (name ? `Привет, ${name}!` : 'Здравствуйте!'),
    intro: 'Введите этот 6-значный код в Workfolio или нажмите на кнопку ниже, чтобы активировать аккаунт.',
    codeLabel: 'Код подтверждения',
    buttonLabel: 'Подтвердить email',
    orCopyLink: 'Или откройте ссылку напрямую:',
    expiryNotice: (minutes) => `Код и ссылка действуют ${minutes} минут.`,
    ignoreNotice: 'Если вы не регистрировались в Workfolio, просто проигнорируйте это письмо.',
    footer: 'Workfolio Engineering Knowledge Base · Автоматическое письмо безопасности',
  },
  uk: {
    subject: 'Підтвердіть ваш акаунт Workfolio',
    eyebrow: 'WORKFOLIO · ПІДТВЕРДЖЕННЯ EMAIL',
    heading: 'Підтвердіть адресу електронної пошти',
    greeting: (name) => (name ? `Вітаємо, ${name}!` : 'Вітаємо!'),
    intro: 'Введіть цей 6-значний код у Workfolio або натисніть кнопку нижче, щоб активувати акаунт.',
    codeLabel: 'Код підтвердження',
    buttonLabel: 'Підтвердити email',
    orCopyLink: 'Або відкрийте посилання напряму:',
    expiryNotice: (minutes) => `Код і посилання дійсні протягом ${minutes} хвилин.`,
    ignoreNotice: 'Якщо ви не створювали акаунт у Workfolio, просто проігноруйте цей лист.',
    footer: 'Workfolio Engineering Knowledge Base · Автоматичне повідомлення безпеки',
  },
}

const PASSWORD_RESET_COPY: Record<SupportedLocale, PasswordResetCopy> = {
  en: {
    subject: 'Reset your Workfolio password',
    eyebrow: 'WORKFOLIO · PASSWORD RESET',
    heading: 'Reset your password',
    greeting: (name) => (name ? `Hi ${name},` : 'Hi there,'),
    intro:
      'We received a request to reset the password for your Workfolio account. Use the button below to choose a new password.',
    buttonLabel: 'Set a new password',
    orCopyLink: 'Or open this link directly:',
    expiryNotice: (minutes) => `This reset link is single-use and expires in ${minutes} minutes.`,
    ignoreNotice:
      'If you did not request a password reset, your password has not been changed and you can ignore this email.',
    footer: 'Sent by Workfolio Engineering Knowledge Base · Automated security message',
  },
  ru: {
    subject: 'Сброс пароля в Workfolio',
    eyebrow: 'WORKFOLIO · СБРОС ПАРОЛЯ',
    heading: 'Восстановление пароля',
    greeting: (name) => (name ? `Привет, ${name}!` : 'Здравствуйте!'),
    intro:
      'Мы получили запрос на сброс пароля для вашего аккаунта Workfolio. Нажмите на кнопку ниже, чтобы задать новый пароль.',
    buttonLabel: 'Задать новый пароль',
    orCopyLink: 'Или откройте ссылку напрямую:',
    expiryNotice: (minutes) => `Ссылка одноразовая и действует ${minutes} минут.`,
    ignoreNotice: 'Если вы не запрашивали сброс пароля, просто проигнорируйте это письмо — ваш пароль остался прежним.',
    footer: 'Workfolio Engineering Knowledge Base · Автоматическое письмо безопасности',
  },
  uk: {
    subject: 'Скидання пароля в Workfolio',
    eyebrow: 'WORKFOLIO · СКИДАННЯ ПАРОЛЯ',
    heading: 'Відновлення пароля',
    greeting: (name) => (name ? `Вітаємо, ${name}!` : 'Вітаємо!'),
    intro:
      'Ми отримали запит на скидання пароля для вашого акаунта Workfolio. Натисніть кнопку нижче, щоб встановити новий пароль.',
    buttonLabel: 'Встановити новий пароль',
    orCopyLink: 'Або відкрийте посилання напряму:',
    expiryNotice: (minutes) => `Посилання одноразове та дійсне протягом ${minutes} хвилин.`,
    ignoreNotice: 'Якщо ви не запитували скидання пароля, просто проігноруйте цей лист — ваш пароль не змінено.',
    footer: 'Workfolio Engineering Knowledge Base · Автоматичне повідомлення безпеки',
  },
}

/**
 * Escapes HTML special characters to neutralize XSS / markup injection inside email clients.
 */
export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Ensures email action links strictly use http:// or https:// protocols.
 */
export function sanitizeEmailActionUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Unsupported protocol')
    }
    return parsed.toString()
  } catch {
    throw new Error('Email action URL must be a valid http(s) URL')
  }
}

function normalizeDisplayName(displayName?: string | null): string | null {
  const trimmed = displayName?.trim()
  return trimmed && trimmed.length > 0 ? trimmed.slice(0, 80) : null
}

function renderEmailShell(params: {
  locale: SupportedLocale
  eyebrow: string
  heading: string
  greeting: string
  intro: string
  otpBlock?: { label: string; code: string } | undefined
  ctaLabel: string
  actionUrl: string
  orCopyLink: string
  expiryNotice: string
  ignoreNotice: string
  footer: string
}): string {
  const escapedEyebrow = escapeHtml(params.eyebrow)
  const escapedHeading = escapeHtml(params.heading)
  const escapedGreeting = escapeHtml(params.greeting)
  const escapedIntro = escapeHtml(params.intro)
  const escapedCtaLabel = escapeHtml(params.ctaLabel)
  const escapedUrl = escapeHtml(params.actionUrl)
  const escapedOrCopyLink = escapeHtml(params.orCopyLink)
  const escapedExpiry = escapeHtml(params.expiryNotice)
  const escapedIgnore = escapeHtml(params.ignoreNotice)
  const escapedFooter = escapeHtml(params.footer)

  const otpSection = params.otpBlock
    ? `
      <div style="margin:24px 0;padding:18px 20px;background-color:#faf9f7;border:1px solid #e7e5e4;border-radius:12px;text-align:center;">
        <div style="font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#78716c;margin-bottom:8px;">
          ${escapeHtml(params.otpBlock.label)}
        </div>
        <div style="font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:30px;font-weight:700;letter-spacing:0.28em;color:#1c1917;padding-left:0.28em;">
          ${escapeHtml(params.otpBlock.code)}
        </div>
      </div>`
    : ''

  return `<!DOCTYPE html>
<html lang="${escapeHtml(params.locale)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapedHeading}</title>
</head>
<body style="margin:0;padding:0;background-color:#faf9f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c1917;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#faf9f7;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border:1px solid #e7e5e4;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:32px 28px;">
              <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#c2410c;margin-bottom:10px;">
                ${escapedEyebrow}
              </div>
              <h1 style="margin:0 0 16px 0;font-size:22px;line-height:1.3;font-weight:700;color:#1c1917;">
                ${escapedHeading}
              </h1>
              <p style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#292524;">
                ${escapedGreeting}
              </p>
              <p style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#44403c;">
                ${escapedIntro}
              </p>
              ${otpSection}
              <div style="margin:24px 0;text-align:center;">
                <a href="${escapedUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 24px;background-color:#c2410c;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;border-radius:10px;">
                  ${escapedCtaLabel}
                </a>
              </div>
              <p style="margin:0 0 8px 0;font-size:12px;line-height:1.5;color:#78716c;">
                ${escapedOrCopyLink}
              </p>
              <p style="margin:0 0 20px 0;font-size:12px;line-height:1.5;word-break:break-all;color:#57534e;">
                <a href="${escapedUrl}" target="_blank" rel="noopener noreferrer" style="color:#c2410c;text-decoration:underline;">${escapedUrl}</a>
              </p>
              <hr style="border:none;border-top:1px solid #e7e5e4;margin:20px 0;" />
              <p style="margin:0 0 8px 0;font-size:12px;line-height:1.5;color:#57534e;">
                ${escapedExpiry}
              </p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#78716c;">
                ${escapedIgnore}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px;background-color:#faf9f7;border-top:1px solid #e7e5e4;font-size:11px;line-height:1.4;color:#78716c;text-align:center;">
              ${escapedFooter}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export function buildVerificationEmail(params: VerificationTemplateParams): RenderedEmailTemplate {
  const copy = VERIFICATION_COPY[params.locale]
  const safeUrl = sanitizeEmailActionUrl(params.verifyUrl)
  const name = normalizeDisplayName(params.displayName)
  const expiresMinutes = params.expiresMinutes ?? DEFAULT_AUTH_TOKEN_TTL_MINUTES
  const greeting = copy.greeting(name)
  const expiryNotice = copy.expiryNotice(expiresMinutes)

  const html = renderEmailShell({
    locale: params.locale,
    eyebrow: copy.eyebrow,
    heading: copy.heading,
    greeting,
    intro: copy.intro,
    otpBlock: { label: copy.codeLabel, code: params.otpCode },
    ctaLabel: copy.buttonLabel,
    actionUrl: safeUrl,
    orCopyLink: copy.orCopyLink,
    expiryNotice,
    ignoreNotice: copy.ignoreNotice,
    footer: copy.footer,
  })

  const text = [
    copy.heading,
    '',
    greeting,
    copy.intro,
    '',
    `${copy.codeLabel}: ${params.otpCode}`,
    `${copy.buttonLabel}: ${safeUrl}`,
    '',
    expiryNotice,
    copy.ignoreNotice,
    '',
    copy.footer,
  ].join('\n')

  return {
    subject: copy.subject,
    html,
    text,
  }
}

export function buildPasswordResetEmail(params: PasswordResetTemplateParams): RenderedEmailTemplate {
  const copy = PASSWORD_RESET_COPY[params.locale]
  const safeUrl = sanitizeEmailActionUrl(params.resetUrl)
  const name = normalizeDisplayName(params.displayName)
  const expiresMinutes = params.expiresMinutes ?? DEFAULT_AUTH_TOKEN_TTL_MINUTES
  const greeting = copy.greeting(name)
  const expiryNotice = copy.expiryNotice(expiresMinutes)

  const html = renderEmailShell({
    locale: params.locale,
    eyebrow: copy.eyebrow,
    heading: copy.heading,
    greeting,
    intro: copy.intro,
    ctaLabel: copy.buttonLabel,
    actionUrl: safeUrl,
    orCopyLink: copy.orCopyLink,
    expiryNotice,
    ignoreNotice: copy.ignoreNotice,
    footer: copy.footer,
  })

  const text = [
    copy.heading,
    '',
    greeting,
    copy.intro,
    '',
    `${copy.buttonLabel}: ${safeUrl}`,
    '',
    expiryNotice,
    copy.ignoreNotice,
    '',
    copy.footer,
  ].join('\n')

  return {
    subject: copy.subject,
    html,
    text,
  }
}
