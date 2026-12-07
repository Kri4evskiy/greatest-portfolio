import { Logger } from '@nestjs/common'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BREVO_API_ENDPOINT, RESEND_API_ENDPOINT } from '../mail.constants.js'
import { MailService, parseMailFrom, resolveMailTransport } from '../mail.service.js'
import {
  buildPasswordResetEmail,
  buildVerificationEmail,
  escapeHtml,
  sanitizeEmailActionUrl,
} from '../mail-templates.js'

function mockJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('MailService & HTTPS transactional email templates', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('parses MAIL_FROM formats safely and rejects CR/LF header injection', () => {
    expect(parseMailFrom('Workfolio <noreply@example.com>')).toEqual({
      name: 'Workfolio',
      email: 'noreply@example.com',
    })
    expect(parseMailFrom('"Workfolio Team" <team@example.com>')).toEqual({
      name: 'Workfolio Team',
      email: 'team@example.com',
    })
    expect(parseMailFrom('plain@example.com')).toEqual({
      email: 'plain@example.com',
    })
    expect(parseMailFrom('Workfolio <noreply@example.com>\r\nBcc: attacker@evil.test')).toBeNull()
    expect(parseMailFrom('not-an-email')).toBeNull()
    expect(parseMailFrom('')).toBeNull()
  })

  it('resolves transport priority (resend > brevo > console/noop) and blocks console mode in production', () => {
    expect(
      resolveMailTransport({
        provider: 'auto',
        from: 'Workfolio <noreply@example.com>',
        resendApiKey: 're_live_123456',
        brevoApiKey: 'xkeysib-123456',
        isProduction: true,
      }),
    ).toBe('resend')

    expect(
      resolveMailTransport({
        provider: 'auto',
        from: 'Workfolio <noreply@example.com>',
        brevoApiKey: 'xkeysib-123456',
        isProduction: true,
      }),
    ).toBe('brevo')

    expect(
      resolveMailTransport({
        provider: 'brevo',
        from: 'Workfolio <noreply@example.com>',
        resendApiKey: 're_live_123456',
        brevoApiKey: 'xkeysib-123456',
        isProduction: true,
      }),
    ).toBe('brevo')

    // Missing MAIL_FROM disables HTTPS transport safely
    expect(
      resolveMailTransport({
        provider: 'auto',
        brevoApiKey: 'xkeysib-123456',
        isProduction: true,
      }),
    ).toBe('noop')

    // Even explicit provider=console must never log OTP/tokens in production
    expect(
      resolveMailTransport({
        provider: 'console',
        isProduction: true,
      }),
    ).toBe('noop')

    expect(
      resolveMailTransport({
        provider: 'auto',
        isProduction: false,
      }),
    ).toBe('console')

    // Dev/Demo safety guard: keep console transport even with Brevo/Resend keys unless explicitly opted in
    expect(
      resolveMailTransport({
        provider: 'auto',
        from: 'Workfolio <noreply@example.com>',
        brevoApiKey: 'xkeysib-123456',
        resendApiKey: 're_live_123456',
        isProduction: false,
      }),
    ).toBe('console')

    expect(
      resolveMailTransport({
        provider: 'brevo',
        from: 'Workfolio <noreply@example.com>',
        brevoApiKey: 'xkeysib-123456',
        isProduction: false,
        enableExternalInDev: true,
      }),
    ).toBe('brevo')
  })

  it('delivers verification email over HTTPS via Brevo API with parsed sender and HTML/text payloads', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(mockJsonResponse({ messageId: '<brevo-msg-1>' }, 201))

    const mail = MailService.createForTest(
      {
        provider: 'auto',
        from: 'Workfolio <noreply@example.com>',
        brevoApiKey: 'xkeysib-secret-brevo-key',
        isProduction: true,
      },
      fetchMock,
    )

    expect(mail.getActiveTransport()).toBe('brevo')
    expect(mail.isDeliveryConfigured()).toBe(true)

    const result = await mail.sendVerificationEmail({
      to: 'reader@example.com',
      locale: 'ru',
      displayName: 'Алексей',
      otpCode: '482910',
      verifyUrl: 'https://workfolio.example/ru/auth/verify-email?token=abc123',
    })

    expect(result).toEqual({
      delivered: true,
      provider: 'brevo',
      messageId: '<brevo-msg-1>',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe(BREVO_API_ENDPOINT)
    expect(init?.method).toBe('POST')
    expect(init?.headers).toEqual({
      'api-key': 'xkeysib-secret-brevo-key',
      'Content-Type': 'application/json',
      Accept: 'application/json',
    })

    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    expect(body.sender).toEqual({ name: 'Workfolio', email: 'noreply@example.com' })
    expect(body.to).toEqual([{ email: 'reader@example.com' }])
    expect(body.subject).toBe('Подтвердите ваш аккаунт Workfolio')
    expect(String(body.htmlContent)).toContain('482910')
    expect(String(body.textContent)).toContain('https://workfolio.example/ru/auth/verify-email?token=abc123')
  })

  it('delivers password reset email over HTTPS via Resend API with Bearer header', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(mockJsonResponse({ id: 're_msg_999' }, 200))

    const mail = MailService.createForTest(
      {
        provider: 'auto',
        from: 'Workfolio <noreply@workfolio.dev>',
        resendApiKey: 're_secret_resend_key',
        isProduction: true,
      },
      fetchMock,
    )

    expect(mail.getActiveTransport()).toBe('resend')

    const result = await mail.sendPasswordResetEmail({
      to: 'engineer@example.com',
      locale: 'uk',
      displayName: null,
      resetUrl: 'https://workfolio.example/ua/auth/reset-password?token=reset987',
    })

    expect(result).toEqual({
      delivered: true,
      provider: 'resend',
      messageId: 're_msg_999',
    })

    const [url, init] = fetchMock.mock.calls[0] ?? []
    expect(url).toBe(RESEND_API_ENDPOINT)
    expect(init?.headers).toEqual({
      Authorization: 'Bearer re_secret_resend_key',
      'Content-Type': 'application/json',
      Accept: 'application/json',
    })

    const body = JSON.parse(String(init?.body)) as Record<string, unknown>
    expect(body.from).toBe('Workfolio <noreply@workfolio.dev>')
    expect(body.to).toEqual(['engineer@example.com'])
    expect(body.subject).toBe('Скидання пароля в Workfolio')
    expect(String(body.html)).toContain('https://workfolio.example/ua/auth/reset-password?token=reset987')
    expect(String(body.text)).toContain('Вітаємо!')
  })

  it('prints OTP and action URL in local dev console mode when keys are absent', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
    const mail = MailService.createForTest({
      provider: 'auto',
      isProduction: false,
    })

    expect(mail.getActiveTransport()).toBe('console')
    expect(mail.isDeliveryConfigured()).toBe(false)

    const result = await mail.sendVerificationEmail({
      to: 'dev@localhost.test',
      locale: 'en',
      otpCode: '123456',
      verifyUrl: 'http://localhost:3000/auth/verify-email?token=dev-token',
    })

    expect(result).toEqual({
      delivered: true,
      provider: 'console',
      messageId: 'console-dev-preview',
    })
    expect(logSpy).toHaveBeenCalledTimes(1)
    const logged = String(logSpy.mock.calls[0]?.[0] ?? '')
    expect(logged).toContain('otp=123456')
    expect(logged).toContain('http://localhost:3000/auth/verify-email?token=dev-token')
  })

  it('acts as a silent production no-op without ever leaking OTP, reset token, or recipient email to stdout', async () => {
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined)
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)

    const mail = MailService.createForTest({
      provider: 'auto',
      isProduction: true,
    })

    expect(mail.getActiveTransport()).toBe('noop')
    expect(mail.isDeliveryConfigured()).toBe(false)

    const r1 = await mail.sendVerificationEmail({
      to: 'secret-user@private.org',
      locale: 'en',
      otpCode: '998877',
      verifyUrl: 'https://workfolio.example/auth/verify-email?token=top-secret-verify-token',
    })
    const r2 = await mail.sendPasswordResetEmail({
      to: 'secret-user@private.org',
      locale: 'en',
      resetUrl: 'https://workfolio.example/auth/reset-password?token=top-secret-reset-token',
    })

    expect(r1.delivered).toBe(false)
    expect(r1.provider).toBe('noop')
    expect(r2.delivered).toBe(false)
    expect(logSpy).not.toHaveBeenCalled()
    // Warns only once per process lifecycle and leaks zero secrets or PII
    expect(warnSpy).toHaveBeenCalledTimes(1)
    const warnText = String(warnSpy.mock.calls[0]?.[0] ?? '')
    expect(warnText).not.toContain('998877')
    expect(warnText).not.toContain('top-secret-verify-token')
    expect(warnText).not.toContain('top-secret-reset-token')
    expect(warnText).not.toContain('secret-user@private.org')
  })

  it('degrades gracefully on upstream HTTP errors and network failures while scrubbing API keys', async () => {
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const apiKey = 'xkeysib-ultra-secret-token-999'

    const errorFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(`Unauthorized for key ${apiKey} and Bearer re_another_secret`, { status: 401 }))
    const mail = MailService.createForTest(
      {
        provider: 'brevo',
        from: 'noreply@example.com',
        brevoApiKey: apiKey,
        isProduction: true,
      },
      errorFetch,
    )

    const httpErrorResult = await mail.sendPasswordResetEmail({
      to: 'user@example.com',
      locale: 'en',
      resetUrl: 'https://workfolio.example/auth/reset-password?token=xyz',
    })
    expect(httpErrorResult.delivered).toBe(false)
    expect(httpErrorResult.provider).toBe('brevo')
    expect(httpErrorResult.error).toContain('HTTP 401')
    expect(httpErrorResult.error).not.toContain(apiKey)
    expect(httpErrorResult.error).not.toContain('re_another_secret')

    const timeoutFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error(`Timeout while calling ${apiKey}`))
    const timeoutMail = MailService.createForTest(
      {
        provider: 'brevo',
        from: 'noreply@example.com',
        brevoApiKey: apiKey,
        isProduction: true,
      },
      timeoutFetch,
    )
    const timeoutResult = await timeoutMail.sendPasswordResetEmail({
      to: 'user@example.com',
      locale: 'en',
      resetUrl: 'https://workfolio.example/auth/reset-password?token=xyz',
    })
    expect(timeoutResult.delivered).toBe(false)
    expect(timeoutResult.error).not.toContain(apiKey)
    expect(warnSpy).toHaveBeenCalledTimes(2)
  })

  it('escapes HTML injection in displayName and rejects non-HTTP(S) action URLs', () => {
    expect(escapeHtml(`<script>alert("xss")</script>`)).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;')
    expect(() => sanitizeEmailActionUrl('javascript:alert(1)')).toThrow(/valid http\(s\) URL/i)

    const enTpl = buildVerificationEmail({
      locale: 'en',
      displayName: '<img src=x onerror=alert(1)>',
      otpCode: '654321',
      verifyUrl: 'https://workfolio.example/auth/verify-email?token=safe',
    })
    expect(enTpl.html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(enTpl.html).not.toContain('<img src=x')
    expect(enTpl.text).toContain('654321')

    const ruReset = buildPasswordResetEmail({
      locale: 'ru',
      displayName: 'Иван',
      resetUrl: 'https://workfolio.example/ru/auth/reset-password?token=ok',
      expiresMinutes: 20,
    })
    expect(ruReset.subject).toBe('Сброс пароля в Workfolio')
    expect(ruReset.html).toContain('20 минут')
    expect(ruReset.text).toContain('Привет, Иван!')
  })
})
