import { ForbiddenException, UnauthorizedException } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import { ROLES, SERVER_ANALYTICS_EVENTS } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import { PostHogService } from '../../../common/observability/posthog.service.js'
import { TelegramNotifierService } from '../../../common/observability/telegram-notifier.service.js'
import { appConfig } from '../../../config/app.config.js'
import { PrismaService } from '../../../prisma/prisma.service.js'
import { RedisService } from '../../../redis/redis.service.js'
import { TelemetryService } from '../../telemetry/telemetry.service.js'
import { AuthService, ROTATE_REFRESH_TOKEN_LUA_SCRIPT } from '../auth.service.js'

function createTestingModule(overrides?: {
  createVisitorSession?: ReturnType<typeof vi.fn>
  findVisitorSessionById?: ReturnType<typeof vi.fn>
  setVisitorSessionRefreshHash?: ReturnType<typeof vi.fn>
  rotateVisitorSessionRefreshHash?: ReturnType<typeof vi.fn>
  revokeVisitorSession?: ReturnType<typeof vi.fn>
  isDatabaseConnected?: ReturnType<typeof vi.fn>
  publishEvent?: ReturnType<typeof vi.fn>
  redis?: Partial<RedisService>
  posthog?: Partial<PostHogService>
  telegram?: Partial<TelegramNotifierService>
}) {
  const createVisitorSession =
    overrides?.createVisitorSession ??
    vi.fn(async (data: { id?: string; displayName: string; visitorType: string; role: string; expiresAt: Date }) => ({
      id: data.id ?? '550e8400-e29b-41d4-a716-446655440000',
      displayName: data.displayName,
      visitorType: data.visitorType,
      role: data.role,
      userAgent: null,
      refreshTokenHash: null,
      revokedAt: null,
      createdAt: new Date(),
      expiresAt: data.expiresAt,
    }))

  const publishEvent = overrides?.publishEvent ?? vi.fn(async () => undefined)

  return Test.createTestingModule({
    imports: [
      JwtModule.register({
        secret: appConfig.jwtSecret,
        signOptions: { algorithm: 'HS256', expiresIn: '15m' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    ],
    providers: [
      AuthService,
      {
        provide: PrismaService,
        useValue: {
          createVisitorSession,
          ...(overrides?.findVisitorSessionById ? { findVisitorSessionById: overrides.findVisitorSessionById } : {}),
          ...(overrides?.setVisitorSessionRefreshHash
            ? { setVisitorSessionRefreshHash: overrides.setVisitorSessionRefreshHash }
            : {}),
          ...(overrides?.rotateVisitorSessionRefreshHash
            ? { rotateVisitorSessionRefreshHash: overrides.rotateVisitorSessionRefreshHash }
            : {}),
          ...(overrides?.revokeVisitorSession ? { revokeVisitorSession: overrides.revokeVisitorSession } : {}),
          ...(overrides?.isDatabaseConnected ? { isDatabaseConnected: overrides.isDatabaseConnected } : {}),
        },
      },
      {
        provide: TelemetryService,
        useValue: { publishEvent },
      },
      ...(overrides?.redis ? [{ provide: RedisService, useValue: overrides.redis }] : []),
      ...(overrides?.posthog ? [{ provide: PostHogService, useValue: overrides.posthog }] : []),
      ...(overrides?.telegram ? [{ provide: TelegramNotifierService, useValue: overrides.telegram }] : []),
    ],
  }).compile()
}

describe('AuthService (NestJS DI + timing-safe passcode + JWT session)', () => {
  it('returns default GUEST profile when no token or invalid token is provided', async () => {
    const moduleRef = await createTestingModule()
    const authService = moduleRef.get(AuthService)

    expect(authService.getGuestProfile()).toEqual({
      id: null,
      displayName: null,
      visitorType: null,
      role: 'GUEST',
      expiresAt: null,
    })

    await expect(authService.resolveSessionFromToken(undefined)).resolves.toMatchObject({ role: 'GUEST', id: null })
    await expect(authService.resolveSessionFromToken('invalid.jwt.token')).resolves.toMatchObject({
      role: 'GUEST',
      id: null,
    })
  })

  it('issues USER pass on empty passcode and rejects wrong non-empty adminPasscode with 403 Forbidden', async () => {
    const createVisitorSession = vi.fn(
      async (data: { id?: string; displayName: string; visitorType: string; role: string; expiresAt: Date }) => ({
        id: data.id ?? '550e8400-e29b-41d4-a716-446655440000',
        displayName: data.displayName,
        visitorType: data.visitorType,
        role: data.role,
        userAgent: null,
        refreshTokenHash: null,
        revokedAt: null,
        createdAt: new Date(),
        expiresAt: data.expiresAt,
      }),
    )
    const publishEvent = vi.fn(async () => undefined)
    const moduleRef = await createTestingModule({ createVisitorSession, publishEvent })
    const authService = moduleRef.get(AuthService)

    // Wrong non-empty admin passcode must fail closed with 403 (no silent downgrade, no DB write)
    await expect(
      authService.issueGuestPass({
        displayName: 'Alex • Team Lead',
        visitorType: 'TEAM_LEAD',
        adminPasscode: 'wrong-len',
      }),
    ).rejects.toThrow(ForbiddenException)
    expect(createVisitorSession).not.toHaveBeenCalled()

    // Empty/omitted passcode issues standard USER pass
    const { profile, accessToken } = await authService.issueGuestPass({
      displayName: 'Alex • Team Lead',
      visitorType: 'TEAM_LEAD',
    })

    expect(profile.role).toBe('USER')
    expect(accessToken.split('.')).toHaveLength(3)
    expect(publishEvent).toHaveBeenCalledWith({
      type: 'GUEST_PASS_ISSUED',
      message: 'Guest Pass activated (Team Lead / Tech Lead)',
      actorRole: 'TEAM_LEAD',
    })

    const resolved = await authService.resolveSessionFromToken(accessToken)
    expect(resolved).toEqual(profile)
  })

  it('elevates role to ADMIN via timing-safe SHA-256 comparison when adminPasscode matches', async () => {
    const moduleRef = await createTestingModule()
    const authService = moduleRef.get(AuthService)

    const { profile, accessToken } = await authService.issueGuestPass({
      displayName: 'Stanislav • Owner',
      visitorType: 'FOUNDER',
      adminPasscode: appConfig.adminSecretPasscode,
    })

    expect(profile.role).toBe('ADMIN')
    const resolved = await authService.resolveSessionFromToken(accessToken)
    expect(resolved.role).toBe('ADMIN')
    expect(resolved.displayName).toBe('Stanislav • Owner')
  })

  it('atomically rotates refresh tokens via Redis Lua script and syncs rotated hash to Prisma', async () => {
    const sid = '550e8400-e29b-41d4-a716-446655440000'
    const activeSession = {
      id: sid,
      displayName: 'Alex • Team Lead',
      visitorType: 'TEAM_LEAD',
      role: ROLES.USER,
      userAgent: null,
      refreshTokenHash: 'initial-hash',
      revokedAt: null,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 3_600_000),
    }

    const findVisitorSessionById = vi.fn().mockResolvedValue(activeSession)
    const setVisitorSessionRefreshHash = vi.fn().mockResolvedValue(undefined)
    const evalLua = vi.fn().mockResolvedValue('OK')

    const moduleRef = await createTestingModule({
      findVisitorSessionById,
      setVisitorSessionRefreshHash,
      redis: {
        isReady: vi.fn().mockReturnValue(true),
        evalLua,
      },
    })
    const authService = moduleRef.get(AuthService)

    const rotated = await authService.refreshSession(`${sid}.valid-opaque-secret-token-with-32-chars-min`)
    expect(rotated.profile.id).toBe(sid)
    expect(rotated.accessToken.split('.')).toHaveLength(3)
    expect(rotated.refreshToken.startsWith(`${sid}.`)).toBe(true)
    expect(evalLua).toHaveBeenCalledWith(ROTATE_REFRESH_TOKEN_LUA_SCRIPT, expect.any(Array), expect.any(Array))
    expect(setVisitorSessionRefreshHash).toHaveBeenCalledTimes(1)
  })

  it('detects refresh token reuse, revokes entire session family, and fires Telegram + PostHog alerts', async () => {
    const sid = '550e8400-e29b-41d4-a716-446655440000'
    const activeSession = {
      id: sid,
      displayName: 'Alex • Team Lead',
      visitorType: 'TEAM_LEAD',
      role: ROLES.USER,
      userAgent: null,
      refreshTokenHash: 'active-hash',
      revokedAt: null,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 3_600_000),
    }

    const findVisitorSessionById = vi.fn().mockResolvedValue(activeSession)
    const revokeVisitorSession = vi.fn().mockResolvedValue(undefined)
    const captureForUser = vi.fn()
    const sendNotification = vi.fn().mockResolvedValue(undefined)
    const redisDel = vi.fn().mockResolvedValue(1)
    const redisSet = vi.fn().mockResolvedValue(true)

    const moduleRef = await createTestingModule({
      findVisitorSessionById,
      revokeVisitorSession,
      redis: {
        isReady: vi.fn().mockReturnValue(true),
        evalLua: vi.fn().mockResolvedValue('REUSE'),
        del: redisDel,
        set: redisSet,
      },
      posthog: { captureForUser },
      telegram: { sendNotification },
    })
    const authService = moduleRef.get(AuthService)

    await expect(authService.refreshSession(`${sid}.replayed-stolen-refresh-token-1234567890`)).rejects.toThrow(
      UnauthorizedException,
    )

    expect(revokeVisitorSession).toHaveBeenCalledWith(sid)
    expect(redisDel).toHaveBeenCalledTimes(1)
    expect(redisSet).toHaveBeenCalledTimes(1)
    expect(captureForUser).toHaveBeenCalledWith(sid, SERVER_ANALYTICS_EVENTS.refreshTokenReuseDetected, {
      sessionId: sid,
    })
    expect(sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'alerts',
        dedupKey: `refresh-reuse:${sid}`,
      }),
    )
  })

  it('enforces instant session revocation and fails closed for ADMIN when Redis is unavailable and DB throws', async () => {
    const findVisitorSessionById = vi.fn().mockRejectedValue(new Error('Neon connection timeout'))

    const moduleRef = await createTestingModule({
      findVisitorSessionById,
      redis: {
        isReady: vi.fn().mockReturnValue(false),
        get: vi.fn().mockResolvedValue(null),
        set: vi.fn().mockResolvedValue(false),
        del: vi.fn().mockResolvedValue(null),
      },
    })
    const authService = moduleRef.get(AuthService)

    const adminIssued = await authService.issueGuestPass({
      displayName: 'Stanislav • Owner',
      visitorType: 'FOUNDER',
      adminPasscode: appConfig.adminSecretPasscode,
    })

    // Fail-closed: ADMIN access token must downgrade to GUEST when Redis is down and DB lookup errors
    const resolvedAdmin = await authService.resolveSessionFromToken(adminIssued.accessToken)
    expect(resolvedAdmin.role).toBe(ROLES.GUEST)

    // Instant local/Redis revocation downgrades USER token immediately
    const userIssued = await authService.issueGuestPass({
      displayName: 'Alex • Team Lead',
      visitorType: 'TEAM_LEAD',
    })
    await authService.revokeSession(userIssued.profile.id ?? undefined)
    const resolvedRevoked = await authService.resolveSessionFromToken(userIssued.accessToken)
    expect(resolvedRevoked.role).toBe(ROLES.GUEST)
  })
})
