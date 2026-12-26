import type { NestExpressApplication } from '@nestjs/platform-express'
import { Test } from '@nestjs/testing'
import {
  AiPublicConfigResponseSchema,
  type AiStreamEvent,
  AiStreamEventSchema,
  KB_ACCESS_COOKIE_NAME,
  KB_AI_GUEST_COOKIE_NAME,
  KB_AI_GUEST_COOKIE_PATH,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_VALUE,
} from '@repo/shared-schemas'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

function parseSseEvents(rawBody: string): AiStreamEvent[] {
  const events: AiStreamEvent[] = []
  for (const line of rawBody.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('data:')) {
      continue
    }
    const jsonText = trimmed.slice(5).trim()
    if (!jsonText) {
      continue
    }
    events.push(AiStreamEventSchema.parse(JSON.parse(jsonText)))
  }
  return events
}

function findSetCookieHeader(headers: Record<string, unknown>, cookieName: string): string | undefined {
  const raw = headers['set-cookie']
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : []
  return list.find((entry): entry is string => typeof entry === 'string' && entry.startsWith(`${cookieName}=`))
}

describe('AI Gateway HTTP E2E (/api/ai/config & /api/ai/chat)', () => {
  let app: NestExpressApplication
  let demoAdminEmail = ''
  let demoAdminPassword = ''
  let lastVerificationOtp = ''

  beforeAll(async () => {
    vi.stubEnv('DATABASE_URL', '')
    vi.stubEnv('DIRECT_URL', '')
    vi.stubEnv('REDIS_URL', '')
    vi.stubEnv('GROQ_API_KEY', '')
    vi.stubEnv('OPENROUTER_API_KEY', '')
    vi.stubEnv('CLOUDFLARE_ACCOUNT_ID', '')
    vi.stubEnv('CLOUDFLARE_AI_TOKEN', '')
    vi.stubEnv('NVIDIA_NIM_API_KEY', '')
    vi.stubEnv('TURNSTILE_SECRET_KEY', '')
    vi.stubEnv('TELEMETRY_MS_PORT', '19402')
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

  it('validates config, CSRF, Zod limits, Tier 0 curated SSE + kb_ai_guest_id cookie, 3/day guest limit, 401 refresh & authenticated bonus', async () => {
    const server = app.getHttpServer()

    // 1. Public config endpoint
    const configRes = await request(server).get('/api/ai/config').expect(200)
    expect(configRes.headers['cache-control']).toBe('private, no-store')
    const config = AiPublicConfigResponseSchema.parse(configRes.body)
    expect(config.mode).toBe('local-fallback')
    expect(config.quota.role).toBe('GUEST')
    expect(config.quota.remainingToday).toBe(3)
    expect(config.providers.map((p) => p.id)).toEqual([
      'auto',
      'groq',
      'openrouter',
      'cloudflare',
      'nvidia-nim',
      'local-fallback',
    ])
    expect(config.providers.find((p) => p.id === 'nvidia-nim')?.available).toBe(false)
    expect(config.providers.find((p) => p.id === 'cloudflare')?.privacyNoteKey).toBe('providers.cloudflare.privacyNote')
    expect(config.providers.find((p) => p.id === 'nvidia-nim')?.privacyNoteKey).toBe('providers.nvidiaNim.privacyNote')

    // 2. CSRF protections (415 non-JSON, 403 disallowed Origin)
    await request(server).post('/api/ai/chat').set('Content-Type', 'text/plain').send('hello').expect(415)

    await request(server)
      .post('/api/ai/chat')
      .set('Origin', 'https://evil-attacker.example')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ message: 'hello world' })
      .expect(403)

    // 3. Zod validation + per-provider maxInputChars (groq = 450)
    await request(server).post('/api/ai/chat').send({ message: 'a' }).expect(400)
    const tooLongRes = await request(server)
      .post('/api/ai/chat')
      .send({ message: 'x'.repeat(451), provider: 'groq' })
      .expect(400)
    expect(tooLongRes.body.code).toBe('MESSAGE_TOO_LONG_FOR_PROVIDER')

    const orTooLongRes = await request(server)
      .post('/api/ai/chat')
      .send({ message: 'x'.repeat(601), provider: 'openrouter' })
      .expect(400)
    expect(orTooLongRes.body.code).toBe('MESSAGE_TOO_LONG_FOR_PROVIDER')

    const cfTooLongRes = await request(server)
      .post('/api/ai/chat')
      .send({ message: 'x'.repeat(501), provider: 'cloudflare' })
      .expect(400)
    expect(cfTooLongRes.body.code).toBe('MESSAGE_TOO_LONG_FOR_PROVIDER')

    const nvUnavailableRes = await request(server)
      .post('/api/ai/chat')
      .send({ message: 'Hello NVIDIA NIM', provider: 'nvidia-nim' })
      .expect(503)
    expect(nvUnavailableRes.body.code).toBe('PROVIDER_UNAVAILABLE')

    // 4. Stale expired access cookie + kb_has_refresh=1 returns 401 ACCESS_TOKEN_EXPIRED
    const expiredRes = await request(server)
      .get('/api/ai/config')
      .set('Cookie', `${KB_HAS_REFRESH_COOKIE_NAME}=${KB_HAS_REFRESH_COOKIE_VALUE}`)
      .expect(401)
    expect(expiredRes.body.code).toBe('ACCESS_TOKEN_EXPIRED')

    // 5. Tier 0 Curated Starter streams SSE, mints kb_ai_guest_id HttpOnly cookie (Path=/api/ai), and consumes 0 quota
    const curatedRes = await request(server)
      .post('/api/ai/chat')
      .send({
        message: 'Overview of stack',
        locale: 'en',
        provider: 'auto',
        starterId: 'stack_overview',
      })
      .expect(200)

    expect(curatedRes.headers['content-type']).toContain('text/event-stream')
    expect(curatedRes.headers['cache-control']).toBe('no-cache, no-transform')
    expect(curatedRes.headers['x-accel-buffering']).toBe('no')

    const guestSetCookie = findSetCookieHeader(curatedRes.headers as Record<string, unknown>, KB_AI_GUEST_COOKIE_NAME)
    expect(guestSetCookie).toBeDefined()
    expect(guestSetCookie).toContain('HttpOnly')
    expect(guestSetCookie).toContain(`Path=${KB_AI_GUEST_COOKIE_PATH}`)
    const guestCookiePair = guestSetCookie?.split(';')[0] ?? ''

    const curatedEvents = parseSseEvents(curatedRes.text)
    expect(curatedEvents[0]).toMatchObject({ type: 'meta', source: 'curated', cached: true, remainingToday: 3 })
    expect(curatedEvents.at(-1)).toMatchObject({ type: 'done', source: 'curated', remainingToday: 3 })

    // 6. Three live/fallback requests succeed for GUEST (3 -> 2 -> 1 -> 0); 4th returns 429 GUEST_DAILY_LIMIT_REACHED
    const r1 = await request(server)
      .post('/api/ai/chat')
      .set('Cookie', guestCookiePair)
      .send({ message: 'Explain NestJS ESM architecture', locale: 'en', provider: 'auto' })
      .expect(200)
    const r1Events = parseSseEvents(r1.text)
    expect(r1Events[0]).toMatchObject({ type: 'meta', provider: 'local-fallback', remainingToday: 2 })

    const r2 = await request(server)
      .post('/api/ai/chat')
      .set('Cookie', guestCookiePair)
      .send({ message: 'Tell me about Risesoft', locale: 'en', provider: 'auto' })
      .expect(200)
    expect(parseSseEvents(r2.text)[0]).toMatchObject({ type: 'meta', remainingToday: 1 })

    const r3 = await request(server)
      .post('/api/ai/chat')
      .set('Cookie', guestCookiePair)
      .send({ message: 'Explain NestJS ESM architecture', locale: 'en', provider: 'auto' })
      .expect(200)
    expect(parseSseEvents(r3.text)[0]).toMatchObject({ type: 'meta', remainingToday: 0 })

    const r4 = await request(server)
      .post('/api/ai/chat')
      .set('Cookie', guestCookiePair)
      .send({ message: 'One more question please', locale: 'en', provider: 'auto' })
      .expect(429)
    expect(r4.body.code).toBe('GUEST_DAILY_LIMIT_REACHED')
    expect(r4.headers['retry-after']).toBeTruthy()

    // 7. Authenticated USER gets +7 bonus carrying over the 3 guest requests (usedToday=3, remainingToday=7, dailyLimit=10)
    await request(server)
      .post('/api/auth/register')
      .send({ email: 'ai-e2e-user@example.com', password: 'StrongPassword123', locale: 'en' })
      .expect(200)
    expect(lastVerificationOtp).toMatch(/^\d{6}$/)

    const verifyRes = await request(server)
      .post('/api/auth/verify-email')
      .send({ email: 'ai-e2e-user@example.com', code: lastVerificationOtp })
      .expect(200)
    const userAccessCookie =
      findSetCookieHeader(verifyRes.headers as Record<string, unknown>, KB_ACCESS_COOKIE_NAME)?.split(';')[0] ?? ''

    const userConfigRes = await request(server)
      .get('/api/ai/config')
      .set('Cookie', `${userAccessCookie}; ${guestCookiePair}`)
      .expect(200)
    const userConfig = AiPublicConfigResponseSchema.parse(userConfigRes.body)
    expect(userConfig.quota.role).toBe('USER')
    expect(userConfig.quota.usedToday).toBe(3)
    expect(userConfig.quota.remainingToday).toBe(7)
    expect(userConfig.quota.dailyLimit).toBe(10)

    const userChatRes = await request(server)
      .post('/api/ai/chat')
      .set('Cookie', `${userAccessCookie}; ${guestCookiePair}`)
      .send({ message: 'Summarize Superscript Systems', locale: 'en', provider: 'auto' })
      .expect(200)
    expect(parseSseEvents(userChatRes.text)[0]).toMatchObject({ type: 'meta', remainingToday: 6, dailyLimit: 10 })

    // 8. Authenticated ADMIN login bypasses guest cap cleanly
    const loginRes = await request(server)
      .post('/api/auth/login')
      .send({ email: demoAdminEmail, password: demoAdminPassword })
      .expect(200)
    const adminAccessCookie =
      findSetCookieHeader(loginRes.headers as Record<string, unknown>, KB_ACCESS_COOKIE_NAME)?.split(';')[0] ?? ''

    const adminConfigRes = await request(server)
      .get('/api/ai/config')
      .set('Cookie', `${adminAccessCookie}; ${guestCookiePair}`)
      .expect(200)
    const adminConfig = AiPublicConfigResponseSchema.parse(adminConfigRes.body)
    expect(adminConfig.quota.role).toBe('ADMIN')
    expect(adminConfig.quota.dailyLimit).toBe(50)
    expect(adminConfig.quota.remainingToday).toBe(50)

    const adminChatRes = await request(server)
      .post('/api/ai/chat')
      .set('Cookie', `${adminAccessCookie}; ${guestCookiePair}`)
      .send({ message: 'Summarize Superscript Systems', locale: 'en', provider: 'auto' })
      .expect(200)
    expect(parseSseEvents(adminChatRes.text)[0]).toMatchObject({ type: 'meta', remainingToday: 49, dailyLimit: 50 })
  })
})
