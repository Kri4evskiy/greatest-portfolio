// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isWebSentryEnabled,
  resolveSentryEnvironment,
  SENTRY_DENY_URLS,
  SENTRY_IGNORE_ERRORS,
  SENTRY_TUNNEL_ROUTE,
  sampleWebSentryTrace,
  sanitizeWebSentryEvent,
} from '../sentry.config'

describe('sentry.config (prod-only quota guard, Vercel env, tracesSampler & URL scrubbing)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('stays disabled when NEXT_PUBLIC_SENTRY_DSN is missing even in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '')
    expect(isWebSentryEnabled()).toBe(false)
  })

  it('stays disabled in development by default even when DSN is configured', () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@o1.ingest.de.sentry.io/1')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_ENABLE_IN_DEV', 'false')
    expect(isWebSentryEnabled()).toBe(false)
  })

  it('enables transmission in development ONLY when NEXT_PUBLIC_SENTRY_ENABLE_IN_DEV=true', () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@o1.ingest.de.sentry.io/1')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_ENABLE_IN_DEV', 'true')
    expect(isWebSentryEnabled()).toBe(true)
  })

  it('separates Vercel preview from production, drops noisy traces, and scrubs auth URLs across runtimes', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@o1.ingest.de.sentry.io/1')
    expect(isWebSentryEnabled()).toBe(true)
    expect(SENTRY_TUNNEL_ROUTE).toBe('/monitoring')
    expect(SENTRY_DENY_URLS.length).toBeGreaterThanOrEqual(5)
    expect(SENTRY_IGNORE_ERRORS.length).toBeGreaterThanOrEqual(8)

    vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'preview')
    expect(resolveSentryEnvironment()).toBe('preview')
    vi.stubEnv('NEXT_PUBLIC_VERCEL_ENV', 'production')
    expect(resolveSentryEnvironment()).toBe('production')

    expect(sampleWebSentryTrace({ name: 'POST /monitoring' })).toBe(0)
    expect(sampleWebSentryTrace({ name: 'POST /ingest/e/' })).toBe(0)
    expect(sampleWebSentryTrace({ name: 'GET /api/health' })).toBe(0)
    expect(sampleWebSentryTrace({ name: 'GET /api/telemetry/stream' })).toBe(0)
    expect(sampleWebSentryTrace({ name: 'GET /cv' })).toBe(0.2)
    expect(sampleWebSentryTrace({ name: 'GET /cv', parentSampled: true })).toBe(1)

    const scrubbed = sanitizeWebSentryEvent({
      request: {
        url: 'https://greatest-workfolio.vercel.app/ru/auth/reset-password?token=raw-secret-123',
        query_string: 'token=raw-secret-123&locale=ru',
      },
      breadcrumbs: [
        {
          message: 'Navigated to /auth/verify-email?token=verify-secret',
          data: { url: 'https://greatest-workfolio.vercel.app/api/auth/oauth/google/callback?code=oauth123&state=xyz' },
        },
      ],
    })
    expect(scrubbed.request?.url).toBe('https://greatest-workfolio.vercel.app/ru/auth/reset-password')
    expect(scrubbed.request?.query_string).toBe('token=[Filtered]&locale=ru')
    expect(scrubbed.breadcrumbs?.[0]?.data?.url).toBe(
      'https://greatest-workfolio.vercel.app/api/auth/oauth/google/callback?code=[Filtered]&state=[Filtered]',
    )
  })
})
