import { describe, expect, it } from 'vitest'
import {
  AI_CHAT_LIMITS,
  AI_PROVIDER_IDS,
  AI_PROVIDER_PROFILES,
  AI_STARTER_PROMPT_IDS,
  AI_TURNSTILE_ACTION,
  AiChatRequestSchema,
  AiPublicConfigResponseSchema,
  AiStreamEventSchema,
  ANALYTICS_EVENTS,
  ArticleReactionInputSchema,
  AUTH_MODAL_SOURCES,
  AUTH_TOKEN_TYPES,
  AUTHOR_CERTIFICATIONS,
  AUTHOR_CONTACTS,
  AUTHOR_IMPACT_METRICS,
  AUTHOR_PROFILE,
  AUTHOR_RECOMMENDATIONS,
  AUTHOR_SKILL_GROUPS,
  AuthorCertificationSchema,
  AuthorContactsSchema,
  AuthorImpactMetricSchema,
  AuthorRecommendationSchema,
  CLIENT_ANALYTICS_EVENTS,
  COMMERCIAL_EXPERIENCE,
  CommercialExperienceItemSchema,
  DEFAULT_DEV_JWT_SECRET,
  DEFAULT_LOCALE,
  EXPLORATION_MILESTONES,
  EXPLORATION_STEPS,
  ForgotPasswordSchema,
  formatKnowledgeSegmentLabel,
  getKnowledgeCategoryLabel,
  getTechRadarItems,
  hasMeaningfulAiMessage,
  JwtSessionPayloadSchema,
  KB_ACCOUNT_REFRESH_TTL_SECONDS,
  KB_AI_GUEST_COOKIE_NAME,
  KB_AI_GUEST_COOKIE_PATH,
  KB_AI_GUEST_COOKIE_TTL_SECONDS,
  KB_COOKIE_MAX_AGE_MS,
  KnowledgeSearchPayloadSchema,
  LOCALE_METADATA,
  LoginSchema,
  OnboardingSyncInputSchema,
  PaginatedArticleMetricsQuerySchema,
  PaginatedArticleMetricsResponseSchema,
  PaginatedSystemEventsResponseSchema,
  POSTHOG_WEBHOOK_MATCHED_EVENTS,
  pickLocalized,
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
  THIS_PROJECT_PUBLIC_GUIDES,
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
      aiAssistant: false,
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
        aiAssistant: true,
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
    expect(TECH_RADAR_COUNT).toBe(19)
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
      expect(items[TECH_RADAR_COUNT - 1]?.id).toBe('ai-gateway-multi-llm')
      expect(items.some((item) => item.id === 'ai-native-context-governance')).toBe(true)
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
    expect(EXPLORATION_MILESTONES).toContain(EXPLORATION_STEPS.INTERACTIVE_LAB)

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
        steps: [{ stepKey: EXPLORATION_STEPS.INTERACTIVE_LAB, completedAt: VALID_ISO }],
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

describe('Workfolio Profile SSoT & AI Assistant Contracts (Phase 0)', () => {
  it('exports AUTHOR_PROFILE (6+ yrs), contacts, impact metrics, experience, recommendations, certifications, and 20 public this-project guides', () => {
    expect(AUTHOR_PROFILE.yearsOfExperience).toBe('6+')
    expect(AUTHOR_PROFILE.contacts).toEqual(AUTHOR_CONTACTS)
    expect(AuthorContactsSchema.parse(AUTHOR_CONTACTS)).toEqual(AUTHOR_CONTACTS)
    expect(AUTHOR_IMPACT_METRICS).toHaveLength(4)
    for (const metric of AUTHOR_IMPACT_METRICS) {
      expect(AuthorImpactMetricSchema.safeParse(metric).success).toBe(true)
    }
    expect(AUTHOR_SKILL_GROUPS.length).toBe(4)
    const flattenedSkills = AUTHOR_SKILL_GROUPS.flatMap((group) => group.skills)
    expect(flattenedSkills).toContain('Redis')
    expect(flattenedSkills.some((skill) => skill.includes('GraphQL'))).toBe(true)
    expect(flattenedSkills).toContain('Python')
    expect(flattenedSkills).toContain('Claude Code / Cursor / OpenCode')
    expect(COMMERCIAL_EXPERIENCE).toHaveLength(6)
    for (const role of COMMERCIAL_EXPERIENCE) {
      expect(CommercialExperienceItemSchema.safeParse(role).success).toBe(true)
      for (const locale of SUPPORTED_LOCALES) {
        expect(role.engagement[locale]).not.toMatch(/\b(outstaff|outsource|contract|product)\b/i)
      }
      if (role.featured) {
        expect(role.impactOutcome).toBeDefined()
      }
    }
    expect(AUTHOR_RECOMMENDATIONS).toHaveLength(8)
    expect(AUTHOR_RECOMMENDATIONS.filter((rec) => rec.featured)).toHaveLength(3)
    expect(AUTHOR_RECOMMENDATIONS.filter((rec) => !rec.featured)).toHaveLength(5)
    for (const rec of AUTHOR_RECOMMENDATIONS) {
      expect(AuthorRecommendationSchema.safeParse(rec).success).toBe(true)
      expect(rec.avatarPath).toBeDefined()
    }
    expect(AUTHOR_CERTIFICATIONS).toHaveLength(5)
    for (const cert of AUTHOR_CERTIFICATIONS) {
      expect(AuthorCertificationSchema.safeParse(cert).success).toBe(true)
      expect(cert.previewImagePath).toBeDefined()
      if (cert.id.startsWith('nestjs-')) {
        expect(cert.verifyUrl).toBeUndefined()
      } else {
        expect(cert.verifyUrl).toBeDefined()
      }
    }
    expect(THIS_PROJECT_PUBLIC_GUIDES).toHaveLength(20)
    expect(pickLocalized(AUTHOR_PROFILE.fullName, 'en')).toBe('Stanislav Krychevskyi')
    expect(pickLocalized(AUTHOR_PROFILE.fullName, 'ru')).toBe('Станислав Кричевский')
    expect(pickLocalized(AUTHOR_PROFILE.fullName, 'uk')).toBe('Станіслав Кричевський')
    for (const guide of THIS_PROJECT_PUBLIC_GUIDES) {
      expect(guide.routePath.startsWith('/knowledge-base/this-project/')).toBe(true)
      expect(guide.summary.length).toBeGreaterThan(20)
    }
  })

  it('localizes the ai-gateway subtopic label across en/uk/ru and exposes new social proof analytics events', () => {
    expect(formatKnowledgeSegmentLabel('ai-gateway', 'en')).toBe('AI Assistant & LLM Gateway')
    expect(formatKnowledgeSegmentLabel('ai-gateway', 'uk')).toBe('AI-асистент та LLM Gateway')
    expect(formatKnowledgeSegmentLabel('ai-gateway', 'ru')).toBe('AI-ассистент и LLM Gateway')
    expect(AUTH_MODAL_SOURCES.aiAssistantQuota).toBe('ai_assistant_quota')
    expect(CLIENT_ANALYTICS_EVENTS.aiAssistantOpened).toBe('ai_assistant_opened')
    expect(CLIENT_ANALYTICS_EVENTS.recommendationLinkClicked).toBe('recommendation_link_clicked')
    expect(CLIENT_ANALYTICS_EVENTS.certificationLinkClicked).toBe('certification_link_clicked')
    expect(SERVER_ANALYTICS_EVENTS.aiChatCompleted).toBe('ai_chat_completed')
  })

  it('validates AI chat requests, public config, stream events, and cookie/limit constants', () => {
    expect(KB_AI_GUEST_COOKIE_NAME).toBe('kb_ai_guest_id')
    expect(KB_AI_GUEST_COOKIE_PATH).toBe('/api/ai')
    expect(KB_AI_GUEST_COOKIE_TTL_SECONDS).toBe(86_400)
    expect(AI_TURNSTILE_ACTION).toBe('ai_chat')
    expect(AI_PROVIDER_IDS).toContain('groq')
    expect(AI_CHAT_LIMITS.defaultMaxMessageLength).toBe(250)
    expect(AI_CHAT_LIMITS.absoluteMaxMessageLength).toBe(250)
    expect(AI_PROVIDER_PROFILES.auto.maxInputChars).toBe(250)
    expect(AI_PROVIDER_PROFILES.groq.maxInputChars).toBe(250)
    expect(AI_PROVIDER_PROFILES.groq.maxOutputTokens).toBe(800)
    expect(AI_PROVIDER_PROFILES.openrouter.maxInputChars).toBe(250)
    expect(AI_PROVIDER_PROFILES.openrouter.maxOutputTokens).toBe(1200)
    expect(AI_PROVIDER_PROFILES.cloudflare.maxInputChars).toBe(250)
    expect(AI_PROVIDER_PROFILES.cloudflare.maxOutputTokens).toBe(1000)
    expect(AI_PROVIDER_PROFILES['nvidia-nim'].maxInputChars).toBe(250)
    expect(AI_PROVIDER_PROFILES['nvidia-nim'].maxOutputTokens).toBe(1400)
    expect(AI_PROVIDER_PROFILES['local-fallback'].maxInputChars).toBe(250)
    expect(AI_PROVIDER_PROFILES['local-fallback'].maxOutputTokens).toBe(1200)
    expect(AI_CHAT_LIMITS.guestDailyLimit).toBe(3)
    expect(AI_CHAT_LIMITS.userDailyLimit).toBe(10)
    expect(AI_CHAT_LIMITS.defaultGlobalDailyLimit).toBe(180)

    const parsedReq = AiChatRequestSchema.parse({
      message: 'Tell me about your stack',
    })
    expect(parsedReq.locale).toBe('en')
    expect(parsedReq.provider).toBe('auto')
    expect(parsedReq.history).toEqual([])
    expect(AiChatRequestSchema.safeParse({ message: 'a' }).success).toBe(false)
    expect(AiChatRequestSchema.safeParse({ message: 'hi' }).success).toBe(false)
    expect(AiChatRequestSchema.safeParse({ message: '???' }).success).toBe(false)
    expect(AiChatRequestSchema.safeParse({ message: '...' }).success).toBe(false)
    expect(AiChatRequestSchema.safeParse({ message: 'a??' }).success).toBe(false)
    expect(AiChatRequestSchema.safeParse({ message: 'CV?' }).success).toBe(true)
    expect(AiChatRequestSchema.safeParse({ message: 'Стек?' }).success).toBe(true)
    expect(hasMeaningfulAiMessage('  ADR  ')).toBe(true)
    expect(hasMeaningfulAiMessage('  !?!  ')).toBe(false)
    expect(AiChatRequestSchema.safeParse({ message: 'x'.repeat(250) }).success).toBe(true)
    expect(AiChatRequestSchema.safeParse({ message: 'x'.repeat(251) }).success).toBe(false)

    const publicConfig = AiPublicConfigResponseSchema.parse({
      enabled: true,
      mode: 'live',
      defaultProvider: 'auto',
      turnstileRequired: false,
      turnstileAction: 'ai_chat',
      providers: [
        {
          id: 'auto',
          label: AI_PROVIDER_PROFILES.auto.label,
          available: true,
          isDefault: true,
          maxInputChars: 250,
          maxOutputTokens: 900,
          speedTier: 'fast',
          modelHint: 'auto',
          descriptionKey: AI_PROVIDER_PROFILES.auto.descriptionKey,
        },
      ],
      starterPromptIds: [...AI_STARTER_PROMPT_IDS],
      limits: {
        minMessageLength: AI_CHAT_LIMITS.minMessageLength,
        defaultMaxMessageLength: AI_CHAT_LIMITS.defaultMaxMessageLength,
        absoluteMaxMessageLength: AI_CHAT_LIMITS.absoluteMaxMessageLength,
        maxHistoryMessages: AI_CHAT_LIMITS.maxHistoryMessages,
        maxHistoryItemLength: AI_CHAT_LIMITS.maxHistoryItemLength,
        burstPerMinute: AI_CHAT_LIMITS.burstPerMinute,
        guestDailyLimit: AI_CHAT_LIMITS.guestDailyLimit,
        userDailyLimit: AI_CHAT_LIMITS.userDailyLimit,
        userBonusOnLogin: AI_CHAT_LIMITS.userBonusOnLogin,
        globalDailyLimit: AI_CHAT_LIMITS.defaultGlobalDailyLimit,
      },
      quota: {
        role: 'GUEST',
        usedToday: 0,
        remainingToday: 3,
        dailyLimit: 3,
        burstLimitPerMinute: 3,
        canUpgradeForMore: true,
        loginBonusRequests: 7,
        globalDegraded: false,
      },
    })
    expect(publicConfig.defaultProvider).toBe('auto')

    expect(
      AiStreamEventSchema.parse({
        type: 'meta',
        requestId: 'req-1',
        provider: 'local-fallback',
        model: 'local-deterministic',
        source: 'curated',
        cached: true,
        degraded: false,
        citations: ['/architecture'],
        remainingToday: 3,
        dailyLimit: 3,
      }).type,
    ).toBe('meta')
    expect(AiStreamEventSchema.parse({ type: 'delta', text: 'Hello' }).type).toBe('delta')
    expect(
      AiStreamEventSchema.parse({
        type: 'error',
        code: 'GUEST_DAILY_LIMIT_REACHED',
        message: 'Daily limit reached',
        retryAfterSeconds: 60,
      }).type,
    ).toBe('error')
  })
})
