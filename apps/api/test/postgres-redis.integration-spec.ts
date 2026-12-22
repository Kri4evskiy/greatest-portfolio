import { createHmac, randomUUID } from 'node:crypto'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import {
  ArticleMetaSchema,
  AuthActionMessageResponseSchema,
  KB_ACCESS_COOKIE_NAME,
  KB_REFRESH_COOKIE_NAME,
  SessionProfileSchema,
  SystemCapabilitiesSchema,
  TrendingArticlesResponseSchema,
} from '@repo/shared-schemas'
import { Pool } from 'pg'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const databaseUrl = process.env.DATABASE_URL?.trim()
const redisUrl = process.env.REDIS_URL?.trim()
if (!databaseUrl) {
  throw new Error('postgres-redis.integration-spec.ts requires a real PostgreSQL DATABASE_URL environment variable')
}
if (!redisUrl) {
  throw new Error('postgres-redis.integration-spec.ts requires a real Redis REDIS_URL environment variable')
}

function extractCookiePair(setCookieHeader: string | string[] | undefined, cookieName: string): string {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : []
  return cookies.find((c) => c.startsWith(`${cookieName}=`))?.split(';')[0] ?? ''
}

describe('Live PostgreSQL + Redis Integration (AppModule + Prisma 7 + ioredis + configureApp)', () => {
  let app: NestExpressApplication
  const otpByEmail = new Map<string, string>()
  const runSuffix = `${Date.now()}-${randomUUID().slice(0, 8)}`
  const lockedUserEmail = `otp-lock-${runSuffix}@example.com`
  const activeUserEmail = `active-${runSuffix}@example.com`
  const webhookSecret = process.env.SENTRY_WEBHOOK_SECRET || 'ci-integration-sentry-webhook-secret'
  const createdUserEmails = [lockedUserEmail, activeUserEmail]
  const redisKeysToCleanup: string[] = []

  beforeAll(async () => {
    vi.stubEnv('SENTRY_WEBHOOK_SECRET', webhookSecret)

    const [{ configureApp }, { AppModule }, { MailService }] = await Promise.all([
      import('../src/app.bootstrap.js'),
      import('../src/app.module.js'),
      import('../src/mail/mail.service.js'),
    ])

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MailService)
      .useValue({
        sendVerificationEmail: vi.fn(async (input: { to: string; otpCode: string }) => {
          otpByEmail.set(input.to.toLowerCase(), input.otpCode)
          return { delivered: true, provider: 'console' }
        }),
        sendPasswordResetEmail: vi.fn(async () => ({ delivered: true, provider: 'console' })),
      })
      .compile()

    app = moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
      rawBody: true,
    })
    configureApp(app)
    await app.init()
  })

  afterAll(async () => {
    try {
      const [{ RedisService }, { REDIS_KEYS }] = await Promise.all([
        import('../src/redis/redis.service.js'),
        import('../src/redis/redis-keys.js'),
      ])
      const redis = app?.get(RedisService, { strict: false })
      if (redis?.isReady()) {
        await Promise.all([
          redis.del(REDIS_KEYS.dbHousekeepingLock),
          ...redisKeysToCleanup.map((key) => redis.del(key)),
        ])
      }
      const cleanupPool = new Pool({ connectionString: databaseUrl })
      try {
        await cleanupPool.query('DELETE FROM "User" WHERE email = ANY($1)', [createdUserEmails])
      } finally {
        await cleanupPool.end()
      }
    } finally {
      await app?.close()
      vi.unstubAllEnvs()
    }
  })

  it('verifies real Postgres/Redis capabilities, P2002 idempotency, atomic OTP cap, UA truncation, rotation, ZSET & webhook HMAC', async () => {
    const httpServer = app.getHttpServer()
    const [{ PrismaService }, { DatabaseHousekeepingService }, { REDIS_KEYS }] = await Promise.all([
      import('../src/prisma/prisma.service.js'),
      import('../src/prisma/database-housekeeping.service.js'),
      import('../src/redis/redis-keys.js'),
    ])
    const prisma = app.get(PrismaService)
    const housekeeping = app.get(DatabaseHousekeepingService)
    expect(prisma.isDatabaseConnected()).toBe(true)

    // 1. Live Postgres + Redis capabilities
    const capabilitiesRes = await request(httpServer).get('/api/capabilities').expect(200)
    const capabilities = SystemCapabilitiesSchema.parse(capabilitiesRes.body)
    expect(capabilities.persistence).toBe('postgresql')
    expect(capabilities.rateLimiter).toBe('redis')
    expect(capabilities.integrations.redisCache).toBe(true)

    // 2. Duplicate registration returns 200 (no P2002 500) + atomic SQL OTP cap invalidates after 5 failed guesses
    const firstRegisterRes = await request(httpServer)
      .post('/api/auth/register')
      .send({ email: lockedUserEmail, password: 'Password123', locale: 'en' })
      .expect(200)
    expect(AuthActionMessageResponseSchema.parse(firstRegisterRes.body).requiresEmailVerification).toBe(true)

    const duplicateRegisterRes = await request(httpServer)
      .post('/api/auth/register')
      .send({ email: lockedUserEmail, password: 'Password123', locale: 'en' })
      .expect(200)
    expect(AuthActionMessageResponseSchema.parse(duplicateRegisterRes.body).ok).toBe(true)

    const capturedLockedOtp = otpByEmail.get(lockedUserEmail)
    expect(capturedLockedOtp).toMatch(/^\d{6}$/)
    const wrongOtp = capturedLockedOtp === '000000' ? '111111' : '000000'

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(httpServer)
        .post('/api/auth/verify-email')
        .send({ email: lockedUserEmail, code: wrongOtp })
        .expect(401)
    }

    // 6th attempt using the real OTP must still fail because attempts >= 5 invalidated the token atomically
    await request(httpServer)
      .post('/api/auth/verify-email')
      .send({ email: lockedUserEmail, code: capturedLockedOtp })
      .expect(401)

    // 3. Verified flow + User-Agent sanitization/cap (<= 256 chars) in PostgreSQL AuthSession
    await request(httpServer)
      .post('/api/auth/register')
      .send({ email: activeUserEmail, password: 'Password123', locale: 'en' })
      .expect(200)
    const activeOtp = otpByEmail.get(activeUserEmail)
    expect(activeOtp).toMatch(/^\d{6}$/)

    await request(httpServer)
      .post('/api/auth/verify-email')
      .send({ email: activeUserEmail, code: activeOtp })
      .expect(200)

    const oversizedUa = 'Mozilla/5.0 '.repeat(35).trim()
    const loginRes = await request(httpServer)
      .post('/api/auth/login')
      .set('User-Agent', oversizedUa)
      .send({ email: activeUserEmail, password: 'Password123' })
      .expect(200)
    const activeProfile = SessionProfileSchema.parse(loginRes.body)
    expect(activeProfile.id).toBeTruthy()

    const initialAccessCookie = extractCookiePair(loginRes.headers['set-cookie'], KB_ACCESS_COOKIE_NAME)
    const initialRefreshCookie = extractCookiePair(loginRes.headers['set-cookie'], KB_REFRESH_COOKIE_NAME)
    const refreshValue = initialRefreshCookie.slice(`${KB_REFRESH_COOKIE_NAME}=`.length)
    const persistedSessionId = refreshValue.split('.')[0] ?? ''
    const persistedSession = await prisma.findAuthSessionById(persistedSessionId)
    expect(persistedSession?.userAgent).toBeTruthy()
    expect(persistedSession?.userAgent?.length).toBeLessThanOrEqual(256)
    expect(persistedSession?.userAgent).not.toMatch(/[\r\n]/)

    // 4. Knowledge view uses authoritative category, 5m view dedup in Redis, and hydrates Redis ZSET trending
    const view1Res = await request(httpServer)
      .post('/api/knowledge/adr-full-stack-catalog/view')
      .set('Cookie', initialAccessCookie)
      .send({ category: 'others' })
      .expect(200)
    const view1 = ArticleMetaSchema.parse(view1Res.body)
    expect(view1.category).toBe('typescript')

    const view2Res = await request(httpServer)
      .post('/api/knowledge/adr-full-stack-catalog/view')
      .set('Cookie', initialAccessCookie)
      .send({ category: 'others' })
      .expect(200)
    expect(ArticleMetaSchema.parse(view2Res.body).viewsCount).toBe(view1.viewsCount)
    redisKeysToCleanup.push(REDIS_KEYS.knowledgeViewDedup(activeProfile.id ?? '', 'adr-full-stack-catalog'))

    const trendingRes = await request(httpServer).get('/api/knowledge/trending?limit=3').expect(200)
    const trending = TrendingArticlesResponseSchema.parse(trendingRes.body)
    expect(trending.source).toBe('redis-zset')

    // 5. Protected telemetry events require auth (403 for GUEST), and missing UUID cursor returns 400 Bad Request (explicit P2025 handling)
    await request(httpServer).get('/api/telemetry/events?cursor=00000000-0000-4000-8000-000000000099').expect(403)
    await request(httpServer)
      .get('/api/telemetry/events?cursor=00000000-0000-4000-8000-000000000099')
      .set('Cookie', initialAccessCookie)
      .expect(400)

    // 6. Rolling refresh + Reuse Detection + logout-all revocation watermark
    const refreshRes = await request(httpServer)
      .post('/api/auth/refresh')
      .set('Cookie', initialRefreshCookie)
      .expect(200)
    const rotatedAccessCookie = extractCookiePair(refreshRes.headers['set-cookie'], KB_ACCESS_COOKIE_NAME)

    await request(httpServer).post('/api/auth/refresh').set('Cookie', initialRefreshCookie).expect(401)
    const revokedMe = await request(httpServer).get('/api/auth/me').set('Cookie', rotatedAccessCookie).expect(200)
    expect(SessionProfileSchema.parse(revokedMe.body).role).toBe('GUEST')

    // 7. Signed Sentry webhook verifies rawBody HMAC-SHA256 + replay window + delivery dedup
    const webhookBody = JSON.stringify({
      action: 'created',
      data: { issue: { shortId: `CI-${runSuffix}`, title: 'CI Integration Alert' } },
    })
    const webhookSig = createHmac('sha256', webhookSecret).update(webhookBody, 'utf8').digest('hex')
    const nowUnixSec = String(Math.floor(Date.now() / 1000))
    const deliveryId = `sentry-ci-${runSuffix}`
    redisKeysToCleanup.push(REDIS_KEYS.webhookDeliveryDedup('sentry', deliveryId))

    await request(httpServer)
      .post('/api/webhooks/sentry')
      .set('Content-Type', 'application/json')
      .set('Sentry-Hook-Signature', webhookSig)
      .set('Request-Timestamp', nowUnixSec)
      .set('Request-Id', deliveryId)
      .send(webhookBody)
      .expect(200)

    await request(httpServer)
      .post('/api/webhooks/sentry')
      .set('Content-Type', 'application/json')
      .set('Sentry-Hook-Signature', '0'.repeat(64))
      .set('Request-Timestamp', nowUnixSec)
      .send(webhookBody)
      .expect(401)

    // 8. DatabaseHousekeepingService executes against Postgres and acquires distributed Redis lock
    const housekeepingRun = await housekeeping.runHousekeeping()
    expect(housekeepingRun.skipped).toBe(false)
    const housekeepingLocked = await housekeeping.runHousekeeping()
    expect(housekeepingLocked.skipped).toBe(true)
  })
})
