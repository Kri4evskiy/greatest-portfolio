import { describe, expect, it } from 'vitest'
import {
  ANALYTICS_EVENTS,
  ArticleReactionInputSchema,
  AUTH_TOKEN_TYPES,
  CLIENT_ANALYTICS_EVENTS,
  DEFAULT_DEV_JWT_SECRET,
  DEFAULT_LOCALE,
  EXPLORATION_MILESTONES,
  EXPLORATION_STEPS,
  ForgotPasswordSchema,
  getKnowledgeCategoryLabel,
  getTechRadarItems,
  JwtSessionPayloadSchema,
  KB_ACCOUNT_REFRESH_TTL_SECONDS,
  KB_COOKIE_MAX_AGE_MS,
  KnowledgeSearchPayloadSchema,
  LOCALE_METADATA,
  LoginSchema,
  OnboardingSyncInputSchema,
  PaginatedArticleMetricsQuerySchema,
  PaginatedArticleMetricsResponseSchema,
  PaginatedSystemEventsResponseSchema,
  POSTHOG_WEBHOOK_MATCHED_EVENTS,
  RegisterSchema,
  ResetPasswordSchema,
  resolveJwtSecret,
  SERVER_ANALYTICS_EVENTS,
  SessionProfileSchema,
  SUPPORTED_LOCALES,
  SystemCapabilitiesSchema,
  SystemEventsQuerySchema,
  TECH_RADAR_COUNT,
  TechRadarItemSchema,
  TelemetryAdminDiagnosticsSchema,
  VerifyEmailSchema,
} from '../index.js'

const VALID_UUID = '550e8400-e29b-41d4-a716-446655440000'
const VALID_ISO = '2026-11-23T09:00:00.000Z'

describe('SystemCapabilitiesSchema', () => {
  const validPayload = {
    status: 'ok' as const,
    mode: 'demo' as const,
    persistence: 'in-memory-fallback' as const,
    rateLimiter: 'in-memory' as const,
    telemetryMode: 'in-process-fallback' as const,
    telemetryTcpConnected: false,
    integrations: {
      redisCache: false,
      s3ObjectStorage: false,
      telegramBotAuth: false,
      sentryObservability: false,
      posthogAnalytics: false,
    },
    oauthProviders: { google: false, github: false, telegram: false },
    timestamp: VALID_ISO,
  }

  it('accepts valid capability payloads across supported modes', () => {
    expect(SystemCapabilitiesSchema.parse(validPayload)).toEqual(validPayload)

    const prodPayload = {
      ...validPayload,
      mode: 'production' as const,
      persistence: 'postgresql' as const,
      rateLimiter: 'redis' as const,
      telemetryMode: 'tcp-microservice' as const,
      telemetryTcpConnected: true,
      integrations: {
        redisCache: true,
        s3ObjectStorage: true,
        telegramBotAuth: true,
        sentryObservability: true,
        posthogAnalytics: true,
      },
      oauthProviders: { google: false, github: false, telegram: false },
    }
    expect(SystemCapabilitiesSchema.parse(prodPayload)).toEqual(prodPayload)
  })

  it('rejects non-boolean integrations, invalid status/telemetryMode, or non-ISO timestamps', () => {
    expect(SystemCapabilitiesSchema.safeParse({ ...validPayload, status: 'degraded' }).success).toBe(false)
    expect(SystemCapabilitiesSchema.safeParse({ ...validPayload, persistence: 'sqlite' }).success).toBe(false)
    expect(SystemCapabilitiesSchema.safeParse({ ...validPayload, telemetryMode: 'grpc' }).success).toBe(false)
    expect(SystemCapabilitiesSchema.safeParse({ ...validPayload, timestamp: '23-11-2026' }).success).toBe(false)
    expect(
      SystemCapabilitiesSchema.safeParse({
        ...validPayload,
        integrations: { ...validPayload.integrations, redisCache: 'true' },
      }).success,
    ).toBe(false)
  })
})

describe('PaginatedArticleMetricsQuerySchema & ResponseSchema', () => {
  it('applies defaults and coerces numeric query strings', () => {
    expect(PaginatedArticleMetricsQuerySchema.parse({})).toEqual({
      limit: 20,
      offset: 0,
      sortBy: 'viewsCount',
    })

    expect(
      PaginatedArticleMetricsQuerySchema.parse({
        limit: '5',
        offset: '10',
        category: 'this-project',
        sortBy: 'helpfulCount',
      }),
    ).toEqual({
      limit: 5,
      offset: 10,
      category: 'this-project',
      sortBy: 'helpfulCount',
    })
  })

  it('enforces limit/offset bounds and valid category/sortBy enums', () => {
    expect(PaginatedArticleMetricsQuerySchema.safeParse({ limit: 0 }).success).toBe(false)
    expect(PaginatedArticleMetricsQuerySchema.safeParse({ limit: 101 }).success).toBe(false)
    expect(PaginatedArticleMetricsQuerySchema.safeParse({ offset: -1 }).success).toBe(false)
    expect(PaginatedArticleMetricsQuerySchema.safeParse({ offset: 501 }).success).toBe(false)
    expect(PaginatedArticleMetricsQuerySchema.safeParse({ category: 'unknown-topic' }).success).toBe(false)
    expect(PaginatedArticleMetricsQuerySchema.safeParse({ sortBy: 'createdAt' }).success).toBe(false)
  })

  it('validates offset paginated article response payloads', () => {
    const validResponse = {
      items: [
        {
          slug: 'adr-full-stack-catalog',
          category: 'typescript' as const,
          viewsCount: 142,
          helpfulCount: 38,
          updatedAt: VALID_ISO,
        },
      ],
      total: 10,
      limit: 5,
      offset: 5,
      hasMore: false,
      nextOffset: null,
    }
    expect(PaginatedArticleMetricsResponseSchema.parse(validResponse)).toEqual(validResponse)
  })
})

describe('SystemEventsQuerySchema & PaginatedSystemEventsResponseSchema', () => {
  it('accepts omitted cursor or valid UUID cursor and coerces limit', () => {
    expect(SystemEventsQuerySchema.parse({})).toEqual({ limit: 15 })
    expect(
      SystemEventsQuerySchema.parse({
        limit: '8',
        cursor: VALID_UUID,
        eventType: 'USER_AUTHENTICATED',
      }),
    ).toEqual({
      limit: 8,
      cursor: VALID_UUID,
      eventType: 'USER_AUTHENTICATED',
    })
  })

  it('rejects stringified null/empty cursors and out-of-range limits (regression guard for ?cursor=null)', () => {
    expect(SystemEventsQuerySchema.safeParse({ cursor: 'null' }).success).toBe(false)
    expect(SystemEventsQuerySchema.safeParse({ cursor: '' }).success).toBe(false)
    expect(SystemEventsQuerySchema.safeParse({ cursor: 'not-a-uuid' }).success).toBe(false)
    expect(SystemEventsQuerySchema.safeParse({ limit: 0 }).success).toBe(false)
    expect(SystemEventsQuerySchema.safeParse({ limit: 51 }).success).toBe(false)
    expect(SystemEventsQuerySchema.safeParse({ eventType: 'UNKNOWN_EVENT' }).success).toBe(false)
  })

  it('validates cursor paginated telemetry event responses', () => {
    const validResponse = {
      items: [
        {
          id: VALID_UUID,
          type: 'ARTICLE_VIEWED' as const,
          message: 'Viewed article',
          slug: 'adr-full-stack-catalog',
          createdAt: VALID_ISO,
        },
      ],
      limit: 8,
      hasMore: true,
      nextCursor: VALID_UUID,
    }
    expect(PaginatedSystemEventsResponseSchema.parse(validResponse)).toEqual(validResponse)
  })
})

describe('Auth, Knowledge, Locale & TechRadar contracts', () => {
  it('validates SessionProfileSchema for GUEST sessions', () => {
    expect(
      SessionProfileSchema.parse({
        id: null,
        displayName: null,
        role: 'GUEST',
        expiresAt: null,
      }).role,
    ).toBe('GUEST')
  })

  it('resolves JWT secret with dev fallback when blank', () => {
    expect(KB_COOKIE_MAX_AGE_MS).toBe(1000 * 60 * 60 * 24)
    expect(
      JwtSessionPayloadSchema.safeParse({
        sub: VALID_UUID,
        displayName: 'Demo User',
        role: 'USER',
        expiresAt: VALID_ISO,
      }).success,
    ).toBe(true)
    expect(
      TelemetryAdminDiagnosticsSchema.safeParse({
        status: 'ok',
        activeSseStreams: 1,
        maxSseStreamsGlobal: 50,
        maxSseStreamsPerIp: 2,
        trackedSessionsInMemory: 3,
        trackedMetricsInMemory: 10,
        totalEventsProcessed: 12,
        databaseConnected: false,
        uptimeSeconds: 42,
        timestamp: VALID_ISO,
      }).success,
    ).toBe(true)

    expect(resolveJwtSecret()).toBe(DEFAULT_DEV_JWT_SECRET)
    expect(resolveJwtSecret('   ')).toBe(DEFAULT_DEV_JWT_SECRET)
    expect(resolveJwtSecret('  custom-prod-secret-value  ')).toBe('custom-prod-secret-value')
  })

  it('enforces safe slug characters in ArticleReactionInputSchema', () => {
    expect(
      ArticleReactionInputSchema.safeParse({
        slug: 'this-project--knowledge-engine--server-mdx-ast-dual-theme-shiki',
        category: 'this-project',
      }).success,
    ).toBe(true)
    expect(
      ArticleReactionInputSchema.safeParse({
        slug: '../etc/passwd',
        category: 'others',
      }).success,
    ).toBe(false)
  })

  it('maintains complete locale metadata and valid localized ADR Tech Radar arrays across EN/UK/RU', () => {
    expect(DEFAULT_LOCALE).toBe('en')
    expect(TECH_RADAR_COUNT).toBe(18)
    for (const locale of SUPPORTED_LOCALES) {
      expect(LOCALE_METADATA[locale].code).toBe(locale)
      expect(getKnowledgeCategoryLabel('this-project', locale).length).toBeGreaterThan(0)

      const items = getTechRadarItems(locale)
      expect(items).toHaveLength(TECH_RADAR_COUNT)
      items.forEach((item, index) => {
        expect(TechRadarItemSchema.safeParse(item).success).toBe(true)
        expect(item.adrNumber).toBe(index + 1)
      })
      expect(items[0]?.id).toBe('pnpm-turborepo')
      expect(items[1]?.id).toBe('jwt-httponly-rbac')
      expect(items[TECH_RADAR_COUNT - 1]?.id).toBe('ai-native-context-governance')
      expect(items.some((item) => item.id === 'tanstack-table-compiler')).toBe(true)
      expect(items.some((item) => item.id === 'redis-upstash-ioredis')).toBe(true)
    }
  })

  it('validates KnowledgeSearchPayloadSchema without requiring an extraneous slug field', () => {
    const validPayload = {
      items: [
        {
          routePath: 'typescript/zod-contracts/zod-runtime-validation',
          title: 'Strict TypeScript & Zod Contracts',
          sidebarLabel: 'Zod Contracts',
          summary: 'End-to-end runtime validation across apps/web and apps/api.',
          category: 'typescript' as const,
          topicLabel: 'TypeScript',
          subtopicLabel: 'Strict TS & Zod',
          format: 'deep-dive' as const,
          readingTime: '6 min read',
          tags: ['zod', 'typescript'],
          headings: [{ id: 'schema-first', text: 'Schema-First Design' }],
        },
      ],
      topTags: [{ tag: 'zod', count: 4 }],
    }

    expect(KnowledgeSearchPayloadSchema.parse(validPayload)).toEqual(validPayload)
  })

  it('keeps client and server ANALYTICS_EVENTS disjoint, snake_case, and aligned with PostHog webhook matchers', () => {
    const clientValues = Object.values(CLIENT_ANALYTICS_EVENTS)
    const serverValues = Object.values(SERVER_ANALYTICS_EVENTS)
    const allValues = Object.values(ANALYTICS_EVENTS)

    expect(new Set(allValues).size).toBe(clientValues.length + serverValues.length)
    for (const eventName of allValues) {
      expect(eventName).toMatch(/^[a-z][a-z0-9_]*$/)
    }
    for (const webhookEvent of POSTHOG_WEBHOOK_MATCHED_EVENTS) {
      expect(allValues).toContain(webhookEvent)
    }
  })

  it('validates Full Auth schemas (Register, Login, VerifyEmail token & OTP, Forgot/Reset, OnboardingSync, sub+sid JWT)', () => {
    expect(KB_ACCOUNT_REFRESH_TTL_SECONDS).toBe(60 * 60 * 24 * 7)
    expect(AUTH_TOKEN_TYPES.EMAIL_VERIFICATION).toBe('EMAIL_VERIFICATION')
    expect(AUTH_TOKEN_TYPES.PASSWORD_RESET).toBe('PASSWORD_RESET')
    expect(EXPLORATION_MILESTONES).toContain(EXPLORATION_STEPS.ACCOUNT_AUTH)

    const registeredMinimal = RegisterSchema.parse({
      email: '  DEV@Example.COM ',
      password: 'Password123',
      locale: 'en',
    })
    expect(registeredMinimal.firstName).toBeUndefined()
    expect(registeredMinimal.lastName).toBeUndefined()
    expect(registeredMinimal.email).toBe('dev@example.com')

    const registeredWithName = RegisterSchema.parse({
      firstName: '  Stanislav  ',
      lastName: '   ',
      email: 'dev2@example.com',
      password: 'Password123',
    })
    expect(registeredWithName.firstName).toBe('Stanislav')
    expect(registeredWithName.lastName).toBeUndefined()

    expect(
      RegisterSchema.safeParse({
        email: 'dev@example.com',
        password: '1234',
      }).success,
    ).toBe(false)

    expect(
      RegisterSchema.safeParse({
        email: 'dev@example.com',
        password: '12345',
      }).success,
    ).toBe(true)

    expect(SERVER_ANALYTICS_EVENTS.emailVerificationResent).toBe('email_verification_resent')
    expect(SERVER_ANALYTICS_EVENTS.userLoggedOut).toBe('user_logged_out')
    expect(SERVER_ANALYTICS_EVENTS.onboardingCompleted).toBe('onboarding_completed')

    expect(
      LoginSchema.parse({
        email: '  USER@Example.com ',
        password: 'Password123',
      }).email,
    ).toBe('user@example.com')

    expect(VerifyEmailSchema.safeParse({ token: 'a'.repeat(32) }).success).toBe(true)
    expect(VerifyEmailSchema.safeParse({ email: 'DEV@Example.com', code: '123456' }).success).toBe(true)
    expect(VerifyEmailSchema.safeParse({ email: 'dev@example.com', code: '12ab56' }).success).toBe(false)

    expect(ForgotPasswordSchema.parse({ email: '  Test@Example.com ' }).email).toBe('test@example.com')
    expect(ResetPasswordSchema.safeParse({ token: 'b'.repeat(32), newPassword: 'NewPassword9' }).success).toBe(true)
    expect(ResetPasswordSchema.safeParse({ token: 'short', newPassword: 'NewPassword9' }).success).toBe(false)

    expect(
      OnboardingSyncInputSchema.parse({
        startedAt: VALID_ISO,
        steps: [{ stepKey: EXPLORATION_STEPS.ACCOUNT_AUTH, completedAt: VALID_ISO }],
      }).source,
    ).toBe('web')

    // JWT carries sub (userId) + sid (sessionId) and never requires email
    expect(
      JwtSessionPayloadSchema.safeParse({
        jti: VALID_UUID,
        sub: VALID_UUID,
        sid: VALID_UUID,
        displayName: 'Stanislav Krychevskyi',
        role: 'ADMIN',
        iat: 1_765_000_000,
        expiresAt: VALID_ISO,
      }).success,
    ).toBe(true)
  })
})
