import { DEFAULT_DEV_JWT_SECRET } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import { loadAppConfig } from '../app.config.js'

const STRONG_PROD_SECRET = 'prod-super-strong-jwt-secret-key-2026-min-32-chars'

describe('loadAppConfig (Zod env validation & production security guard)', () => {
  it('resolves safe development defaults and computes integration flags strictly', () => {
    const cfg = loadAppConfig({ NODE_ENV: 'development' })

    expect(cfg.isProduction).toBe(false)
    expect(cfg.isDemoMode).toBe(false)
    expect(cfg.port).toBe(4000)
    expect(cfg.jwtSecret).toBe(DEFAULT_DEV_JWT_SECRET)
    expect(cfg.publicWebOrigin).toBe('http://localhost:3000')
    expect(cfg.allowedOrigins).toContain('http://localhost:3000')
    expect(cfg.integrations).toEqual({
      redisCache: false,
      s3ObjectStorage: false,
      telegramBotAuth: false,
      sentryObservability: false,
      posthogAnalytics: false,
      aiAssistant: false,
    })
    expect(cfg.sentryEnabled).toBe(false)
    expect(cfg.posthogEnabled).toBe(false)
    expect(cfg.posthogHost).toBe('https://eu.i.posthog.com')
    expect(cfg.ai.groqModel).toBe('qwen/qwen3.8-27b')
    expect(cfg.ai.openRouterModel).toBe('openrouter/free')
    expect(cfg.ai.cloudflareAiModel).toBe('@cf/meta/llama-3.1-8b-instruct-fp8-fast')
    expect(cfg.ai.nvidiaNimModel).toBe('meta/llama-3.3-70b-instruct')
    expect(cfg.ai.globalDailyLimit).toBe(180)

    const withPartialS3 = loadAppConfig({
      NODE_ENV: 'development',
      REDIS_URL: 'redis://localhost:6379',
      S3_ENDPOINT: 'http://localhost:9000',
      S3_BUCKET: 'workfolio',
      TELEGRAM_BOT_TOKEN: 'bot-token',
      SENTRY_DSN: 'https://public@sentry.example/1',
      POSTHOG_API_KEY: 'phc_test_key',
    })
    expect(withPartialS3.integrations).toEqual({
      redisCache: true,
      s3ObjectStorage: false,
      telegramBotAuth: true,
      sentryObservability: false,
      posthogAnalytics: false,
      aiAssistant: false,
    })
    // Guard free-tier quotas: in development, SDK transmission & capabilities stay off unless opt-in flag is set
    expect(withPartialS3.sentryEnabled).toBe(false)
    expect(withPartialS3.posthogEnabled).toBe(false)

    const withDevOptIn = loadAppConfig({
      NODE_ENV: 'development',
      SENTRY_DSN: 'https://public@sentry.example/1',
      SENTRY_ENABLE_IN_DEV: 'true',
      POSTHOG_API_KEY: 'phc_test_key',
      POSTHOG_HOST: 'https://eu.i.posthog.com',
      POSTHOG_ENABLE_IN_DEV: 'true',
    })
    expect(withDevOptIn.sentryEnabled).toBe(true)
    expect(withDevOptIn.posthogEnabled).toBe(true)
    expect(withDevOptIn.integrations.sentryObservability).toBe(true)
    expect(withDevOptIn.integrations.posthogAnalytics).toBe(true)

    const withAiConfig = loadAppConfig({
      NODE_ENV: 'development',
      GROQ_API_KEY: 'gsk_test_key',
      GROQ_MODEL: 'llama-3.3-70b-versatile',
      AI_GLOBAL_DAILY_LIMIT: '250',
      TURNSTILE_SECRET_KEY: '0x4AAAAAA_test',
    })
    expect(withAiConfig.integrations.aiAssistant).toBe(true)
    expect(withAiConfig.ai.groqModel).toBe('llama-3.3-70b-versatile')
    expect(withAiConfig.ai.globalDailyLimit).toBe(250)
    expect(withAiConfig.ai.turnstileSecretKey).toBe('0x4AAAAAA_test')

    const withCappedAiLimit = loadAppConfig({
      NODE_ENV: 'development',
      AI_GLOBAL_DAILY_LIMIT: '99999',
    })
    expect(withCappedAiLimit.ai.globalDailyLimit).toBe(5_000)
  })

  it('rejects default or short JWT_SECRET in production', () => {
    expect(() =>
      loadAppConfig({
        NODE_ENV: 'production',
        WORKFOLIO_DEMO_MODE: 'false',
      }),
    ).toThrow(/JWT_SECRET/i)

    expect(() =>
      loadAppConfig({
        NODE_ENV: 'production',
        JWT_SECRET: DEFAULT_DEV_JWT_SECRET,
      }),
    ).toThrow(/JWT_SECRET/i)

    expect(() =>
      loadAppConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'too-short-secret',
      }),
    ).toThrow(/JWT_SECRET/i)
  })

  it('accepts strong production secrets, strips trailing slash from publicWebOrigin, and locks allowedOrigins', () => {
    const cfg = loadAppConfig({
      NODE_ENV: 'production',
      WORKFOLIO_DEMO_MODE: 'false',
      TRUST_PROXY_HOPS: '2',
      WEB_ORIGIN: 'https://workfolio.example/, https://preview.workfolio.example',
      JWT_SECRET: STRONG_PROD_SECRET,
    })

    expect(cfg.isProduction).toBe(true)
    expect(cfg.isDemoMode).toBe(false)
    expect(cfg.trustProxyHops).toBe(2)
    expect(cfg.publicWebOrigin).toBe('https://workfolio.example')
    expect(cfg.allowedOrigins).toEqual(['https://workfolio.example/', 'https://preview.workfolio.example'])
    expect(cfg.allowedOrigins).not.toContain('http://localhost:3000')
  })

  it('permits reviewer demo mode in production while still rejecting short non-empty JWT secrets', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    const demoCfg = loadAppConfig({
      NODE_ENV: 'production',
      WORKFOLIO_DEMO_MODE: 'true',
    })
    expect(demoCfg.isProduction).toBe(true)
    expect(demoCfg.isDemoMode).toBe(true)
    expect(warnSpy).toHaveBeenCalledTimes(1)

    expect(() =>
      loadAppConfig({
        NODE_ENV: 'production',
        WORKFOLIO_DEMO_MODE: 'true',
        JWT_SECRET: 'short',
      }),
    ).toThrow(/WORKFOLIO_DEMO_MODE/i)
  })

  it('enforces valid redis:// or rediss:// URLs and requires TLS (rediss://) for external hosts in production', () => {
    expect(() =>
      loadAppConfig({
        NODE_ENV: 'development',
        REDIS_URL: 'https://not-a-redis-url.example',
      }),
    ).toThrow(/redis:\/\/ or rediss:\/\//i)

    expect(() =>
      loadAppConfig({
        NODE_ENV: 'production',
        WORKFOLIO_DEMO_MODE: 'false',
        JWT_SECRET: STRONG_PROD_SECRET,
        REDIS_URL: 'redis://default:secret@eu1-demo.upstash.io:6379',
      }),
    ).toThrow(/TLS \(rediss:\/\/\)/i)

    const prodUpstash = loadAppConfig({
      NODE_ENV: 'production',
      WORKFOLIO_DEMO_MODE: 'false',
      JWT_SECRET: STRONG_PROD_SECRET,
      REDIS_URL: 'rediss://default:secret@eu1-demo.upstash.io:6379',
    })
    expect(prodUpstash.redisUrl).toBe('rediss://default:secret@eu1-demo.upstash.io:6379')
    expect(prodUpstash.integrations.redisCache).toBe(true)

    const prodInternalDocker = loadAppConfig({
      NODE_ENV: 'production',
      WORKFOLIO_DEMO_MODE: 'false',
      JWT_SECRET: STRONG_PROD_SECRET,
      REDIS_URL: 'redis://:strong-pass@redis:6379',
    })
    expect(prodInternalDocker.redisUrl).toBe('redis://:strong-pass@redis:6379')
  })

  it('parses transactional mail configuration with safe auto defaults', () => {
    const devDefault = loadAppConfig({ NODE_ENV: 'development' })
    expect(devDefault.mail).toEqual({
      provider: 'auto',
      from: undefined,
      brevoApiKey: undefined,
      isProduction: false,
      enableExternalInDev: false,
    })

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const demoModeWithKeys = loadAppConfig({
      NODE_ENV: 'production',
      WORKFOLIO_DEMO_MODE: 'true',
      MAIL_FROM: 'Workfolio <noreply@example.com>',
      BREVO_API_KEY: 'xkeysib-test-key',
    })
    expect(demoModeWithKeys.mail).toEqual({
      provider: 'auto',
      from: 'Workfolio <noreply@example.com>',
      brevoApiKey: 'xkeysib-test-key',
      isProduction: false,
      enableExternalInDev: false,
    })
    warnSpy.mockRestore()

    const brevoProd = loadAppConfig({
      NODE_ENV: 'production',
      JWT_SECRET: STRONG_PROD_SECRET,
      MAIL_PROVIDER: 'brevo',
      MAIL_FROM: 'Workfolio <noreply@example.com>',
      BREVO_API_KEY: 'xkeysib-test-key',
    })
    expect(brevoProd.mail).toEqual({
      provider: 'brevo',
      from: 'Workfolio <noreply@example.com>',
      brevoApiKey: 'xkeysib-test-key',
      isProduction: true,
      enableExternalInDev: false,
    })

    const devOptIn = loadAppConfig({
      NODE_ENV: 'development',
      MAIL_ENABLE_IN_DEV: 'true',
    })
    expect(devOptIn.mail.enableExternalInDev).toBe(true)
  })
})
