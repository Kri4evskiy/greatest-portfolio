import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { ForbiddenException, Inject, Injectable, Logger, Optional, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import {
  type GuestPassFormInput,
  type JwtSessionPayload,
  JwtSessionPayloadSchema,
  KB_ACCESS_COOKIE_MAX_AGE_MS,
  KB_ACCESS_COOKIE_NAME,
  KB_ACCESS_TOKEN_TTL_SECONDS,
  KB_COOKIE_MAX_AGE_MS,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_MAX_AGE_MS,
  KB_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_PATH,
  type Role,
  SERVER_ANALYTICS_EVENTS,
  type SessionProfile,
  VISITOR_ROLE_LABELS,
} from '@repo/shared-schemas'
import { PostHogService } from '../../common/observability/posthog.service.js'
import { escapeTelegramHtml, TelegramNotifierService } from '../../common/observability/telegram-notifier.service.js'
import { appConfig } from '../../config/app.config.js'
import { PrismaService, type StoredVisitorSession } from '../../prisma/prisma.service.js'
import { RedisService } from '../../redis/redis.service.js'
import { TelemetryService } from '../telemetry/telemetry.service.js'

export {
  type JwtSessionPayload,
  KB_ACCESS_COOKIE_MAX_AGE_MS,
  KB_ACCESS_COOKIE_NAME,
  KB_ACCESS_TOKEN_TTL_SECONDS,
  KB_COOKIE_MAX_AGE_MS,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_MAX_AGE_MS,
  KB_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_PATH,
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_LOCAL_REVOKED_SESSIONS = 2_000
const MAX_LOCAL_USED_REFRESH_HASHES = 2_000

/**
 * Atomic Refresh Token Rotation + Reuse Detection Lua script.
 *
 * KEYS[1] = active refresh hash key (`auth:rt:<sid>`)
 * KEYS[2] = previously-used hash key (`auth:rt:used:<sid>:<presentedHash>`)
 * KEYS[3] = revoked session marker (`auth:revoked:<sid>`)
 * ARGV[1] = presentedHash (SHA-256 hex)
 * ARGV[2] = nextHash (SHA-256 hex)
 * ARGV[3] = remainingSessionTtlSeconds
 * ARGV[4] = accessTtlSeconds (900)
 *
 * Returns: 'OK' | 'REUSE' | 'REVOKED' | 'MISSING' | 'MISMATCH'
 */
export const ROTATE_REFRESH_TOKEN_LUA_SCRIPT = `
local activeKey = KEYS[1]
local usedKey = KEYS[2]
local revokedKey = KEYS[3]
local presentedHash = ARGV[1]
local nextHash = ARGV[2]
local sessionTtl = tonumber(ARGV[3])
local accessTtl = tonumber(ARGV[4])

if redis.call('EXISTS', revokedKey) == 1 then
  return 'REVOKED'
end

if redis.call('EXISTS', usedKey) == 1 then
  redis.call('DEL', activeKey)
  redis.call('SET', revokedKey, '1', 'EX', accessTtl)
  return 'REUSE'
end

local currentHash = redis.call('GET', activeKey)
if not currentHash then
  return 'MISSING'
end

if currentHash ~= presentedHash then
  return 'MISMATCH'
end

redis.call('SET', activeKey, nextHash, 'EX', sessionTtl)
redis.call('SET', usedKey, '1', 'EX', sessionTtl)
return 'OK'
`.trim()

export interface IssuedAuthSession {
  profile: SessionProfile
  accessToken: string
  refreshToken: string
  sessionMaxAgeMs: number
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function buildActiveRefreshKey(sessionId: string): string {
  return `auth:rt:${sessionId}`
}

function buildUsedRefreshKey(sessionId: string, tokenHash: string): string {
  return `auth:rt:used:${sessionId}:${tokenHash}`
}

function buildRevokedSessionKey(sessionId: string): string {
  return `auth:revoked:${sessionId}`
}

function parseOpaqueRefreshToken(token: string | undefined): { sessionId: string; tokenHash: string } | null {
  if (!token) {
    return null
  }
  const dotIndex = token.indexOf('.')
  if (dotIndex <= 0 || dotIndex === token.length - 1) {
    return null
  }
  const sessionId = token.slice(0, dotIndex)
  const secretPart = token.slice(dotIndex + 1)
  if (!UUID_REGEX.test(sessionId) || secretPart.length < 24 || secretPart.length > 128) {
    return null
  }
  return {
    sessionId,
    tokenHash: sha256Hex(token),
  }
}

function toSessionProfile(session: StoredVisitorSession): SessionProfile {
  return {
    id: session.id,
    displayName: session.displayName,
    visitorType: session.visitorType,
    role: session.role,
    expiresAt: session.expiresAt.toISOString(),
  }
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)
  // Bounded local fallback stores when Redis is not configured or temporarily unreachable
  private readonly localRevokedSessions = new Map<string, number>()
  private readonly localUsedRefreshHashes = new Set<string>()

  constructor(
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
    @Optional() @Inject(PostHogService) private readonly posthog?: PostHogService,
    @Optional() @Inject(TelegramNotifierService) private readonly telegram?: TelegramNotifierService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {}

  private isPasscodeMatch(candidate: string, expected: string): boolean {
    const candidateDigest = createHash('sha256').update(candidate).digest()
    const expectedDigest = createHash('sha256').update(expected).digest()
    return timingSafeEqual(candidateDigest, expectedDigest)
  }

  private generateRefreshTokenPair(sessionId: string): { refreshToken: string; refreshTokenHash: string } {
    const secret = randomBytes(32).toString('base64url')
    const refreshToken = `${sessionId}.${secret}`
    return {
      refreshToken,
      refreshTokenHash: sha256Hex(refreshToken),
    }
  }

  private async signAccessToken(session: StoredVisitorSession): Promise<string> {
    const payload: JwtSessionPayload = {
      jti: randomUUID(),
      sub: session.id,
      displayName: session.displayName,
      visitorType: session.visitorType,
      role: session.role,
      expiresAt: session.expiresAt.toISOString(),
    }

    return this.jwtService.signAsync(payload, {
      algorithm: 'HS256',
      expiresIn: KB_ACCESS_TOKEN_TTL_SECONDS,
    })
  }

  private rememberLocalRevocation(sessionId: string): void {
    const now = Date.now()
    if (this.localRevokedSessions.size >= MAX_LOCAL_REVOKED_SESSIONS) {
      for (const [id, expiresAt] of this.localRevokedSessions) {
        if (expiresAt <= now) {
          this.localRevokedSessions.delete(id)
        }
      }
      if (this.localRevokedSessions.size >= MAX_LOCAL_REVOKED_SESSIONS) {
        const oldest = this.localRevokedSessions.keys().next().value
        if (oldest !== undefined) {
          this.localRevokedSessions.delete(oldest)
        }
      }
    }
    this.localRevokedSessions.set(sessionId, now + KB_ACCESS_COOKIE_MAX_AGE_MS)
  }

  private rememberLocalUsedRefreshHash(sessionId: string, tokenHash: string): void {
    const key = `${sessionId}:${tokenHash}`
    if (this.localUsedRefreshHashes.size >= MAX_LOCAL_USED_REFRESH_HASHES) {
      const oldest = this.localUsedRefreshHashes.values().next().value
      if (oldest !== undefined) {
        this.localUsedRefreshHashes.delete(oldest)
      }
    }
    this.localUsedRefreshHashes.add(key)
  }

  private isLocallyRevoked(sessionId: string): boolean {
    const expiresAt = this.localRevokedSessions.get(sessionId)
    if (expiresAt === undefined) {
      return false
    }
    if (expiresAt <= Date.now()) {
      this.localRevokedSessions.delete(sessionId)
      return false
    }
    return true
  }

  private async isSessionRevoked(sessionId: string, role: Role): Promise<boolean> {
    if (this.isLocallyRevoked(sessionId)) {
      return true
    }

    if (this.redis?.isReady()) {
      const revokedFlag = await this.redis.get(buildRevokedSessionKey(sessionId))
      return revokedFlag !== null
    }

    // Fallback path when Redis is unavailable: verify VisitorSession in Prisma/In-Memory.
    // ADMIN sessions enforce strict fail-closed if database verification fails.
    if (typeof this.prisma.findVisitorSessionById === 'function') {
      try {
        const session = await this.prisma.findVisitorSessionById(sessionId)
        if (session) {
          return session.revokedAt !== null || session.expiresAt.getTime() <= Date.now()
        }
        if (role === 'ADMIN' && this.prisma.isDatabaseConnected?.()) {
          return true
        }
      } catch (error: unknown) {
        this.logger.warn(`Fallback session revocation lookup failed: ${String(error)}`)
        return role === 'ADMIN'
      }
    }

    return false
  }

  private async handleRefreshReuseDetected(sessionId: string): Promise<void> {
    this.logger.warn(`[Security] REFRESH_TOKEN_REUSE_DETECTED: revoking entire session family (sid=${sessionId})`)
    await this.revokeSession(sessionId)

    this.posthog?.captureForUser(sessionId, SERVER_ANALYTICS_EVENTS.refreshTokenReuseDetected, {
      sessionId,
    })

    void this.telegram?.sendNotification({
      topic: 'alerts',
      dedupKey: `refresh-reuse:${sessionId}`,
      cooldownMs: 60_000,
      html: [
        '🚨 <b>Security Alert: REFRESH_TOKEN_REUSE_DETECTED</b>',
        `Session ID: <code>${escapeTelegramHtml(sessionId)}</code>`,
        'Action: entire session family immediately revoked in Redis & PostgreSQL.',
      ].join('\n'),
    })
  }

  getGuestProfile(): SessionProfile {
    return {
      id: null,
      displayName: null,
      visitorType: null,
      role: 'GUEST',
      expiresAt: null,
    }
  }

  async issueGuestPass(input: GuestPassFormInput, userAgent?: string | undefined): Promise<IssuedAuthSession> {
    const providedPasscode = input.adminPasscode?.trim() ?? ''
    let assignedRole: Role = 'USER'

    if (providedPasscode.length > 0) {
      if (!this.isPasscodeMatch(providedPasscode, appConfig.adminSecretPasscode)) {
        this.logger.warn(
          `[Security] ADMIN_ESCALATION_FAILED: invalid admin passcode attempt (visitorType=${input.visitorType})`,
        )
        this.posthog?.captureAnonymous(SERVER_ANALYTICS_EVENTS.adminEscalationFailed, {
          visitorType: input.visitorType,
        })
        void this.telegram?.sendNotification({
          topic: 'alerts',
          dedupKey: `admin-escalation-failed:${input.visitorType}`,
          cooldownMs: 60_000,
          html: [
            '🚨 <b>Security Alert: ADMIN_ESCALATION_FAILED</b>',
            `Visitor type: <code>${escapeTelegramHtml(input.visitorType)}</code>`,
            `Display name: <code>${escapeTelegramHtml(input.displayName)}</code>`,
            'Action: rejected with HTTP 403 (fail-closed).',
          ].join('\n'),
        })
        throw new ForbiddenException('Invalid admin passcode')
      }
      assignedRole = 'ADMIN'
    }

    const expiresAt = new Date(Date.now() + KB_REFRESH_COOKIE_MAX_AGE_MS)
    const session = await this.prisma.createVisitorSession({
      displayName: input.displayName,
      visitorType: input.visitorType,
      role: assignedRole,
      userAgent,
      expiresAt,
    })

    const { refreshToken, refreshTokenHash } = this.generateRefreshTokenPair(session.id)
    if (typeof this.prisma.setVisitorSessionRefreshHash === 'function') {
      await this.prisma.setVisitorSessionRefreshHash(session.id, refreshTokenHash)
    }

    const remainingTtlSec = Math.max(1, Math.ceil((session.expiresAt.getTime() - Date.now()) / 1_000))
    await this.redis?.set(buildActiveRefreshKey(session.id), refreshTokenHash, remainingTtlSec)

    const accessToken = await this.signAccessToken(session)

    await this.telemetry.publishEvent({
      type: 'GUEST_PASS_ISSUED',
      message: `Guest Pass activated (${VISITOR_ROLE_LABELS[session.visitorType]})`,
      actorRole: session.visitorType,
    })

    // Share the exact session.id with browser posthog.identify(profile.id) to stitch server & client timelines
    this.posthog?.captureForUser(session.id, SERVER_ANALYTICS_EVENTS.guestPassIssued, {
      visitorType: session.visitorType,
      role: session.role,
    })
    if (session.role === 'ADMIN') {
      this.posthog?.captureForUser(session.id, SERVER_ANALYTICS_EVENTS.adminEscalationSucceeded, {
        visitorType: session.visitorType,
      })
      void this.telegram?.sendNotification({
        topic: 'alerts',
        html: [
          '🛡️ <b>Admin Session Activated</b>',
          `Actor: <b>${escapeTelegramHtml(session.displayName)}</b>`,
          `Role badge: <code>${escapeTelegramHtml(VISITOR_ROLE_LABELS[session.visitorType])}</code>`,
        ].join('\n'),
      })
    } else {
      void this.telegram?.sendNotification({
        topic: 'visitors',
        html: [
          '👋 <b>New Guest Pass Issued</b>',
          `Visitor: <b>${escapeTelegramHtml(session.displayName)}</b>`,
          `Profile: <code>${escapeTelegramHtml(VISITOR_ROLE_LABELS[session.visitorType])}</code>`,
        ].join('\n'),
      })
    }

    return {
      profile: toSessionProfile(session),
      accessToken,
      refreshToken,
      sessionMaxAgeMs: Math.max(1_000, session.expiresAt.getTime() - Date.now()),
    }
  }

  async refreshSession(rawRefreshToken: string | undefined): Promise<IssuedAuthSession> {
    const parsed = parseOpaqueRefreshToken(rawRefreshToken)
    if (!parsed) {
      throw new UnauthorizedException('Invalid or missing refresh token')
    }

    const { sessionId, tokenHash: presentedHash } = parsed
    const session = await this.prisma.findVisitorSessionById(sessionId)

    if (!session || session.revokedAt !== null || session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Session expired or revoked')
    }

    if (this.isLocallyRevoked(sessionId)) {
      throw new UnauthorizedException('Session expired or revoked')
    }

    const remainingMs = session.expiresAt.getTime() - Date.now()
    const remainingTtlSec = Math.max(1, Math.ceil(remainingMs / 1_000))
    const { refreshToken: nextRefreshToken, refreshTokenHash: nextHash } = this.generateRefreshTokenPair(sessionId)

    let rotatedInRedis = false
    if (this.redis?.isReady()) {
      try {
        const luaOutcome = await this.redis.evalLua(
          ROTATE_REFRESH_TOKEN_LUA_SCRIPT,
          [
            buildActiveRefreshKey(sessionId),
            buildUsedRefreshKey(sessionId, presentedHash),
            buildRevokedSessionKey(sessionId),
          ],
          [presentedHash, nextHash, remainingTtlSec, KB_ACCESS_TOKEN_TTL_SECONDS],
        )

        if (luaOutcome === 'REUSE') {
          await this.handleRefreshReuseDetected(sessionId)
          throw new UnauthorizedException('Refresh token reuse detected — session revoked')
        }
        if (luaOutcome === 'REVOKED' || luaOutcome === 'MISMATCH') {
          throw new UnauthorizedException('Session expired or revoked')
        }
        if (luaOutcome === 'OK') {
          rotatedInRedis = true
          // Sync DB hash asynchronously/sequentially so Prisma stays consistent if Redis restarts later
          if (typeof this.prisma.setVisitorSessionRefreshHash === 'function') {
            await this.prisma.setVisitorSessionRefreshHash(sessionId, nextHash)
          }
        }
        // If luaOutcome === 'MISSING', fall through to Prisma CAS below (e.g., after Redis restart)
      } catch (error: unknown) {
        if (error instanceof UnauthorizedException) {
          throw error
        }
        this.logger.warn(`Redis refresh rotation unavailable — falling back to Prisma CAS: ${String(error)}`)
      }
    }

    if (!rotatedInRedis) {
      const localUsedKey = `${sessionId}:${presentedHash}`
      if (this.localUsedRefreshHashes.has(localUsedKey)) {
        await this.handleRefreshReuseDetected(sessionId)
        throw new UnauthorizedException('Refresh token reuse detected — session revoked')
      }

      const rotatedInDb = await this.prisma.rotateVisitorSessionRefreshHash(sessionId, presentedHash, nextHash)
      if (!rotatedInDb) {
        throw new UnauthorizedException('Invalid or expired refresh token')
      }

      this.rememberLocalUsedRefreshHash(sessionId, presentedHash)
      await this.redis?.set(buildActiveRefreshKey(sessionId), nextHash, remainingTtlSec)
      await this.redis?.set(buildUsedRefreshKey(sessionId, presentedHash), '1', remainingTtlSec)
    }

    const accessToken = await this.signAccessToken(session)
    return {
      profile: toSessionProfile(session),
      accessToken,
      refreshToken: nextRefreshToken,
      sessionMaxAgeMs: Math.max(1_000, remainingMs),
    }
  }

  async revokeSession(sessionId: string | undefined): Promise<void> {
    if (!sessionId || !UUID_REGEX.test(sessionId)) {
      return
    }

    this.rememberLocalRevocation(sessionId)
    await this.redis?.del(buildActiveRefreshKey(sessionId))
    await this.redis?.set(buildRevokedSessionKey(sessionId), '1', KB_ACCESS_TOKEN_TTL_SECONDS)

    if (typeof this.prisma.revokeVisitorSession === 'function') {
      await this.prisma.revokeVisitorSession(sessionId)
    }
  }

  extractSessionIdFromTokens(accessToken?: string | undefined, refreshToken?: string | undefined): string | undefined {
    const parsedRefresh = parseOpaqueRefreshToken(refreshToken)
    if (parsedRefresh) {
      return parsedRefresh.sessionId
    }

    if (!accessToken) {
      return undefined
    }

    try {
      // Allow extracting `sub` from an expired access token on logout (signature still checked!)
      const decoded: unknown = this.jwtService.verify(accessToken, {
        algorithms: ['HS256'],
        ignoreExpiration: true,
      })
      const parsed = JwtSessionPayloadSchema.safeParse(decoded)
      return parsed.success ? parsed.data.sub : undefined
    } catch {
      return undefined
    }
  }

  async resolveSessionFromToken(token?: string | undefined): Promise<SessionProfile> {
    if (!token) {
      return this.getGuestProfile()
    }

    try {
      const verified: unknown = await this.jwtService.verifyAsync(token, {
        algorithms: ['HS256'],
      })
      const parsed = JwtSessionPayloadSchema.safeParse(verified)
      if (!parsed.success) {
        return this.getGuestProfile()
      }

      const revoked = await this.isSessionRevoked(parsed.data.sub, parsed.data.role)
      if (revoked) {
        return this.getGuestProfile()
      }

      return {
        id: parsed.data.sub,
        displayName: parsed.data.displayName,
        visitorType: parsed.data.visitorType,
        role: parsed.data.role,
        expiresAt: parsed.data.expiresAt,
      }
    } catch {
      return this.getGuestProfile()
    }
  }
}
