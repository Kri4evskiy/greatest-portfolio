import type { ErrorEvent } from '@sentry/nestjs'
import { describe, expect, it } from 'vitest'
import { resolveApiSentryRelease, sampleApiSentryTrace, sanitizeSentryEvent } from '../instrument.js'

describe('sanitizeSentryEvent (Sentry Defense-in-Depth Scrubbing)', () => {
  it('strips cookies, sensitive headers, and secret body fields case-insensitively', () => {
    const event: ErrorEvent = {
      type: undefined,
      request: {
        cookies: {
          kb_access_token: 'jwt-secret-value',
          kb_refresh_token: 'opaque-refresh-token',
        },
        headers: {
          Cookie: 'kb_access_token=abc; kb_refresh_token=def',
          Authorization: 'Bearer super-secret',
          'api-key': 'xkeysib-brevo-secret',
          'X-PostHog-Webhook-Secret': 'ph-secret',
          'Sentry-Hook-Signature': 'hmac-sig',
          'X-Telegram-Bot-Api-Secret-Token': 'tg-secret',
          'User-Agent': 'WorkfolioTest/1.0',
        },
        data: {
          adminPasscode: 'super-admin-passcode',
          refreshToken: 'raw-refresh-token',
          refreshTokenHash: 'sha256-hash',
          sentryFinopsToken: 'sntrys_secret_readonly_token',
          posthogPersonalApiKey: 'phx_secret_query_token',
          brevoApiKey: 'xkeysib-secret-key',
          newPassword: 'NewStrongPassword123',
          currentPassword: 'OldStrongPassword123',
          otpCode: '482910',
          code: '123456',
          resetToken: 'raw-reset-token-32b',
          verificationToken: 'raw-verify-token-32b',
          name: 'Alex',
        },
      },
    }

    const sanitized = sanitizeSentryEvent(event)

    expect(sanitized.request?.cookies).toBeUndefined()
    expect(sanitized.request?.headers).toEqual({
      Cookie: '[Filtered]',
      Authorization: '[Filtered]',
      'api-key': '[Filtered]',
      'X-PostHog-Webhook-Secret': '[Filtered]',
      'Sentry-Hook-Signature': '[Filtered]',
      'X-Telegram-Bot-Api-Secret-Token': '[Filtered]',
      'User-Agent': 'WorkfolioTest/1.0',
    })
    expect(sanitized.request?.data).toEqual({
      adminPasscode: '[Filtered]',
      refreshToken: '[Filtered]',
      refreshTokenHash: '[Filtered]',
      sentryFinopsToken: '[Filtered]',
      posthogPersonalApiKey: '[Filtered]',
      brevoApiKey: '[Filtered]',
      newPassword: '[Filtered]',
      currentPassword: '[Filtered]',
      otpCode: '[Filtered]',
      code: '[Filtered]',
      resetToken: '[Filtered]',
      verificationToken: '[Filtered]',
      name: 'Alex',
    })
  })

  it('redacts embedded REDIS_URL/DATABASE_URL credentials and Bearer/Basic tokens in messages, exceptions, and breadcrumbs', () => {
    const event: ErrorEvent = {
      type: undefined,
      message: 'Failed connecting to rediss://default:upstash-secret-token@eu1-demo.upstash.io:6379',
      exception: {
        values: [
          {
            type: 'Error',
            value:
              'Connection terminated: postgresql://neondb_owner:pg-secret-pass@ep-cool-host.eu-central-1.aws.neon.tech/neondb',
          },
        ],
      },
      breadcrumbs: [
        {
          message: 'ioredis reconnecting rediss://default:another-secret@eu1-demo.upstash.io:6379/0',
        },
        {
          message: 'Upstream header Authorization: Bearer sntrys_super_secret_token and Basic dXNlcjpwYXNzMTIz',
        },
      ],
      request: {
        data: {
          note: 'debug rediss://default:inline-secret@eu1-demo.upstash.io:6379',
        },
      },
    }

    const sanitized = sanitizeSentryEvent(event)

    expect(sanitized.message).toBe('Failed connecting to rediss://[Filtered]@eu1-demo.upstash.io:6379')
    expect(sanitized.exception?.values?.[0]?.value).toBe(
      'Connection terminated: postgresql://[Filtered]@ep-cool-host.eu-central-1.aws.neon.tech/neondb',
    )
    expect(sanitized.breadcrumbs?.[0]?.message).toBe(
      'ioredis reconnecting rediss://[Filtered]@eu1-demo.upstash.io:6379/0',
    )
    expect(sanitized.breadcrumbs?.[1]?.message).toBe(
      'Upstream header Authorization: Bearer [Filtered] and Basic [Filtered]',
    )
    expect(sanitized.request?.data).toEqual({
      note: 'debug rediss://[Filtered]@eu1-demo.upstash.io:6379',
    })
  })

  it('scrubs OAuth callback query_string, request url params, and snake_case OAuth body secrets', () => {
    const event: ErrorEvent = {
      type: undefined,
      request: {
        url: 'https://workfolio-api.onrender.com/api/auth/oauth/github/callback?code=gh_once_code&state=csrf_nonce_123&locale=ru',
        query_string: 'code=gh_once_code&state=csrf_nonce_123&locale=ru',
        data: {
          client_secret: 'GOCSPX-secret',
          code_verifier: 'pkce-verifier-value',
          access_token: 'gho_provider_token',
          id_token: 'eyJ.google.idtoken',
          provider: 'github',
        },
      },
    }

    const sanitized = sanitizeSentryEvent(event)

    expect(sanitized.request?.url).toBe(
      'https://workfolio-api.onrender.com/api/auth/oauth/github/callback?code=[Filtered]&state=[Filtered]&locale=ru',
    )
    expect(sanitized.request?.query_string).toBe('code=[Filtered]&state=[Filtered]&locale=ru')
    expect(sanitized.request?.data).toEqual({
      client_secret: '[Filtered]',
      code_verifier: '[Filtered]',
      access_token: '[Filtered]',
      id_token: '[Filtered]',
      provider: 'github',
    })

    // Release resolution & tracesSampler (drops /api/health & SSE /api/telemetry/stream, respects parentSampled)
    expect(resolveApiSentryRelease({ RENDER_GIT_COMMIT: 'abc1234' })).toBe('abc1234')
    expect(resolveApiSentryRelease({ SENTRY_RELEASE: 'v1.0.0', RENDER_GIT_COMMIT: 'abc1234' })).toBe('v1.0.0')
    expect(resolveApiSentryRelease({})).toBeUndefined()
    expect(sampleApiSentryTrace({ name: 'GET /api/health' })).toBe(0)
    expect(sampleApiSentryTrace({ attributes: { 'http.target': '/api/telemetry/stream' } })).toBe(0)
    expect(sampleApiSentryTrace({ name: 'GET /api/knowledge/metrics', parentSampled: true })).toBe(1)
    expect(sampleApiSentryTrace({ name: 'GET /api/knowledge/metrics', parentSampled: false })).toBe(0)
  })

  it('scrubs AI provider keys, Turnstile secrets/tokens, and kb_ai_guest_id cookies', () => {
    const event: ErrorEvent = {
      type: undefined,
      request: {
        cookies: {
          kb_ai_guest_id: '550e8400-e29b-41d4-a716-446655440000.deadbeef',
        },
        data: {
          groqApiKey: 'gsk_secret',
          groq_api_key: 'gsk_secret_snake',
          openRouterApiKey: 'sk-or-secret',
          openrouter_api_key: 'sk-or-snake',
          cloudflareAiToken: 'cf_secret',
          cloudflare_ai_token: 'cf_snake',
          nvidiaNimApiKey: 'nvapi-secret',
          nvidia_nim_api_key: 'nvapi-snake',
          turnstileSecretKey: '0x4_secret',
          turnstile_secret_key: '0x4_snake',
          turnstileToken: 'cf_turnstile_response_token',
          turnstile_token: 'cf_turnstile_response_snake',
          provider: 'groq',
        },
      },
    }

    const sanitized = sanitizeSentryEvent(event)

    expect(sanitized.request?.cookies).toBeUndefined()
    expect(sanitized.request?.data).toEqual({
      groqApiKey: '[Filtered]',
      groq_api_key: '[Filtered]',
      openRouterApiKey: '[Filtered]',
      openrouter_api_key: '[Filtered]',
      cloudflareAiToken: '[Filtered]',
      cloudflare_ai_token: '[Filtered]',
      nvidiaNimApiKey: '[Filtered]',
      nvidia_nim_api_key: '[Filtered]',
      turnstileSecretKey: '[Filtered]',
      turnstile_secret_key: '[Filtered]',
      turnstileToken: '[Filtered]',
      turnstile_token: '[Filtered]',
      provider: 'groq',
    })
  })

  it('redacts bare AI provider key prefixes (sk-or-v1-, gsk_, nvapi-) without Bearer in messages, exceptions, and breadcrumbs', () => {
    const event: ErrorEvent = {
      type: undefined,
      message: 'Upstream error with sk-or-v1-abc1234567890def',
      exception: {
        values: [
          {
            type: 'Error',
            value: 'Rejected key gsk_1234567890abcdef and nvapi-xyz9876543210abc',
          },
        ],
      },
      breadcrumbs: [
        {
          message: 'Retried request carrying sk-or-v1-9999888877776666',
        },
      ],
    }

    const sanitized = sanitizeSentryEvent(event)

    expect(sanitized.message).toBe('Upstream error with [Filtered]')
    expect(sanitized.exception?.values?.[0]?.value).toBe('Rejected key [Filtered] and [Filtered]')
    expect(sanitized.breadcrumbs?.[0]?.message).toBe('Retried request carrying [Filtered]')
  })

  it('scrubs raw chat message and history payloads on POST /api/ai/chat while keeping safe metadata', () => {
    const objectEvent: ErrorEvent = {
      type: undefined,
      request: {
        url: 'https://workfolio-api.onrender.com/api/ai/chat',
        data: {
          message: 'Private user question with john@example.com',
          history: [
            { role: 'user', content: 'Earlier user message' },
            { role: 'assistant', content: 'Earlier reply' },
          ],
          turnstileToken: 'cf-token-value',
          provider: 'groq',
          locale: 'ru',
        },
      },
    }

    const sanitizedObject = sanitizeSentryEvent(objectEvent)
    expect(sanitizedObject.request?.data).toEqual({
      message: '[Filtered]',
      history: '[Filtered]',
      turnstileToken: '[Filtered]',
      provider: 'groq',
      locale: 'ru',
    })

    const rawStringEvent: ErrorEvent = {
      type: undefined,
      request: {
        url: '/api/ai/chat?debug=1',
        data: '{"message":"raw prompt text","history":[]}',
      },
    }

    const sanitizedRaw = sanitizeSentryEvent(rawStringEvent)
    expect(sanitizedRaw.request?.data).toBe('[Filtered]')
  })
})
