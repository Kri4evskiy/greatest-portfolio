// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  isWebPosthogEnabled,
  POSTHOG_EU_UI_HOST,
  POSTHOG_INGEST_PROXY_PATH,
  resolvePublicPosthogKey,
} from '../posthog.config'

describe('posthog.config (prod-only quota guard & opt-in dev smoke flag)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('stays disabled when NEXT_PUBLIC_POSTHOG_KEY is missing even in production', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', '')
    expect(resolvePublicPosthogKey()).toBeUndefined()
    expect(isWebPosthogEnabled()).toBe(false)
  })

  it('stays disabled in development by default even when key is configured', () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test_key')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_ENABLE_IN_DEV', 'false')
    expect(isWebPosthogEnabled()).toBe(false)
  })

  it('enables transmission in development ONLY when NEXT_PUBLIC_POSTHOG_ENABLE_IN_DEV=true', () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test_key')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_ENABLE_IN_DEV', 'true')
    expect(isWebPosthogEnabled()).toBe(true)
  })

  it('enables transmission automatically in production and exposes EU proxy constants', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_prod_key')
    expect(isWebPosthogEnabled()).toBe(true)
    expect(POSTHOG_INGEST_PROXY_PATH).toBe('/ingest')
    expect(POSTHOG_EU_UI_HOST).toBe('https://eu.posthog.com')
  })
})
