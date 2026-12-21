import { ForbiddenException, UnauthorizedException } from '@nestjs/common'
import { JwtModule, JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import { EXPLORATION_MILESTONES, EXPLORATION_STEPS, ROLES, SERVER_ANALYTICS_EVENTS } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import { PostHogService } from '../../../common/observability/posthog.service.js'
import { TelegramNotifierService } from '../../../common/observability/telegram-notifier.service.js'
import { hashPassword } from '../../../common/utils/password.util.js'
import { appConfig } from '../../../config/app.config.js'
import type { SendPasswordResetEmailInput, SendVerificationEmailInput } from '../../../mail/mail.constants.js'
import { MailService } from '../../../mail/mail.service.js'
import { MAX_OTP_ATTEMPTS, PrismaService } from '../../../prisma/prisma.service.js'
import { RedisService } from '../../../redis/redis.service.js'
import { TelemetryService } from '../../telemetry/telemetry.service.js'
import { AuthService, ROTATE_REFRESH_TOKEN_LUA_SCRIPT } from '../auth.service.js'

async function createAuthHarness(overrides?: {
  prisma?: PrismaService | Partial<PrismaService>
  mail?: Partial<MailService>
  redis?: Partial<RedisService>
  posthog?: Partial<PostHogService>
  telegram?: Partial<TelegramNotifierService>
  publishEvent?: ReturnType<typeof vi.fn>
}) {
  const prisma = overrides?.prisma ?? new PrismaService()
  const publishEvent = overrides?.publishEvent ?? vi.fn(async () => undefined)
  const sendVerificationEmail = vi.fn(async (_input: SendVerificationEmailInput) => ({
    delivered: true,
    provider: 'console' as const,
  }))
  const sendPasswordResetEmail = vi.fn(async (_input: SendPasswordResetEmailInput) => ({
    delivered: true,
    provider: 'console' as const,
  }))
  const mail = overrides?.mail ?? { sendVerificationEmail, sendPasswordResetEmail }

  const moduleRef = await Test.createTestingModule({
    imports: [
      JwtModule.register({
        secret: appConfig.jwtSecret,
        signOptions: { algorithm: 'HS256', expiresIn: '15m' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    ],
    providers: [
      AuthService,
      { provide: PrismaService, useValue: prisma },
      { provide: TelemetryService, useValue: { publishEvent } },
      { provide: MailService, useValue: mail },
      ...(overrides?.redis ? [{ provide: RedisService, useValue: overrides.redis }] : []),
      ...(overrides?.posthog ? [{ provide: PostHogService, useValue: overrides.posthog }] : []),
      ...(overrides?.telegram ? [{ provide: TelegramNotifierService, useValue: overrides.telegram }] : []),
    ],
  }).compile()

  return {
    authService: moduleRef.get(AuthService),
    jwtService: moduleRef.get(JwtService),
    prisma,
    publishEvent,
    sendVerificationEmail,
    sendPasswordResetEmail,
  }
}

describe('AuthService (Email+Password, Strict Verification, Reset Password, Zero-SQL Revocation)', () => {
  it('returns default GUEST profile when no token or invalid token is provided', async () => {
    const { authService } = await createAuthHarness()

    expect(authService.getGuestProfile()).toMatchObject({
      id: null,
      displayName: null,
      email: null,
      role: 'GUEST',
      expiresAt: null,
    })

    await expect(authService.resolveSessionFromToken(undefined)).resolves.toMatchObject({ role: 'GUEST', id: null })
    await expect(authService.resolveSessionFromToken('invalid.jwt.token')).resolves.toMatchObject({
      role: 'GUEST',
      id: null,
    })
  })

  it('registers with neutral response, blocks unverified login (403), verifies via 6-digit OTP, and excludes email from JWT', async () => {
    const captureForUser = vi.fn()
    const captureAnonymous = vi.fn()
    const sendNotification = vi.fn().mockResolvedValue(undefined)
    const { authService, jwtService, prisma, sendVerificationEmail } = await createAuthHarness({
      posthog: { captureForUser, captureAnonymous },
      telegram: { sendNotification },
    })

    const regResponse = await authService.register({
      email: 'reader@example.com',
      password: 'Password123',
      locale: 'ru',
      onboarding: {
        startedAt: new Date().toISOString(),
        source: 'pre_signup_merge',
        steps: [{ stepKey: EXPLORATION_STEPS.CMD_K }],
      },
    })

    expect(regResponse.ok).toBe(true)
    expect(regResponse.requiresEmailVerification).toBe(true)
    expect(sendVerificationEmail).toHaveBeenCalledTimes(1)

    const mailCall = sendVerificationEmail.mock.calls[0]?.[0]
    expect(mailCall?.to).toBe('reader@example.com')
    expect(mailCall?.locale).toBe('ru')
    expect(mailCall?.otpCode).toMatch(/^\d{6}$/)
    expect(mailCall?.verifyUrl).toContain('/ru/auth/verify-email?token=')

    // Unverified account must NOT be able to sign in (strict verification gate)
    await expect(authService.login({ email: 'reader@example.com', password: 'Password123' })).rejects.toThrow(
      ForbiddenException,
    )

    // Wrong password on unknown email fails cleanly with 401
    await expect(authService.login({ email: 'nobody@example.com', password: 'Password123' })).rejects.toThrow(
      UnauthorizedException,
    )

    // Verify via 6-digit OTP auto-logs in, updates lastLoginAt, merges ACCOUNT_AUTH step
    const verified = await authService.verifyEmail({
      email: 'reader@example.com',
      code: mailCall?.otpCode ?? '000000',
    })

    expect(verified.profile.role).toBe(ROLES.USER)
    expect(verified.profile.email).toBe('reader@example.com')
    expect(verified.profile.displayName).toBe('reader')
    expect(verified.profile.emailVerifiedAt).not.toBeNull()
    expect(verified.profile.onboarding?.steps[EXPLORATION_STEPS.CMD_K]).toBeTruthy()
    expect(verified.profile.onboarding?.steps[EXPLORATION_STEPS.ACCOUNT_AUTH]).toBeTruthy()

    // Verify JWT contains `sub` + `sid` and NEVER includes `email` PII
    const decoded = jwtService.verify<Record<string, unknown>>(verified.accessToken)
    expect(decoded.sub).toBe(verified.profile.id)
    expect(decoded.sid).toMatch(/^[0-9a-f-]{36}$/i)
    expect(decoded.email).toBeUndefined()

    // Confirm `lastLoginAt` was stamped on verify-email auto-login and Telegram/PostHog notified
    const storedUser = await (prisma as PrismaService).findUserByEmail('reader@example.com')
    expect(storedUser?.lastLoginAt).not.toBeNull()
    expect(sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'visitors',
        silent: true,
        dedupKey: `new-account:${storedUser?.id ?? ''}`,
        html: expect.stringContaining('Method: <code>email</code>'),
      }),
    )
    expect(captureForUser).toHaveBeenCalledWith(storedUser?.id, SERVER_ANALYTICS_EVENTS.userEmailVerified, {
      role: ROLES.USER,
      method: 'email',
    })

    // Duplicate registration of verified email returns neutral response without re-sending email
    const dupResponse = await authService.register({
      email: 'reader@example.com',
      password: 'AnotherPassword123',
    })
    expect(dupResponse.ok).toBe(true)
    expect(sendVerificationEmail).toHaveBeenCalledTimes(1)

    // Reusing the same OTP fails (single-use CAS)
    await expect(
      authService.verifyEmail({ email: 'reader@example.com', code: mailCall?.otpCode ?? '000000' }),
    ).rejects.toThrow(UnauthorizedException)
  })

  it('locks out verification OTP after 5 failed attempts and supports URL token verification', async () => {
    const { authService, sendVerificationEmail } = await createAuthHarness()

    await authService.register({ email: 'otp-lock@example.com', password: 'Password123' })
    const firstCall = sendVerificationEmail.mock.calls[0]?.[0]
    expect(firstCall).toBeDefined()
    if (!firstCall) return
    const wrongCode = firstCall.otpCode === '111111' ? '222222' : '111111'

    for (let i = 0; i < MAX_OTP_ATTEMPTS; i += 1) {
      await expect(authService.verifyEmail({ email: 'otp-lock@example.com', code: wrongCode })).rejects.toThrow(
        UnauthorizedException,
      )
    }

    // Even the real code is now rejected because the token was auto-invalidated at attempt 5
    await expect(authService.verifyEmail({ email: 'otp-lock@example.com', code: firstCall.otpCode })).rejects.toThrow(
      UnauthorizedException,
    )

    // Resending issues a fresh active token (the locked token is already consumed)
    await authService.resendVerification({ email: 'otp-lock@example.com', locale: 'en' })
    expect(sendVerificationEmail).toHaveBeenCalledTimes(2)
    const secondCall = sendVerificationEmail.mock.calls[1]?.[0]
    expect(secondCall).toBeDefined()
    const rawToken = new URL(secondCall?.verifyUrl ?? '').searchParams.get('token') ?? ''

    const verified = await authService.verifyEmail({ token: rawToken })
    expect(verified.profile.email).toBe('otp-lock@example.com')
  })

  it('authenticates ADMIN users via scrypt, fires Telegram #alerts, and revokes all sessions on reset-password', async () => {
    const captureForUser = vi.fn()
    const sendNotification = vi.fn().mockResolvedValue(undefined)
    const redisSet = vi.fn().mockResolvedValue(true)
    const redisDel = vi.fn().mockResolvedValue(1)
    const redisStore = new Map<string, string>()

    const { authService, prisma, sendPasswordResetEmail } = await createAuthHarness({
      posthog: { captureForUser },
      telegram: { sendNotification },
      redis: {
        isReady: vi.fn().mockReturnValue(true),
        get: vi.fn(async (key: string) => redisStore.get(key) ?? null),
        set: vi.fn(async (key: string, value: string) => {
          redisStore.set(key, value)
          redisSet(key, value)
          return true
        }),
        del: vi.fn(async (key: string) => {
          redisStore.delete(key)
          redisDel(key)
          return 1
        }),
      },
    })

    const adminHash = await hashPassword('StrongAdminPass2026')
    await (prisma as PrismaService).createUser({
      email: 'owner@workfolio.dev',
      passwordHash: adminHash,
      firstName: 'Stanislav',
      role: ROLES.ADMIN,
      emailVerifiedAt: new Date(),
    })

    const adminSessionA = await authService.login({
      email: 'owner@workfolio.dev',
      password: 'StrongAdminPass2026',
    })
    const adminSessionB = await authService.login({
      email: 'owner@workfolio.dev',
      password: 'StrongAdminPass2026',
    })

    expect(adminSessionA.profile.role).toBe(ROLES.ADMIN)
    expect(captureForUser).toHaveBeenCalledWith(
      adminSessionA.profile.id,
      SERVER_ANALYTICS_EVENTS.adminLoginSucceeded,
      {},
    )
    expect(sendNotification).not.toHaveBeenCalled()

    // Forgot password sends localized reset URL; unknown emails get identical neutral response
    await authService.forgotPassword({ email: 'unknown@example.com' })
    expect(sendPasswordResetEmail).not.toHaveBeenCalled()

    await authService.forgotPassword({ email: 'owner@workfolio.dev', locale: 'uk' })
    expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1)
    const resetCall = sendPasswordResetEmail.mock.calls[0]?.[0]
    expect(resetCall?.resetUrl).toContain('/ua/auth/reset-password?token=')
    const resetToken = new URL(resetCall?.resetUrl ?? '').searchParams.get('token') ?? ''

    // Resetting password invalidates ALL existing sessions immediately (zero-SQL via Redis)
    const resetResult = await authService.resetPassword({
      token: resetToken,
      newPassword: 'UpdatedAdminPass2026',
    })
    expect(resetResult.ok).toBe(true)

    expect((await authService.resolveSessionFromToken(adminSessionA.accessToken)).role).toBe(ROLES.GUEST)
    expect((await authService.resolveSessionFromToken(adminSessionB.accessToken)).role).toBe(ROLES.GUEST)

    // Old password rejected, new password succeeds immediately (even within the same second!)
    await expect(authService.login({ email: 'owner@workfolio.dev', password: 'StrongAdminPass2026' })).rejects.toThrow(
      UnauthorizedException,
    )

    const freshSession = await authService.login({
      email: 'owner@workfolio.dev',
      password: 'UpdatedAdminPass2026',
    })
    expect((await authService.resolveSessionFromToken(freshSession.accessToken)).role).toBe(ROLES.ADMIN)
  })

  it('atomically rotates refresh tokens via Redis Lua, syncs DB hash, and detects token reuse', async () => {
    const prisma = new PrismaService()
    const user = await prisma.createUser({
      email: 'rotate@example.com',
      passwordHash: await hashPassword('Password123'),
      role: ROLES.USER,
      emailVerifiedAt: new Date(),
    })

    const evalLua = vi.fn().mockResolvedValue('OK')
    const captureForUser = vi.fn()
    const sendNotification = vi.fn().mockResolvedValue(undefined)
    const rotateSpy = vi.spyOn(prisma, 'rotateAuthSessionRefreshHash')

    const { authService } = await createAuthHarness({
      prisma,
      redis: {
        isReady: vi.fn().mockReturnValue(true),
        get: vi.fn().mockResolvedValue(null),
        set: vi.fn().mockResolvedValue(true),
        del: vi.fn().mockResolvedValue(1),
        evalLua,
      },
      posthog: { captureForUser },
      telegram: { sendNotification },
    })

    const issued = await authService.login({ email: 'rotate@example.com', password: 'Password123' })
    const rotated = await authService.refreshSession(issued.refreshToken)

    expect(rotated.profile.id).toBe(user.id)
    expect(rotateSpy).toHaveBeenCalledTimes(1)
    expect(evalLua).toHaveBeenCalledWith(ROTATE_REFRESH_TOKEN_LUA_SCRIPT, expect.any(Array), expect.any(Array))
    expect(rotateSpy.mock.invocationCallOrder[0]).toBeLessThan(
      evalLua.mock.invocationCallOrder[0] ?? Number.MAX_SAFE_INTEGER,
    )

    // Simulated DB CAS error must NOT touch Redis or trigger false reuse detection
    rotateSpy.mockRejectedValueOnce(new Error('DB transient failure'))
    await expect(authService.refreshSession(rotated.refreshToken)).rejects.toThrow('DB transient failure')
    expect(evalLua).toHaveBeenCalledTimes(1)
    expect(sendNotification).not.toHaveBeenCalled()

    // Replaying an already-used token triggers Reuse Detection & alerts
    await expect(authService.refreshSession(issued.refreshToken)).rejects.toThrow(UnauthorizedException)
    expect(captureForUser).toHaveBeenCalledWith(
      user.id,
      SERVER_ANALYTICS_EVENTS.refreshTokenReuseDetected,
      expect.objectContaining({ sessionId: expect.any(String) }),
    )
    expect(sendNotification).toHaveBeenCalledWith(expect.objectContaining({ topic: 'alerts' }))
  })

  it('fails closed for ADMIN when Redis is unavailable and DB lookup throws, and tracks onboarding completion once', async () => {
    const captureForUser = vi.fn()
    const prisma = new PrismaService()
    const admin = await prisma.createUser({
      email: 'failclosed@workfolio.dev',
      passwordHash: await hashPassword('AdminPassword123'),
      role: ROLES.ADMIN,
      emailVerifiedAt: new Date(),
    })

    const { authService } = await createAuthHarness({
      prisma,
      posthog: { captureForUser },
      redis: {
        isReady: vi.fn().mockReturnValue(false),
        get: vi.fn().mockResolvedValue(null),
        set: vi.fn().mockResolvedValue(false),
        del: vi.fn().mockResolvedValue(null),
      },
    })

    const adminIssued = await authService.login({
      email: 'failclosed@workfolio.dev',
      password: 'AdminPassword123',
    })

    // Complete all 6 milestones -> emits onboardingCompleted once
    const completed = await authService.syncUserOnboarding(admin.id, {
      source: 'web',
      steps: EXPLORATION_MILESTONES.map((stepKey) => ({ stepKey })),
    })
    expect(completed.completedAt).not.toBeNull()
    expect(captureForUser).toHaveBeenCalledWith(admin.id, SERVER_ANALYTICS_EVENTS.onboardingCompleted, {
      trigger: 'sync',
    })

    // Simulate DB outage while Redis is down -> ADMIN token must downgrade to GUEST (fail-closed)
    vi.spyOn(prisma, 'findAuthSessionById').mockRejectedValueOnce(new Error('Neon connection timeout'))
    const downgraded = await authService.resolveSessionFromToken(adminIssued.accessToken)
    expect(downgraded.role).toBe(ROLES.GUEST)
  })

  it('prevents unauthenticated logout IDOR by requiring verified JWT or timing-safe refresh hash', async () => {
    const prisma = new PrismaService()
    const redisStore = new Map<string, string>()

    const { authService, jwtService } = await createAuthHarness({
      prisma,
      redis: {
        isReady: vi.fn().mockReturnValue(true),
        get: vi.fn(async (key: string) => redisStore.get(key) ?? null),
        set: vi.fn(async (key: string, value: string) => {
          redisStore.set(key, value)
          return true
        }),
        del: vi.fn(async (key: string) => {
          redisStore.delete(key)
          return 1
        }),
      },
    })

    const victim = await prisma.createUser({
      email: 'victim@example.com',
      passwordHash: await hashPassword('Password123'),
      role: ROLES.USER,
      emailVerifiedAt: new Date(),
    })
    const caller = await prisma.createUser({
      email: 'caller@example.com',
      passwordHash: await hashPassword('Password123'),
      role: ROLES.USER,
      emailVerifiedAt: new Date(),
    })

    const victimSession = await authService.login({ email: 'victim@example.com', password: 'Password123' })
    const callerSession = await authService.login({ email: 'caller@example.com', password: 'Password123' })
    const victimSessionId = victimSession.refreshToken.split('.')[0] ?? ''
    const forgedRefreshToken = `${victimSessionId}.forged-secret-token-value-1234567890`

    // 1. Forged refresh token without access token must NOT revoke victim's session
    await expect(authService.logout(undefined, forgedRefreshToken)).resolves.toBe(false)
    expect((await authService.resolveSessionFromToken(victimSession.accessToken)).id).toBe(victim.id)

    // 2. Tampered access token + forged refresh token must NOT revoke victim's session
    await expect(authService.logout('tampered.jwt.token', forgedRefreshToken)).resolves.toBe(false)
    expect((await authService.resolveSessionFromToken(victimSession.accessToken)).id).toBe(victim.id)

    // 3. Valid (even expired) access token takes precedence and revokes ONLY caller's session, never victim's
    const callerDecoded = jwtService.verify<{ sub: string; sid: string; role: string; displayName: string | null }>(
      callerSession.accessToken,
    )
    const expiredCallerJwt = jwtService.sign(
      {
        jti: '22222222-2222-4222-8222-222222222222',
        sub: callerDecoded.sub,
        sid: callerDecoded.sid,
        displayName: callerDecoded.displayName,
        role: callerDecoded.role,
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      },
      { expiresIn: -60 },
    )
    await expect(authService.logout(expiredCallerJwt, forgedRefreshToken)).resolves.toBe(true)
    expect((await authService.resolveSessionFromToken(callerSession.accessToken)).role).toBe(ROLES.GUEST)
    expect((await authService.resolveSessionFromToken(victimSession.accessToken)).id).toBe(victim.id)

    // 4. Genuine refresh token without access token revokes via Redis active hash, and DB fallback also works when Redis misses
    await expect(authService.logout(undefined, victimSession.refreshToken)).resolves.toBe(true)
    expect((await authService.resolveSessionFromToken(victimSession.accessToken)).role).toBe(ROLES.GUEST)

    const dbOnlySession = await authService.login({ email: 'caller@example.com', password: 'Password123' })
    redisStore.clear()
    await expect(authService.logout(undefined, dbOnlySession.refreshToken)).resolves.toBe(true)
    expect((await authService.resolveSessionFromToken(dbOnlySession.accessToken)).role).toBe(ROLES.GUEST)
    expect(caller.id).toBeTruthy()
  })

  it('handles P2002 register race neutrally and keeps async mail failures non-blocking (P1-1 & P2-7)', async () => {
    const prisma = new PrismaService()
    vi.spyOn(prisma, 'createUser').mockRejectedValueOnce({ code: 'P2002', message: 'Unique constraint failed' })

    const sendVerificationEmail = vi.fn().mockRejectedValue(new Error('Brevo 502'))
    const sendPasswordResetEmail = vi.fn().mockResolvedValue({ delivered: true, provider: 'brevo' })
    const redisCooldowns = new Set<string>()
    const setIfNotExists = vi.fn(async (key: string) => {
      if (redisCooldowns.has(key)) {
        return false
      }
      redisCooldowns.add(key)
      return true
    })

    const { authService } = await createAuthHarness({
      prisma,
      mail: { sendVerificationEmail, sendPasswordResetEmail },
      redis: {
        isReady: vi.fn().mockReturnValue(true),
        get: vi.fn().mockResolvedValue(null),
        set: vi.fn().mockResolvedValue(true),
        del: vi.fn().mockResolvedValue(1),
        setIfNotExists,
      },
    })

    // Concurrent P2002 race returns standard neutral 200/201 shape instead of HTTP 500
    const raced = await authService.register({ email: 'race@example.com', password: 'Password123' })
    expect(raced.ok).toBe(true)
    expect(raced.requiresEmailVerification).toBe(true)

    // Verified user forgotPassword burst: async mail rejection does not break response, and Redis NX cooldown blocks parallel burst
    await prisma.createUser({
      email: 'burst@example.com',
      passwordHash: await hashPassword('Password123'),
      role: ROLES.USER,
      emailVerifiedAt: new Date(),
    })

    const burstResults = await Promise.all([
      authService.forgotPassword({ email: 'burst@example.com' }),
      authService.forgotPassword({ email: 'burst@example.com' }),
      authService.forgotPassword({ email: 'burst@example.com' }),
    ])
    expect(burstResults.every((r) => r.ok)).toBe(true)
    expect(sendPasswordResetEmail).toHaveBeenCalledTimes(1)

    // Async mail failure on unverified user verification does not reject register()
    const failedMailReg = await authService.register({ email: 'async-mail-fail@example.com', password: 'Password123' })
    expect(failedMailReg.ok).toBe(true)
    expect(sendVerificationEmail).toHaveBeenCalledTimes(1)
  })

  it('prevents concurrent OTP burst bypass past 5 attempts and allows valid OTP on the 5th attempt (P1-2)', async () => {
    const { authService, sendVerificationEmail } = await createAuthHarness()

    await authService.register({ email: 'burst-otp@example.com', password: 'Password123' })
    const firstOtp = sendVerificationEmail.mock.calls[0]?.[0]?.otpCode ?? ''
    const wrongCode = firstOtp === '000000' ? '999999' : '000000'

    const burstOutcomes = await Promise.allSettled(
      Array.from({ length: 4 }, () => authService.verifyEmail({ email: 'burst-otp@example.com', code: wrongCode })),
    )
    expect(burstOutcomes.every((res) => res.status === 'rejected')).toBe(true)

    // 5th attempt with the real OTP still succeeds when claimed atomically
    const fifthSuccess = await authService.verifyEmail({ email: 'burst-otp@example.com', code: firstOtp })
    expect(fifthSuccess.profile.email).toBe('burst-otp@example.com')

    // Token is now consumed so even an extra concurrent attempt fails
    await expect(authService.verifyEmail({ email: 'burst-otp@example.com', code: firstOtp })).rejects.toThrow(
      UnauthorizedException,
    )
  })

  it('revokes tokens issued at or before revokedBeforeMs with 1ms precision while keeping subsequent sessions valid (P1-3)', async () => {
    const prisma = new PrismaService()
    const redisStore = new Map<string, string>()

    const { authService } = await createAuthHarness({
      prisma,
      redis: {
        isReady: vi.fn().mockReturnValue(true),
        get: vi.fn(async (key: string) => redisStore.get(key) ?? null),
        set: vi.fn(async (key: string, value: string) => {
          redisStore.set(key, value)
          return true
        }),
        del: vi.fn(async (key: string) => {
          redisStore.delete(key)
          return 1
        }),
      },
    })

    const user = await prisma.createUser({
      email: 'ms-revoke@example.com',
      passwordHash: await hashPassword('Password123'),
      role: ROLES.USER,
      emailVerifiedAt: new Date(),
    })

    const beforeSession = await authService.login({ email: 'ms-revoke@example.com', password: 'Password123' })
    await authService.revokeAllUserSessions(user.id)
    expect((await authService.resolveSessionFromToken(beforeSession.accessToken)).role).toBe(ROLES.GUEST)

    // Subsequent login happens milliseconds later in the same second and MUST stay active
    const afterSession = await authService.login({ email: 'ms-revoke@example.com', password: 'Password123' })
    expect((await authService.resolveSessionFromToken(afterSession.accessToken)).role).toBe(ROLES.USER)
  })
})
