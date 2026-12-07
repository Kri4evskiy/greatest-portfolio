import { randomUUID } from 'node:crypto'
import { ForbiddenException, Inject, Injectable, Logger, Optional, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import {
  AUTH_TOKEN_TYPES,
  type AuthActionMessageResponse,
  DEFAULT_LOCALE,
  EXPLORATION_STEPS,
  type ExplorationProgress,
  type ForgotPasswordInput,
  type JwtSessionPayload,
  JwtSessionPayloadSchema,
  KB_ACCESS_COOKIE_MAX_AGE_MS,
  KB_ACCESS_COOKIE_NAME,
  KB_ACCESS_TOKEN_TTL_SECONDS,
  KB_ACCOUNT_REFRESH_COOKIE_MAX_AGE_MS,
  KB_COOKIE_MAX_AGE_MS,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_VALUE,
  KB_REFRESH_COOKIE_MAX_AGE_MS,
  KB_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_PATH,
  type LoginInput,
  type OnboardingSyncInput,
  type RegisterInput,
  type ResendVerificationInput,
  type ResetPasswordInput,
  ROLES,
  type Role,
  SERVER_ANALYTICS_EVENTS,
  type SessionProfile,
  type SupportedLocale,
  type VerifyEmailInput,
} from '@repo/shared-schemas'
import { PostHogService } from '../../common/observability/posthog.service.js'
import { escapeTelegramHtml, TelegramNotifierService } from '../../common/observability/telegram-notifier.service.js'
import { getDummyPasswordHash, hashPassword, verifyPassword } from '../../common/utils/password.util.js'
import { isValidUuid } from '../../common/utils/uuid.util.js'
import { appConfig } from '../../config/app.config.js'
import { MailService } from '../../mail/mail.service.js'
import {
  formatUserDisplayName,
  PrismaService,
  type StoredAuthSession,
  type StoredUser,
  toSessionProfile,
} from '../../prisma/prisma.service.js'
import { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'
import { TelemetryService } from '../telemetry/telemetry.service.js'
import {
  buildLocalizedAuthUrl,
  generateOpaqueRefreshTokenPair,
  generateSixDigitOtp,
  generateUrlTokenPair,
  hmacOtpHex,
  parseOpaqueRefreshToken,
  ROTATE_REFRESH_TOKEN_LUA_SCRIPT,
  sha256Hex,
  timingSafeHexEqual,
} from './auth-crypto.util.js'

export {
  type JwtSessionPayload,
  KB_ACCESS_COOKIE_MAX_AGE_MS,
  KB_ACCESS_COOKIE_NAME,
  KB_ACCESS_TOKEN_TTL_SECONDS,
  KB_ACCOUNT_REFRESH_COOKIE_MAX_AGE_MS,
  KB_COOKIE_MAX_AGE_MS,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_VALUE,
  KB_REFRESH_COOKIE_MAX_AGE_MS,
  KB_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_PATH,
  ROTATE_REFRESH_TOKEN_LUA_SCRIPT,
}

const MAX_LOCAL_REVOKED_SESSIONS = 2_000
const MAX_LOCAL_REVOKED_USERS = 1_000
const MAX_LOCAL_USED_REFRESH_HASHES = 2_000

const AUTH_TOKEN_TTL_MS = 15 * 60 * 1_000 // 15 minutes
const EMAIL_RESEND_COOLDOWN_MS = 60 * 1_000 // 60 seconds

const NEUTRAL_VERIFICATION_MESSAGE =
  'If this email is eligible, a 6-digit verification code and confirmation link have been sent.'
const NEUTRAL_PASSWORD_RESET_MESSAGE =
  'If an account exists for that email address, a password reset link has been sent.'

export interface IssuedAuthSession {
  profile: SessionProfile
  accessToken: string
  refreshToken: string
  sessionMaxAgeMs: number
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)
  // Bounded local fallback stores when Redis is not configured or temporarily unreachable
  private readonly localRevokedSessions = new Map<string, number>()
  private readonly localRevokedUsers = new Map<string, { revokedBeforeSec: number; expiresAtMs: number }>()
  private readonly localUsedRefreshHashes = new Set<string>()

  constructor(
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
    @Optional() @Inject(MailService) private readonly mail?: MailService,
    @Optional() @Inject(PostHogService) private readonly posthog?: PostHogService,
    @Optional() @Inject(TelegramNotifierService) private readonly telegram?: TelegramNotifierService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {}

  private async signAccessToken(user: StoredUser, session: StoredAuthSession): Promise<string> {
    // Strictly omit `email` from JWT payload so PII never travels inside cookie JWTs
    const payload: JwtSessionPayload = {
      jti: randomUUID(),
      sub: user.id,
      sid: session.id,
      displayName: formatUserDisplayName(user),
      role: user.role,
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

  private rememberLocalUserRevocation(userId: string, revokedBeforeSec: number): void {
    const now = Date.now()
    if (this.localRevokedUsers.size >= MAX_LOCAL_REVOKED_USERS) {
      for (const [id, entry] of this.localRevokedUsers) {
        if (entry.expiresAtMs <= now) {
          this.localRevokedUsers.delete(id)
        }
      }
      if (this.localRevokedUsers.size >= MAX_LOCAL_REVOKED_USERS) {
        const oldest = this.localRevokedUsers.keys().next().value
        if (oldest !== undefined) {
          this.localRevokedUsers.delete(oldest)
        }
      }
    }
    this.localRevokedUsers.set(userId, {
      revokedBeforeSec,
      expiresAtMs: now + KB_ACCESS_COOKIE_MAX_AGE_MS,
    })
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

  private isLocallyRevokedUser(userId: string, issuedAtSeconds: number): boolean {
    const entry = this.localRevokedUsers.get(userId)
    if (!entry) {
      return false
    }
    if (entry.expiresAtMs <= Date.now()) {
      this.localRevokedUsers.delete(userId)
      return false
    }
    return issuedAtSeconds < entry.revokedBeforeSec
  }

  private async isSessionOrUserRevoked(
    userId: string,
    sessionId: string,
    role: Role,
    issuedAtSeconds: number,
  ): Promise<boolean> {
    if (this.isLocallyRevoked(sessionId) || this.isLocallyRevokedUser(userId, issuedAtSeconds)) {
      return true
    }

    if (this.redis?.isReady()) {
      const [revokedSessionFlag, revokedBeforeRaw] = await Promise.all([
        this.redis.get(REDIS_KEYS.authSessionRevoked(sessionId)),
        this.redis.get(REDIS_KEYS.authUserRevokedBefore(userId)),
      ])
      if (revokedSessionFlag !== null) {
        return true
      }
      if (revokedBeforeRaw !== null) {
        const revokedBeforeMs = Number.parseInt(revokedBeforeRaw, 10)
        if (Number.isFinite(revokedBeforeMs)) {
          const revokedBeforeSec = Math.floor(revokedBeforeMs / 1_000)
          if (issuedAtSeconds < revokedBeforeSec) {
            return true
          }
        }
      }
      // Zero Neon SQL queries on valid requests when Redis is healthy
      return false
    }

    // Fallback path when Redis is unavailable: verify AuthSession & User in Prisma/In-Memory.
    // ADMIN sessions enforce strict fail-closed if database verification fails.
    try {
      const [session, user] = await Promise.all([
        typeof this.prisma.findAuthSessionById === 'function' ? this.prisma.findAuthSessionById(sessionId) : null,
        typeof this.prisma.findUserById === 'function' ? this.prisma.findUserById(userId) : null,
      ])

      if (session && (session.revokedAt !== null || session.expiresAt.getTime() <= Date.now())) {
        return true
      }
      if (user) {
        if (!user.emailVerifiedAt) {
          return true
        }
        if (user.passwordChangedAt) {
          const changedAtSec = Math.floor(user.passwordChangedAt.getTime() / 1_000)
          if (issuedAtSeconds < changedAtSec) {
            return true
          }
        }
      }
      if (role === ROLES.ADMIN && (!session || !user) && this.prisma.isDatabaseConnected?.()) {
        return true
      }
    } catch (error: unknown) {
      this.logger.warn(`Fallback session revocation lookup failed: ${String(error)}`)
      return role === ROLES.ADMIN
    }

    return false
  }

  /**
   * Issues a single-use verification token (URL token + 6-digit OTP) and sends the email unless
   * a fresh active token was issued within `EMAIL_RESEND_COOLDOWN_MS`. Returns `true` if sent.
   */
  private async issueVerificationTokenAndSendEmail(user: StoredUser, locale: SupportedLocale): Promise<boolean> {
    const latestActive = await this.prisma.findLatestActiveAuthTokenForUser(
      user.id,
      AUTH_TOKEN_TYPES.EMAIL_VERIFICATION,
    )
    if (latestActive && Date.now() - latestActive.createdAt.getTime() < EMAIL_RESEND_COOLDOWN_MS) {
      return false
    }

    const { rawToken, tokenHash } = generateUrlTokenPair()
    const otpCode = generateSixDigitOtp()
    const codeHash = hmacOtpHex(appConfig.jwtSecret, user.id, otpCode)
    const expiresAt = new Date(Date.now() + AUTH_TOKEN_TTL_MS)

    await this.prisma.createAuthToken({
      userId: user.id,
      type: AUTH_TOKEN_TYPES.EMAIL_VERIFICATION,
      tokenHash,
      codeHash,
      expiresAt,
    })

    const verifyUrl = buildLocalizedAuthUrl(appConfig.publicWebOrigin, '/auth/verify-email', rawToken, locale)
    await this.mail?.sendVerificationEmail({
      to: user.email,
      locale,
      displayName: user.firstName,
      otpCode,
      verifyUrl,
      expiresMinutes: Math.round(AUTH_TOKEN_TTL_MS / 60_000),
    })
    return true
  }

  private async createVerifiedSession(
    user: StoredUser,
    userAgent?: string | undefined,
    onboardingOverride?: ExplorationProgress | undefined,
  ): Promise<IssuedAuthSession> {
    const sessionId = randomUUID()
    const { refreshToken, refreshTokenHash } = generateOpaqueRefreshTokenPair(sessionId)
    const expiresAt = new Date(Date.now() + KB_ACCOUNT_REFRESH_COOKIE_MAX_AGE_MS)
    const loginAt = new Date()

    const [session] = await Promise.all([
      this.prisma.createAuthSession({
        id: sessionId,
        userId: user.id,
        userAgent,
        refreshTokenHash,
        expiresAt,
      }),
      this.prisma.updateUserLastLogin(user.id, loginAt),
    ])

    const remainingTtlSec = Math.max(1, Math.ceil((session.expiresAt.getTime() - Date.now()) / 1_000))
    await this.redis?.set(REDIS_KEYS.authRefreshActive(session.id), refreshTokenHash, remainingTtlSec)

    const [accessToken, onboarding] = await Promise.all([
      this.signAccessToken(user, session),
      onboardingOverride ? Promise.resolve(onboardingOverride) : this.prisma.getUserOnboardingProgress(user.id),
    ])

    return {
      profile: toSessionProfile(user, session, onboarding),
      accessToken,
      refreshToken,
      sessionMaxAgeMs: Math.max(1_000, session.expiresAt.getTime() - Date.now()),
    }
  }

  private async handleRefreshReuseDetected(sessionId: string, userId?: string | undefined): Promise<void> {
    this.logger.warn(`[Security] REFRESH_TOKEN_REUSE_DETECTED: revoking entire session family (sid=${sessionId})`)
    await this.revokeSession(sessionId)

    this.posthog?.captureForUser(userId ?? sessionId, SERVER_ANALYTICS_EVENTS.refreshTokenReuseDetected, {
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
      firstName: null,
      lastName: null,
      email: null,
      emailVerifiedAt: null,
      onboardingCompletedAt: null,
      role: ROLES.GUEST,
      expiresAt: null,
    }
  }

  /**
   * Registers a new Email + Password account or refreshes an unverified pending registration.
   * Always returns a neutral response to prevent User Enumeration.
   * Never issues auth cookies until email verification succeeds.
   */
  async register(input: RegisterInput): Promise<AuthActionMessageResponse> {
    const locale: SupportedLocale = input.locale ?? DEFAULT_LOCALE
    const existing = await this.prisma.findUserByEmail(input.email)

    if (existing) {
      if (existing.emailVerifiedAt !== null) {
        // Equalize timing to avoid email-existence side channels
        await hashPassword(input.password)
        return {
          ok: true,
          requiresEmailVerification: true,
          message: NEUTRAL_VERIFICATION_MESSAGE,
        }
      }

      // Unverified account re-registering: update password and resend verification within cooldown
      const passwordHash = await hashPassword(input.password)
      await this.prisma.updateUserPassword(existing.id, passwordHash)
      if (input.onboarding) {
        await this.prisma.syncUserOnboardingSteps(existing.id, {
          ...input.onboarding,
          source: 'pre_signup_merge',
        })
      }
      await this.issueVerificationTokenAndSendEmail(existing, locale)
      return {
        ok: true,
        requiresEmailVerification: true,
        message: NEUTRAL_VERIFICATION_MESSAGE,
      }
    }

    const passwordHash = await hashPassword(input.password)
    const user = await this.prisma.createUser({
      email: input.email,
      passwordHash,
      firstName: input.firstName,
      lastName: input.lastName,
      role: ROLES.USER,
      emailVerifiedAt: null,
    })

    if (input.onboarding) {
      await this.prisma.syncUserOnboardingSteps(user.id, {
        ...input.onboarding,
        source: 'pre_signup_merge',
      })
    }

    await this.issueVerificationTokenAndSendEmail(user, locale)

    this.posthog?.captureForUser(user.id, SERVER_ANALYTICS_EVENTS.userRegistered, {
      locale,
      hasPreSignupOnboarding: Boolean(input.onboarding && input.onboarding.steps.length > 0),
    })

    return {
      ok: true,
      requiresEmailVerification: true,
      message: NEUTRAL_VERIFICATION_MESSAGE,
    }
  }

  /**
   * Verifies email using either a 32-byte URL token (`SHA-256`) or a 6-digit OTP code (`HMAC-SHA256`),
   * marks `emailVerifiedAt`, records the `ACCOUNT_AUTH` onboarding step, and auto-logs in the user.
   */
  async verifyEmail(input: VerifyEmailInput, userAgent?: string | undefined): Promise<IssuedAuthSession> {
    let tokenId: string
    let userId: string

    if ('token' in input) {
      const tokenHash = sha256Hex(input.token)
      const tokenRecord = await this.prisma.findValidAuthTokenByHash(tokenHash, AUTH_TOKEN_TYPES.EMAIL_VERIFICATION)
      if (!tokenRecord) {
        throw new UnauthorizedException('Invalid or expired verification link')
      }
      tokenId = tokenRecord.id
      userId = tokenRecord.userId
    } else {
      const candidateUser = await this.prisma.findUserByEmail(input.email)
      if (!candidateUser) {
        throw new UnauthorizedException('Invalid or expired verification code')
      }

      const tokenRecord = await this.prisma.findLatestActiveAuthTokenForUser(
        candidateUser.id,
        AUTH_TOKEN_TYPES.EMAIL_VERIFICATION,
      )
      if (!tokenRecord?.codeHash) {
        throw new UnauthorizedException('Invalid or expired verification code')
      }

      const expectedCodeHash = hmacOtpHex(appConfig.jwtSecret, candidateUser.id, input.code)
      if (!timingSafeHexEqual(expectedCodeHash, tokenRecord.codeHash)) {
        await this.prisma.incrementAuthTokenAttempts(tokenRecord.id)
        throw new UnauthorizedException('Invalid or expired verification code')
      }

      tokenId = tokenRecord.id
      userId = candidateUser.id
    }

    const consumed = await this.prisma.consumeAuthToken(tokenId)
    if (!consumed) {
      throw new UnauthorizedException('Invalid or expired verification token')
    }

    const verifiedUser = await this.prisma.markUserEmailVerified(userId)
    if (!verifiedUser) {
      throw new UnauthorizedException('Account not found')
    }

    const wasAlreadyCompleted = verifiedUser.onboardingCompletedAt !== null
    const onboarding = await this.prisma.syncUserOnboardingSteps(verifiedUser.id, {
      steps: [{ stepKey: EXPLORATION_STEPS.ACCOUNT_AUTH, completedAt: new Date().toISOString() }],
      source: 'web',
    })
    if (!wasAlreadyCompleted && onboarding.completedAt !== null) {
      this.posthog?.captureForUser(verifiedUser.id, SERVER_ANALYTICS_EVENTS.onboardingCompleted, {
        trigger: 'verify_email',
      })
    }

    // Refresh user snapshot so `onboardingCompletedAt` is reflected in SessionProfile
    const freshUser = (await this.prisma.findUserById(verifiedUser.id)) ?? verifiedUser
    const issued = await this.createVerifiedSession(freshUser, userAgent, onboarding)

    await this.telemetry.publishEvent({
      type: 'USER_AUTHENTICATED',
      message: 'Verified account activated',
    })

    this.posthog?.captureForUser(freshUser.id, SERVER_ANALYTICS_EVENTS.userEmailVerified, {
      role: freshUser.role,
    })

    void this.telegram?.sendNotification({
      topic: 'visitors',
      html: [
        '✅ <b>New Verified Account</b>',
        `Member: <b>${escapeTelegramHtml(formatUserDisplayName(freshUser))}</b>`,
        `Role: <code>${escapeTelegramHtml(freshUser.role)}</code>`,
      ].join('\n'),
    })

    return issued
  }

  /**
   * Re-sends email verification code & link for unverified accounts (subject to 60s cooldown).
   * Always returns a neutral response to prevent User Enumeration.
   */
  async resendVerification(input: ResendVerificationInput): Promise<AuthActionMessageResponse> {
    const locale: SupportedLocale = input.locale ?? DEFAULT_LOCALE
    const user = await this.prisma.findUserByEmail(input.email)

    if (user && user.emailVerifiedAt === null) {
      const sent = await this.issueVerificationTokenAndSendEmail(user, locale)
      if (sent) {
        this.posthog?.captureForUser(user.id, SERVER_ANALYTICS_EVENTS.emailVerificationResent, { locale })
      }
    }

    return {
      ok: true,
      requiresEmailVerification: true,
      message: NEUTRAL_VERIFICATION_MESSAGE,
    }
  }

  /**
   * Authenticates an existing Email + Password user using async scrypt + constant-time verification.
   * Performs dummy scrypt on unknown emails to prevent timing-based User Enumeration.
   * Rejects unverified accounts with HTTP 403 (`EMAIL_NOT_VERIFIED`).
   */
  async login(input: LoginInput, userAgent?: string | undefined): Promise<IssuedAuthSession> {
    const user = await this.prisma.findUserByEmail(input.email)

    if (!user) {
      const dummyHash = await getDummyPasswordHash()
      await verifyPassword(input.password, dummyHash)
      this.posthog?.captureAnonymous(SERVER_ANALYTICS_EVENTS.userLoginFailed, { reason: 'invalid_credentials' })
      throw new UnauthorizedException('Invalid email or password')
    }

    const passwordMatches = await verifyPassword(input.password, user.passwordHash)
    if (!passwordMatches) {
      this.posthog?.captureForUser(user.id, SERVER_ANALYTICS_EVENTS.userLoginFailed, { reason: 'invalid_credentials' })
      throw new UnauthorizedException('Invalid email or password')
    }

    if (!user.emailVerifiedAt) {
      this.posthog?.captureForUser(user.id, SERVER_ANALYTICS_EVENTS.userLoginFailed, { reason: 'email_not_verified' })
      throw new ForbiddenException({
        message: 'Please verify your email address before signing in.',
        code: 'EMAIL_NOT_VERIFIED',
      })
    }

    const wasAlreadyCompleted = user.onboardingCompletedAt !== null
    const mergedSteps = [
      ...(input.onboarding?.steps ?? []),
      { stepKey: EXPLORATION_STEPS.ACCOUNT_AUTH, completedAt: new Date().toISOString() },
    ]
    const onboarding = await this.prisma.syncUserOnboardingSteps(user.id, {
      startedAt: input.onboarding?.startedAt,
      steps: mergedSteps,
      source: input.onboarding?.source ?? 'web',
    })
    if (!wasAlreadyCompleted && onboarding.completedAt !== null) {
      this.posthog?.captureForUser(user.id, SERVER_ANALYTICS_EVENTS.onboardingCompleted, {
        trigger: 'login',
      })
    }

    const freshUser = (await this.prisma.findUserById(user.id)) ?? user
    const issued = await this.createVerifiedSession(freshUser, userAgent, onboarding)

    await this.telemetry.publishEvent({
      type: 'USER_AUTHENTICATED',
      message: freshUser.role === ROLES.ADMIN ? 'Admin session authenticated' : 'Member signed in',
    })

    this.posthog?.captureForUser(freshUser.id, SERVER_ANALYTICS_EVENTS.userLoginSucceeded, {
      role: freshUser.role,
    })

    if (freshUser.role === ROLES.ADMIN) {
      this.posthog?.captureForUser(freshUser.id, SERVER_ANALYTICS_EVENTS.adminLoginSucceeded, {})
    }

    return issued
  }

  /**
   * Sends a single-use password reset link (15m TTL) for verified accounts.
   * Always returns a neutral response to prevent User Enumeration.
   */
  async forgotPassword(input: ForgotPasswordInput): Promise<AuthActionMessageResponse> {
    const locale: SupportedLocale = input.locale ?? DEFAULT_LOCALE
    const user = await this.prisma.findUserByEmail(input.email)

    if (user && user.emailVerifiedAt !== null) {
      const latestActive = await this.prisma.findLatestActiveAuthTokenForUser(user.id, AUTH_TOKEN_TYPES.PASSWORD_RESET)
      if (!latestActive || Date.now() - latestActive.createdAt.getTime() >= EMAIL_RESEND_COOLDOWN_MS) {
        const { rawToken, tokenHash } = generateUrlTokenPair()
        const expiresAt = new Date(Date.now() + AUTH_TOKEN_TTL_MS)

        await this.prisma.createAuthToken({
          userId: user.id,
          type: AUTH_TOKEN_TYPES.PASSWORD_RESET,
          tokenHash,
          codeHash: null,
          expiresAt,
        })

        const resetUrl = buildLocalizedAuthUrl(appConfig.publicWebOrigin, '/auth/reset-password', rawToken, locale)
        await this.mail?.sendPasswordResetEmail({
          to: user.email,
          locale,
          displayName: user.firstName,
          resetUrl,
          expiresMinutes: Math.round(AUTH_TOKEN_TTL_MS / 60_000),
        })

        this.posthog?.captureForUser(user.id, SERVER_ANALYTICS_EVENTS.passwordResetRequested, { locale })
      }
    }

    return {
      ok: true,
      message: NEUTRAL_PASSWORD_RESET_MESSAGE,
    }
  }

  /**
   * Consumes a single-use password reset token, updates the password hash & `passwordChangedAt`,
   * and immediately revokes all active sessions across every device in Redis & PostgreSQL.
   */
  async resetPassword(input: ResetPasswordInput): Promise<AuthActionMessageResponse> {
    const tokenHash = sha256Hex(input.token)
    const tokenRecord = await this.prisma.findValidAuthTokenByHash(tokenHash, AUTH_TOKEN_TYPES.PASSWORD_RESET)
    if (!tokenRecord) {
      throw new UnauthorizedException('Invalid or expired password reset link')
    }

    const consumed = await this.prisma.consumeAuthToken(tokenRecord.id)
    if (!consumed) {
      throw new UnauthorizedException('Invalid or expired password reset link')
    }

    const newPasswordHash = await hashPassword(input.newPassword)
    const changedAt = new Date()
    await this.prisma.updateUserPassword(tokenRecord.userId, newPasswordHash, changedAt)
    await this.revokeAllUserSessions(tokenRecord.userId)

    this.posthog?.captureForUser(tokenRecord.userId, SERVER_ANALYTICS_EVENTS.passwordResetCompleted, {})

    return {
      ok: true,
      message: 'Your password has been updated. Please sign in with your new password.',
    }
  }

  async refreshSession(rawRefreshToken: string | undefined): Promise<IssuedAuthSession> {
    const parsed = parseOpaqueRefreshToken(rawRefreshToken)
    if (!parsed) {
      throw new UnauthorizedException('Invalid or missing refresh token')
    }

    const { sessionId, tokenHash: presentedHash } = parsed
    const session = await this.prisma.findAuthSessionById(sessionId)

    if (!session || session.revokedAt !== null || session.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Session expired or revoked')
    }

    if (this.isLocallyRevoked(sessionId)) {
      throw new UnauthorizedException('Session expired or revoked')
    }

    const user = await this.prisma.findUserById(session.userId)
    if (!user?.emailVerifiedAt) {
      throw new UnauthorizedException('Session expired or revoked')
    }

    if (user.passwordChangedAt && session.createdAt.getTime() < user.passwordChangedAt.getTime()) {
      throw new UnauthorizedException('Session expired or revoked')
    }

    const remainingMs = session.expiresAt.getTime() - Date.now()
    const remainingTtlSec = Math.max(1, Math.ceil(remainingMs / 1_000))
    const { refreshToken: nextRefreshToken, refreshTokenHash: nextHash } = generateOpaqueRefreshTokenPair(sessionId)

    let rotatedInRedis = false
    if (this.redis?.isReady()) {
      try {
        const luaOutcome = await this.redis.evalLua(
          ROTATE_REFRESH_TOKEN_LUA_SCRIPT,
          [
            REDIS_KEYS.authRefreshActive(sessionId),
            REDIS_KEYS.authRefreshUsed(sessionId, presentedHash),
            REDIS_KEYS.authSessionRevoked(sessionId),
          ],
          [presentedHash, nextHash, remainingTtlSec, KB_ACCESS_TOKEN_TTL_SECONDS],
        )

        if (luaOutcome === 'REUSE') {
          await this.handleRefreshReuseDetected(sessionId, user.id)
          throw new UnauthorizedException('Refresh token reuse detected — session revoked')
        }
        if (luaOutcome === 'REVOKED' || luaOutcome === 'MISMATCH') {
          throw new UnauthorizedException('Session expired or revoked')
        }
        if (luaOutcome === 'OK') {
          rotatedInRedis = true
          if (typeof this.prisma.setAuthSessionRefreshHash === 'function') {
            await this.prisma.setAuthSessionRefreshHash(sessionId, nextHash)
          }
        }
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
        await this.handleRefreshReuseDetected(sessionId, user.id)
        throw new UnauthorizedException('Refresh token reuse detected — session revoked')
      }

      const rotatedInDb = await this.prisma.rotateAuthSessionRefreshHash(sessionId, presentedHash, nextHash)
      if (!rotatedInDb) {
        throw new UnauthorizedException('Invalid or expired refresh token')
      }

      this.rememberLocalUsedRefreshHash(sessionId, presentedHash)
      if (this.redis?.isReady()) {
        await Promise.all([
          this.redis.set(REDIS_KEYS.authRefreshActive(sessionId), nextHash, remainingTtlSec),
          this.redis.set(REDIS_KEYS.authRefreshUsed(sessionId, presentedHash), '1', remainingTtlSec),
        ])
      }
    }

    const [accessToken, onboarding] = await Promise.all([
      this.signAccessToken(user, session),
      this.prisma.getUserOnboardingProgress(user.id),
    ])

    return {
      profile: toSessionProfile(user, session, onboarding),
      accessToken,
      refreshToken: nextRefreshToken,
      sessionMaxAgeMs: Math.max(1_000, remainingMs),
    }
  }

  async revokeSession(sessionId: string | undefined, userId?: string | undefined): Promise<void> {
    if (!sessionId || !isValidUuid(sessionId)) {
      return
    }

    this.rememberLocalRevocation(sessionId)

    await Promise.all([
      this.redis?.del(REDIS_KEYS.authRefreshActive(sessionId)),
      this.redis?.set(REDIS_KEYS.authSessionRevoked(sessionId), '1', KB_ACCESS_TOKEN_TTL_SECONDS),
      typeof this.prisma.revokeAuthSession === 'function' ? this.prisma.revokeAuthSession(sessionId) : undefined,
    ])

    if (userId && isValidUuid(userId)) {
      this.posthog?.captureForUser(userId, SERVER_ANALYTICS_EVENTS.userLoggedOut, { sessionId })
    }
  }

  /**
   * Immediately revokes every active device session for `userId` across PostgreSQL and Redis
   * using both per-session revocation markers and a zero-SQL `authUserRevokedBefore` watermark.
   */
  async revokeAllUserSessions(userId: string): Promise<number> {
    if (!isValidUuid(userId)) {
      return 0
    }

    const revokedBeforeSec = Math.floor(Date.now() / 1_000)
    const revokedBeforeMs = revokedBeforeSec * 1_000
    this.rememberLocalUserRevocation(userId, revokedBeforeSec)

    const revokedSessionIds = await this.prisma.revokeAllUserSessions(userId)
    for (const sid of revokedSessionIds) {
      this.rememberLocalRevocation(sid)
    }

    await Promise.all([
      this.redis?.set(REDIS_KEYS.authUserRevokedBefore(userId), String(revokedBeforeMs), KB_ACCESS_TOKEN_TTL_SECONDS),
      ...revokedSessionIds.flatMap((sid) => [
        this.redis?.del(REDIS_KEYS.authRefreshActive(sid)),
        this.redis?.set(REDIS_KEYS.authSessionRevoked(sid), '1', KB_ACCESS_TOKEN_TTL_SECONDS),
      ]),
    ])

    this.posthog?.captureForUser(userId, SERVER_ANALYTICS_EVENTS.allSessionsRevoked, {
      revokedSessionsCount: revokedSessionIds.length,
    })

    return revokedSessionIds.length
  }

  async syncUserOnboarding(userId: string, input: OnboardingSyncInput): Promise<ExplorationProgress> {
    const existingUser = await this.prisma.findUserById(userId)
    const wasAlreadyCompleted = existingUser?.onboardingCompletedAt !== null
    const progress = await this.prisma.syncUserOnboardingSteps(userId, input)

    if (!wasAlreadyCompleted && progress.completedAt !== null) {
      this.posthog?.captureForUser(userId, SERVER_ANALYTICS_EVENTS.onboardingCompleted, {
        trigger: 'sync',
      })
    }

    return progress
  }

  /**
   * Cryptographically authenticates the caller's session before revoking it so an attacker
   * knowing only a `sessionId` UUID cannot trigger an unauthenticated logout IDOR.
   *
   * - Path A: Valid `HS256` `kb_access_token` (expired tokens allowed so logout remains idempotent).
   * - Path B: Opaque `kb_refresh_token` verified in constant time against Redis or `AuthSession.refreshTokenHash`.
   */
  async logout(accessToken?: string | undefined, refreshToken?: string | undefined): Promise<boolean> {
    if (accessToken) {
      try {
        // Allow extracting `sub`/`sid` from an expired access token on logout (signature still checked!)
        const decoded: unknown = this.jwtService.verify(accessToken, {
          algorithms: ['HS256'],
          ignoreExpiration: true,
        })
        const parsed = JwtSessionPayloadSchema.safeParse(decoded)
        if (parsed.success) {
          const userId = parsed.data.sub
          const sessionId = parsed.data.sid ?? parsed.data.sub
          await this.revokeSession(sessionId, userId)
          return true
        }
      } catch {
        // Ignore tampered or malformed access token and fall through to refresh token verification
      }
    }

    const parsedRefresh = parseOpaqueRefreshToken(refreshToken)
    if (!parsedRefresh) {
      return false
    }

    const { sessionId, tokenHash } = parsedRefresh
    let redisActiveHash: string | null = null

    if (this.redis?.isReady()) {
      try {
        redisActiveHash = await this.redis.get(REDIS_KEYS.authRefreshActive(sessionId))
      } catch (error: unknown) {
        this.logger.warn(`Redis logout verification unavailable — falling back to DB: ${String(error)}`)
      }

      if (redisActiveHash !== null) {
        if (!timingSafeHexEqual(tokenHash, redisActiveHash)) {
          return false
        }

        const dbSession =
          typeof this.prisma.findAuthSessionById === 'function'
            ? await this.prisma.findAuthSessionById(sessionId)
            : null
        await this.revokeSession(sessionId, dbSession?.userId)
        return true
      }
    }

    const dbSession =
      typeof this.prisma.findAuthSessionById === 'function' ? await this.prisma.findAuthSessionById(sessionId) : null
    if (
      dbSession === null ||
      dbSession.revokedAt !== null ||
      typeof dbSession.refreshTokenHash !== 'string' ||
      !timingSafeHexEqual(tokenHash, dbSession.refreshTokenHash)
    ) {
      return false
    }

    await this.revokeSession(sessionId, dbSession.userId)
    return true
  }

  /**
   * Fast, zero-SQL (when Redis is healthy) JWT + revocation resolution for guards & middleware.
   */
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

      const userId = parsed.data.sub
      const sessionId = parsed.data.sid ?? parsed.data.sub
      const issuedAtSeconds = parsed.data.iat ?? 0

      const revoked = await this.isSessionOrUserRevoked(userId, sessionId, parsed.data.role, issuedAtSeconds)
      if (revoked) {
        return this.getGuestProfile()
      }

      return {
        id: userId,
        displayName: parsed.data.displayName,
        role: parsed.data.role,
        expiresAt: parsed.data.expiresAt,
      }
    } catch {
      return this.getGuestProfile()
    }
  }

  /**
   * Full session hydration for `GET /api/auth/me` — enriches the verified JWT session with
   * email, profile fields, and multi-device onboarding progress directly from `PrismaService`.
   */
  async getCurrentSessionProfile(token?: string | undefined): Promise<SessionProfile> {
    const resolved = await this.resolveSessionFromToken(token)
    if (resolved.role === ROLES.GUEST || !resolved.id || !resolved.expiresAt) {
      return resolved
    }

    const user = await this.prisma.findUserById(resolved.id)
    if (!user?.emailVerifiedAt) {
      return this.getGuestProfile()
    }

    const onboarding = await this.prisma.getUserOnboardingProgress(user.id)
    return toSessionProfile(user, { expiresAt: new Date(resolved.expiresAt) }, onboarding)
  }
}
