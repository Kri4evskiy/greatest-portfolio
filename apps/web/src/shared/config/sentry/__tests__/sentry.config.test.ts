import { afterEach, describe, expect, it, vi } from 'vitest'
import { isWebSentryEnabled, SENTRY_DENY_URLS, SENTRY_IGNORE_ERRORS, SENTRY_TUNNEL_ROUTE } from '../sentry.config'

describe('sentry.config (prod-only quota guard & opt-in dev smoke flag)', () => {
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

  it('enables transmission automatically in production when DSN is configured', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@o1.ingest.de.sentry.io/1')
    expect(isWebSentryEnabled()).toBe(true)
    expect(SENTRY_TUNNEL_ROUTE).toBe('/monitoring')
    expect(SENTRY_DENY_URLS.length).toBeGreaterThanOrEqual(3)
    expect(SENTRY_IGNORE_ERRORS.length).toBeGreaterThanOrEqual(4)
  })
})
