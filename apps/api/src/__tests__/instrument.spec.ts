import type { ErrorEvent } from '@sentry/nestjs'
import { describe, expect, it } from 'vitest'
import { sanitizeSentryEvent } from '../instrument.js'

describe('sanitizeSentryEvent (PII & secret header/body scrubbing)', () => {
  it('strips cookies, auth/webhook headers, and secret request body fields while preserving safe fields', () => {
    const event: ErrorEvent = {
      type: undefined,
      request: {
        url: 'https://workfolio-api.onrender.com/api/auth/guest-pass',
        cookies: { kb_access_token: 'jwt-secret-value' },
        headers: {
          Cookie: 'kb_access_token=jwt-secret-value',
          Authorization: 'Bearer super-secret',
          'X-Telegram-Bot-Api-Secret-Token': 'tg-secret',
          'Sentry-Hook-Signature': 'hmac-hex',
          'X-PostHog-Webhook-Secret': 'ph-secret',
          'User-Agent': 'Workfolio-Test/1.0',
        },
        data: {
          displayName: 'Alex • Team Lead',
          visitorType: 'TEAM_LEAD',
          adminPasscode: 'super-secret-passcode',
          password: 'hidden',
          token: 'hidden-token',
        },
      },
    }

    const sanitized = sanitizeSentryEvent(event)

    expect(sanitized.request?.cookies).toBeUndefined()
    expect(sanitized.request?.headers).toEqual({
      Cookie: '[Filtered]',
      Authorization: '[Filtered]',
      'X-Telegram-Bot-Api-Secret-Token': '[Filtered]',
      'Sentry-Hook-Signature': '[Filtered]',
      'X-PostHog-Webhook-Secret': '[Filtered]',
      'User-Agent': 'Workfolio-Test/1.0',
    })
    expect(sanitized.request?.data).toEqual({
      displayName: 'Alex • Team Lead',
      visitorType: 'TEAM_LEAD',
      adminPasscode: '[Filtered]',
      password: '[Filtered]',
      token: '[Filtered]',
    })
  })
})
