import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import {
  AdminFinopsTabResponseSchema,
  ArticleMetaSchema,
  AuthActionMessageResponseSchema,
  EXPLORATION_STEPS,
  ExplorationProgressSchema,
  KB_ACCESS_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_NAME,
  PaginatedArticleMetricsResponseSchema,
  PaginatedSystemEventsResponseSchema,
  SessionProfileSchema,
  SystemCapabilitiesSchema,
  TelemetryAdminDiagnosticsSchema,
  TrendingArticlesResponseSchema,
} from '@repo/shared-schemas'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

function extractCookiePair(setCookieHeader: string | string[] | undefined, cookieName: string): string {
  const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : []
  return cookies.find((c) => c.startsWith(`${cookieName}=`))?.split(';')[0] ?? ''
}

describe('Backend HTTP E2E (AppModule + Auth v2 + Pipes + Guards + CSRF + HttpOnly Cookies + In-Memory Fallback)', () => {
  let app: NestExpressApplication
  let lastVerificationOtp = ''
  let demoAdminEmail = ''
  let demoAdminPassword = ''

  beforeAll(async () => {
    // Ensure isolated deterministic in-memory demo mode BEFORE importing appConfig / AppModule
    vi.stubEnv('DATABASE_URL', '')
    vi.stubEnv('DIRECT_URL', '')
    vi.stubEnv('REDIS_URL', '')
    vi.stubEnv('TELEMETRY_MS_PORT', '19401')
    vi.stubEnv('WORKFOLIO_DEMO_MODE', 'true')

    const [{ configureApp }, { AppModule }, { MailService }, { DEV_DEMO_ADMIN_EMAIL, DEV_DEMO_ADMIN_PASSWORD }] =
      await Promise.all([
        import('../src/app.bootstrap.js'),
        import('../src/app.module.js'),
        import('../src/mail/mail.service.js'),
        import('../src/prisma/prisma.service.js'),
      ])
    demoAdminEmail = DEV_DEMO_ADMIN_EMAIL
    demoAdminPassword = DEV_DEMO_ADMIN_PASSWORD

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MailService)
      .useValue({
        sendVerificationEmail: vi.fn(async (input: { otpCode: string }) => {
          lastVerificationOtp = input.otpCode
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
    await app?.close()
    vi.unstubAllEnvs()
  })

  it('responds to HEAD /api/health with 200 OK and an empty body for zero-payload cron-job.org keep-alive probes', async () => {
    const httpServer = app.getHttpServer()

    const headRes = await request(httpServer).head('/api/health').expect(200)
    expect(headRes.text).toBeUndefined()
    expect(headRes.body).toEqual({})
    expect(headRes.headers['x-content-type-options']).toBe('nosniff')
    expect(headRes.headers['content-type']).toMatch(/application\/json/)

    const getRes = await request(httpServer).get('/api/health').expect(200)
    expect(getRes.body).toMatchObject({
      status: 'ok',
      databaseConnected: false,
    })
  })

  it('serves capabilities, enforces CSRF & RBAC, runs full Auth v2 flow + onboarding sync, validates slugs, and gates ADMIN FinOps', async () => {
    const httpServer = app.getHttpServer()

    // 1. Capabilities endpoint conforms to SystemCapabilitiesSchema & Helmet security headers are active
    const capabilitiesRes = await request(httpServer).get('/api/capabilities').expect(200)
    expect(capabilitiesRes.headers['x-content-type-options']).toBe('nosniff')
    const capabilities = SystemCapabilitiesSchema.parse(capabilitiesRes.body)
    expect(capabilities.persistence).toBe('in-memory-fallback')
    expect(capabilities.telemetryMode).toBe('in-process-fallback')
    expect(capabilities.telemetryTcpConnected).toBe(false)

    // 2. Public read-only metrics are accessible; write mutations & admin diagnostics return 403 for GUEST
    const publicMetricsRes = await request(httpServer).get('/api/knowledge/metrics').expect(200)
    expect(Array.isArray(publicMetricsRes.body)).toBe(true)
    expect(publicMetricsRes.body).toHaveLength(10)

    await request(httpServer)
      .post('/api/knowledge/adr-full-stack-catalog/view')
      .send({ category: 'typescript' })
      .expect(403)
    await request(httpServer).get('/api/telemetry/admin-diagnostics').expect(403)
    await request(httpServer).get('/api/admin/finops/redis').expect(403)

    // 3. CSRF guards reject urlencoded cross-site forms (415) and disallowed Origins (403) with requestId/path,
    //    and JSON parser enforces the shared 100kb payload limit (413)
    await request(httpServer)
      .post('/api/auth/login')
      .set('Content-Type', 'application/x-www-form-urlencoded')
      .send('email=evil@example.com&password=Password123')
      .expect(415)

    const emptyTextRes = await request(httpServer)
      .post('/api/auth/logout')
      .set('Content-Type', 'text/plain')
      .expect(415)
    expect(emptyTextRes.body).toMatchObject({ statusCode: 415, path: '/api/auth/logout' })
    expect(emptyTextRes.body.requestId).toBeTruthy()

    const csrfForbiddenRes = await request(httpServer)
      .post('/api/auth/logout')
      .set('Origin', 'https://evil-attacker.example')
      .set('Sec-Fetch-Site', 'cross-site')
      .expect(403)
    expect(csrfForbiddenRes.body).toMatchObject({ statusCode: 403, path: '/api/auth/logout' })
    expect(csrfForbiddenRes.body.requestId).toBeTruthy()

    await request(httpServer)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email: 'oversized@example.com', password: 'p'.repeat(110_000) }))
      .expect(413)

    // 4. Register new user -> strict email verification gate blocks login until OTP verified
    const registerRes = await request(httpServer)
      .post('/api/auth/register')
      .send({ email: 'newuser@example.com', password: 'Password123', locale: 'en' })
      .expect(200)
    expect(AuthActionMessageResponseSchema.parse(registerRes.body).requiresEmailVerification).toBe(true)
    expect(lastVerificationOtp).toMatch(/^\d{6}$/)

    await request(httpServer)
      .post('/api/auth/login')
      .send({ email: 'newuser@example.com', password: 'Password123' })
      .expect(403)

    // 5. Verify email via 6-digit OTP -> auto-logs in with 7d HttpOnly cookies
    const verifyRes = await request(httpServer)
      .post('/api/auth/verify-email')
      .send({ email: 'newuser@example.com', code: lastVerificationOtp })
      .expect(200)

    const profile = SessionProfileSchema.parse(verifyRes.body)
    expect(profile.role).toBe('USER')
    expect(profile.email).toBe('newuser@example.com')
    expect(verifyRes.headers['x-request-id']).toBeTruthy()

    const setCookieHeader = verifyRes.headers['set-cookie']
    const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : []
    const authCookie = cookies.find((c) => c.startsWith(`${KB_ACCESS_COOKIE_NAME}=`))
    const refreshCookie = cookies.find((c) => c.startsWith(`${KB_REFRESH_COOKIE_NAME}=`))
    const hasRefreshCookie = cookies.find((c) => c.startsWith(`${KB_HAS_REFRESH_COOKIE_NAME}=`))
    expect(authCookie).toContain('HttpOnly')
    expect(authCookie).toContain('SameSite=Lax')
    expect(refreshCookie).toContain('HttpOnly')
    expect(refreshCookie).toContain('Path=/api/auth')
    expect(hasRefreshCookie).toBeDefined()

    // 6. Authenticated USER reads /auth/me, syncs onboarding, mutates known slugs, gets 404 on unknown slugs & 403 on ADMIN
    const cookiePair = extractCookiePair(setCookieHeader, KB_ACCESS_COOKIE_NAME)
    const meRes = await request(httpServer).get('/api/auth/me').set('Cookie', cookiePair).expect(200)
    expect(SessionProfileSchema.parse(meRes.body).email).toBe('newuser@example.com')

    const syncRes = await request(httpServer)
      .post('/api/users/me/onboarding/sync')
      .set('Cookie', cookiePair)
      .send({ source: 'web', steps: [{ stepKey: EXPLORATION_STEPS.CMD_K }] })
      .expect(200)
    expect(ExplorationProgressSchema.parse(syncRes.body).steps.cmd_k).toBeTruthy()

    await request(httpServer)
      .post('/api/knowledge/non-existent-junk-slug/view')
      .set('Cookie', cookiePair)
      .send({ category: 'typescript' })
      .expect(404)

    const helpfulFirstRes = await request(httpServer)
      .post('/api/knowledge/adr-full-stack-catalog/helpful')
      .set('Cookie', cookiePair)
      .send({ category: 'typescript' })
      .expect(200)
    const helpfulFirst = ArticleMetaSchema.parse(helpfulFirstRes.body)

    const helpfulSecondRes = await request(httpServer)
      .post('/api/knowledge/adr-full-stack-catalog/helpful')
      .set('Cookie', cookiePair)
      .send({ category: 'typescript' })
      .expect(200)
    expect(ArticleMetaSchema.parse(helpfulSecondRes.body).helpfulCount).toBe(helpfulFirst.helpfulCount)

    await request(httpServer).get('/api/telemetry/admin-diagnostics').set('Cookie', cookiePair).expect(403)
    await request(httpServer).get('/api/admin/finops/redis').set('Cookie', cookiePair).expect(403)

    // 7. Demo-seeded ADMIN signs in with Email + Password and accesses diagnostics & FinOps
    const adminLoginRes = await request(httpServer)
      .post('/api/auth/login')
      .send({
        email: demoAdminEmail,
        password: demoAdminPassword,
      })
      .expect(200)
    expect(SessionProfileSchema.parse(adminLoginRes.body).role).toBe('ADMIN')

    const adminCookiePair = extractCookiePair(adminLoginRes.headers['set-cookie'], KB_ACCESS_COOKIE_NAME)

    const diagnosticsRes = await request(httpServer)
      .get('/api/telemetry/admin-diagnostics')
      .set('Cookie', adminCookiePair)
      .expect(200)
    expect(TelemetryAdminDiagnosticsSchema.parse(diagnosticsRes.body).maxSseStreamsPerIp).toBe(2)

    const finopsPostgresRes = await request(httpServer)
      .get('/api/admin/finops/postgres')
      .set('Cookie', adminCookiePair)
      .expect(200)
    const finopsPostgres = AdminFinopsTabResponseSchema.parse(finopsPostgresRes.body)
    expect(finopsPostgres.provider).toBe('postgres')
    expect(finopsPostgres.metrics.some((metric) => metric.label === 'Registered Users')).toBe(true)

    await request(httpServer).get('/api/admin/finops/unsupported-cloud').set('Cookie', adminCookiePair).expect(400)

    // 8. Public offset-paginated leaderboard returns Page 2 cleanly & rejects offset > 500
    const page2Res = await request(httpServer).get('/api/knowledge/metrics/paginated?limit=5&offset=5').expect(200)
    const page2 = PaginatedArticleMetricsResponseSchema.parse(page2Res.body)
    expect(page2.items).toHaveLength(5)
    expect(page2.total).toBe(10)
    expect(page2.hasMore).toBe(false)
    expect(page2.nextOffset).toBeNull()

    await request(httpServer).get('/api/knowledge/metrics/paginated?limit=5&offset=501').expect(400)

    // 9. ZodValidationPipe rejects ?cursor=null with 400 + requestId, while valid query includes USER_AUTHENTICATED event
    const invalidCursorRes = await request(httpServer).get('/api/telemetry/events?cursor=null').expect(400)
    expect(invalidCursorRes.body).toMatchObject({
      statusCode: 400,
      message: 'Validation failed',
    })
    expect(invalidCursorRes.body.requestId).toBeTruthy()

    const eventsRes = await request(httpServer).get('/api/telemetry/events?limit=5').expect(200)
    const eventsPage = PaginatedSystemEventsResponseSchema.parse(eventsRes.body)
    expect(eventsPage.items.some((ev) => ev.type === 'USER_AUTHENTICATED')).toBe(true)

    // 10. Unsigned webhook requests fail closed with 401 Unauthorized
    await request(httpServer).post('/api/webhooks/sentry').send({ action: 'created' }).expect(401)
    await request(httpServer).post('/api/webhooks/posthog').send({ event: 'test' }).expect(401)

    // 11. Trending Articles Leaderboard conforms to TrendingArticlesResponseSchema
    const trendingRes = await request(httpServer).get('/api/knowledge/trending?limit=3').expect(200)
    const trending = TrendingArticlesResponseSchema.parse(trendingRes.body)
    expect(trending.source).toBe('database-fallback')
    expect(trending.items).toHaveLength(3)

    // 12. Logout IDOR defense: forged refresh secret for victim's sessionId does NOT revoke victim's active session
    const initialRefreshPair = extractCookiePair(setCookieHeader, KB_REFRESH_COOKIE_NAME)
    const initialRefreshValue = initialRefreshPair.slice(`${KB_REFRESH_COOKIE_NAME}=`.length)
    const victimSessionId = initialRefreshValue.split('.')[0] ?? ''
    expect(victimSessionId.length).toBeGreaterThan(10)

    await request(httpServer)
      .post('/api/auth/logout')
      .set('Cookie', `${KB_REFRESH_COOKIE_NAME}=${victimSessionId}.forgedSecretValue1234567890123456`)
      .expect(204)

    const stillActiveMeRes = await request(httpServer).get('/api/auth/me').set('Cookie', cookiePair).expect(200)
    expect(SessionProfileSchema.parse(stillActiveMeRes.body).email).toBe('newuser@example.com')

    // 13. Rotating refresh token succeeds once, and replaying the burnt refresh token triggers Reuse Detection (401 + revoked)
    const refreshRes = await request(httpServer).post('/api/auth/refresh').set('Cookie', initialRefreshPair).expect(200)
    expect(SessionProfileSchema.parse(refreshRes.body).id).toBe(profile.id)

    const rotatedAccessPair = extractCookiePair(refreshRes.headers['set-cookie'], KB_ACCESS_COOKIE_NAME)

    // Replaying the already-rotated initialRefreshPair must fail with 401 and revoke the whole session family
    await request(httpServer).post('/api/auth/refresh').set('Cookie', initialRefreshPair).expect(401)

    // Even the newly rotated access token from that family is now immediately rejected (revoked)
    const revokedMeRes = await request(httpServer).get('/api/auth/me').set('Cookie', rotatedAccessPair).expect(200)
    expect(SessionProfileSchema.parse(revokedMeRes.body).role).toBe('GUEST')
  })
})
