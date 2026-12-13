import { randomUUID } from 'node:crypto'
import { Logger } from '@nestjs/common'
import {
  AUTH_TOKEN_TYPES,
  type AuthTokenType,
  AuthTokenTypeEnum,
  createEmptyExplorationProgress,
  EXPLORATION_MILESTONES,
  type ExplorationMilestone,
  ExplorationMilestoneSchema,
  type ExplorationProgress,
  type OnboardingStepSource,
  OnboardingStepSourceEnum,
  type OnboardingSyncInput,
  ROLES,
  type Role,
  RoleEnum,
} from '@repo/shared-schemas'
import { normalizeUserAgent } from '../../common/utils/log-sanitizer.util.js'
import { hashPassword } from '../../common/utils/password.util.js'
import { isValidUuid } from '../../common/utils/uuid.util.js'
import { appConfig } from '../../config/app.config.js'
import {
  clampOnboardingTimestamp,
  MAX_OTP_ATTEMPTS,
  type PrismaClientAccessor,
  type StoredAuthSession,
  type StoredAuthToken,
  type StoredOnboardingStep,
  type StoredUser,
} from '../prisma.types.js'

export const MAX_MEMORY_SESSIONS = 200
export const MAX_MEMORY_USERS = 200
export const MAX_MEMORY_AUTH_TOKENS = 400

export const DEV_DEMO_ADMIN_EMAIL = 'admin@workfolio.dev'
export const DEV_DEMO_ADMIN_PASSWORD = 'WorkfolioAdmin2026!'
export const DEV_DEMO_USER_EMAIL = 'demo@workfolio.dev'
export const DEV_DEMO_USER_PASSWORD = 'WorkfolioDemo2026!'

function parseRole(raw: unknown, fallback: Role = ROLES.USER): Role {
  const parsed = RoleEnum.safeParse(raw)
  return parsed.success ? parsed.data : fallback
}

function parseAuthTokenType(raw: unknown, fallback: AuthTokenType = 'EMAIL_VERIFICATION'): AuthTokenType {
  const parsed = AuthTokenTypeEnum.safeParse(raw)
  return parsed.success ? parsed.data : fallback
}

function parseOnboardingSource(raw: unknown, fallback: OnboardingStepSource = 'web'): OnboardingStepSource {
  const parsed = OnboardingStepSourceEnum.safeParse(raw)
  return parsed.success ? parsed.data : fallback
}

function mapPrismaUser(row: {
  id: string
  email: string
  passwordHash: string
  firstName: string | null
  lastName: string | null
  role: string
  emailVerifiedAt: Date | null
  passwordChangedAt: Date | null
  lastLoginAt: Date | null
  firstSeenAt: Date | null
  onboardingVersion: number
  onboardingCompletedAt: Date | null
  createdAt: Date
  updatedAt: Date
}): StoredUser {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.passwordHash,
    firstName: row.firstName,
    lastName: row.lastName,
    role: parseRole(row.role),
    emailVerifiedAt: row.emailVerifiedAt,
    passwordChangedAt: row.passwordChangedAt,
    lastLoginAt: row.lastLoginAt,
    firstSeenAt: row.firstSeenAt,
    onboardingVersion: row.onboardingVersion,
    onboardingCompletedAt: row.onboardingCompletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

function mapPrismaAuthSession(row: {
  id: string
  userId: string
  refreshTokenHash: string | null
  userAgent: string | null
  revokedAt: Date | null
  createdAt: Date
  expiresAt: Date
}): StoredAuthSession {
  return {
    id: row.id,
    userId: row.userId,
    refreshTokenHash: row.refreshTokenHash,
    userAgent: row.userAgent,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
  }
}

function mapPrismaAuthToken(
  row: {
    id: string
    userId: string
    type: string
    tokenHash: string
    codeHash: string | null
    attempts: number
    expiresAt: Date
    consumedAt: Date | null
    createdAt: Date
  },
  fallbackType: AuthTokenType,
): StoredAuthToken {
  return {
    id: row.id,
    userId: row.userId,
    type: parseAuthTokenType(row.type, fallbackType),
    tokenHash: row.tokenHash,
    codeHash: row.codeHash,
    attempts: row.attempts,
    expiresAt: row.expiresAt,
    consumedAt: row.consumedAt,
    createdAt: row.createdAt,
  }
}

/**
 * Computes authoritative onboarding progress, earliest `firstSeenAt`, and server-owned `onboardingCompletedAt`
 * identically across both PostgreSQL and In-Memory fallback stores.
 */
function computeOnboardingState(params: {
  completedEntries: ReadonlyArray<{ stepKey: ExplorationMilestone; completedAt: Date }>
  currentFirstSeenAt: Date | null
  currentCompletedAt: Date | null
  clampedStartedAt: Date | null
  now: Date
}): {
  progress: ExplorationProgress
  nextFirstSeenAt: Date | null
  nextCompletedAt: Date | null
} {
  const progress = createEmptyExplorationProgress()
  const completedSet = new Set<ExplorationMilestone>()
  let earliestStepDate: Date | null = null
  let latestStepDate: Date | null = null

  for (const entry of params.completedEntries) {
    completedSet.add(entry.stepKey)
    progress.steps[entry.stepKey] = entry.completedAt.toISOString()
    if (!earliestStepDate || entry.completedAt.getTime() < earliestStepDate.getTime()) {
      earliestStepDate = entry.completedAt
    }
    if (!latestStepDate || entry.completedAt.getTime() > latestStepDate.getTime()) {
      latestStepDate = entry.completedAt
    }
  }

  const candidateStarts = [params.currentFirstSeenAt, params.clampedStartedAt, earliestStepDate].filter(
    (d): d is Date => d !== null,
  )
  const nextFirstSeenAt =
    candidateStarts.length > 0 ? candidateStarts.reduce((a, b) => (a.getTime() <= b.getTime() ? a : b)) : null

  const allCompleted = EXPLORATION_MILESTONES.every((step) => completedSet.has(step))
  const nextCompletedAt = allCompleted ? (params.currentCompletedAt ?? latestStepDate ?? params.now) : null

  progress.startedAt = nextFirstSeenAt ? nextFirstSeenAt.toISOString() : null
  progress.completedAt = nextCompletedAt ? nextCompletedAt.toISOString() : null

  return { progress, nextFirstSeenAt, nextCompletedAt }
}

/**
 * Domain repository for `User`, `AuthSession`, `UserOnboardingStep`, and `AuthToken`
 * with full PostgreSQL + bounded In-Memory fallback parity.
 */
export class AuthRepository {
  private readonly logger = new Logger(AuthRepository.name)
  private readonly memoryUsers = new Map<string, StoredUser>()
  private readonly memoryUserIdByEmail = new Map<string, string>()
  private readonly memoryAuthSessions = new Map<string, StoredAuthSession>()
  private readonly memoryOnboardingSteps = new Map<string, Map<ExplorationMilestone, StoredOnboardingStep>>()
  private readonly memoryAuthTokens = new Map<string, StoredAuthToken>()
  private readonly memoryOAuthLinks = new Map<string, string>()

  constructor(private readonly getClient: PrismaClientAccessor) {}

  getMemoryCounts(): { users: number; activeSessions: number } {
    const nowMs = Date.now()
    let activeSessions = 0
    for (const [id, session] of this.memoryAuthSessions) {
      if (session.expiresAt.getTime() <= nowMs) {
        this.memoryAuthSessions.delete(id)
        continue
      }
      if (session.revokedAt === null) {
        activeSessions += 1
      }
    }
    return { users: this.memoryUsers.size, activeSessions }
  }

  private pruneExpiredMemorySessions(): void {
    const nowMs = Date.now()
    for (const [id, session] of this.memoryAuthSessions) {
      if (session.expiresAt.getTime() <= nowMs) {
        this.memoryAuthSessions.delete(id)
      }
    }
  }

  private storeMemoryAuthSession(session: StoredAuthSession): void {
    this.pruneExpiredMemorySessions()
    while (this.memoryAuthSessions.size >= MAX_MEMORY_SESSIONS) {
      const oldestKey = this.memoryAuthSessions.keys().next().value
      if (!oldestKey) {
        break
      }
      this.memoryAuthSessions.delete(oldestKey)
    }
    this.memoryAuthSessions.set(session.id, session)
  }

  /**
   * Provisions verified local dev/demo accounts (`ADMIN` + `USER`) strictly in local development
   * or explicit `WORKFOLIO_DEMO_MODE=true`. Never executes in cloud `NODE_ENV=production` or `NODE_ENV=test`.
   */
  async seedDevDemoAccountsIfAllowed(
    options: { nodeEnv?: string; isDemoMode?: boolean } = {
      nodeEnv: appConfig.nodeEnv,
      isDemoMode: appConfig.isDemoMode,
    },
  ): Promise<boolean> {
    const allowed = options.nodeEnv === 'development' || options.isDemoMode === true
    if (!allowed) {
      return false
    }

    const demoAccounts: ReadonlyArray<{ email: string; password: string; firstName: string; role: Role }> = [
      {
        email: DEV_DEMO_ADMIN_EMAIL,
        password: DEV_DEMO_ADMIN_PASSWORD,
        firstName: 'Admin',
        role: ROLES.ADMIN,
      },
      {
        email: DEV_DEMO_USER_EMAIL,
        password: DEV_DEMO_USER_PASSWORD,
        firstName: 'Demo',
        role: ROLES.USER,
      },
    ]

    let createdAny = false
    for (const account of demoAccounts) {
      try {
        const existing = await this.findUserByEmail(account.email)
        if (!existing) {
          const passwordHash = await hashPassword(account.password)
          await this.createUser({
            email: account.email,
            passwordHash,
            firstName: account.firstName,
            role: account.role,
            emailVerifiedAt: new Date(),
          })
          createdAny = true
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error'
        this.logger.warn(`Dev/demo account seed skipped for ${account.email}: ${message}`)
      }
    }

    if (createdAny) {
      this.logger.log(
        `[DEV/DEMO AUTH] Local verified accounts ready -> ADMIN: ${DEV_DEMO_ADMIN_EMAIL} / ${DEV_DEMO_ADMIN_PASSWORD} | USER: ${DEV_DEMO_USER_EMAIL} / ${DEV_DEMO_USER_PASSWORD}`,
      )
    }

    return createdAny
  }

  // ============================================================================
  // User Operations
  // ============================================================================

  async createUser(data: {
    id?: string | undefined
    email: string
    passwordHash: string
    firstName?: string | null | undefined
    lastName?: string | null | undefined
    role?: Role | undefined
    emailVerifiedAt?: Date | null | undefined
    firstSeenAt?: Date | null | undefined
  }): Promise<StoredUser> {
    const resolvedId = data.id && isValidUuid(data.id) ? data.id : randomUUID()
    const normalizedEmail = data.email.trim().toLowerCase()
    const resolvedRole = data.role ?? ROLES.USER
    const resolvedFirstName = data.firstName?.trim() || null
    const resolvedLastName = data.lastName?.trim() || null
    const client = this.getClient()

    if (client) {
      const created = await client.user.create({
        data: {
          id: resolvedId,
          email: normalizedEmail,
          passwordHash: data.passwordHash,
          firstName: resolvedFirstName,
          lastName: resolvedLastName,
          role: resolvedRole,
          emailVerifiedAt: data.emailVerifiedAt ?? null,
          firstSeenAt: data.firstSeenAt ?? null,
        },
      })
      return mapPrismaUser(created)
    }

    if (this.memoryUserIdByEmail.has(normalizedEmail)) {
      throw new Error(`User with email ${normalizedEmail} already exists`)
    }

    while (this.memoryUsers.size >= MAX_MEMORY_USERS) {
      const oldestKey = this.memoryUsers.keys().next().value
      if (!oldestKey) break
      const evicted = this.memoryUsers.get(oldestKey)
      if (evicted) {
        this.memoryUserIdByEmail.delete(evicted.email)
      }
      this.memoryUsers.delete(oldestKey)
    }

    const now = new Date()
    const created: StoredUser = {
      id: resolvedId,
      email: normalizedEmail,
      passwordHash: data.passwordHash,
      firstName: resolvedFirstName,
      lastName: resolvedLastName,
      role: resolvedRole,
      emailVerifiedAt: data.emailVerifiedAt ?? null,
      passwordChangedAt: null,
      lastLoginAt: null,
      firstSeenAt: data.firstSeenAt ?? null,
      onboardingVersion: 1,
      onboardingCompletedAt: null,
      createdAt: now,
      updatedAt: now,
    }
    this.memoryUsers.set(created.id, created)
    this.memoryUserIdByEmail.set(created.email, created.id)
    return created
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) {
      return null
    }

    const client = this.getClient()
    if (client) {
      const found = await client.user.findUnique({ where: { email: normalizedEmail } })
      return found ? mapPrismaUser(found) : null
    }

    const id = this.memoryUserIdByEmail.get(normalizedEmail)
    return id ? (this.memoryUsers.get(id) ?? null) : null
  }

  async findUserById(userId: string): Promise<StoredUser | null> {
    if (!isValidUuid(userId)) {
      return null
    }

    const client = this.getClient()
    if (client) {
      const found = await client.user.findUnique({ where: { id: userId } })
      return found ? mapPrismaUser(found) : null
    }

    return this.memoryUsers.get(userId) ?? null
  }

  async markUserEmailVerified(userId: string, verifiedAt: Date = new Date()): Promise<StoredUser | null> {
    if (!isValidUuid(userId)) {
      return null
    }

    const client = this.getClient()
    if (client) {
      await client.user.updateMany({
        where: { id: userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: verifiedAt },
      })
      const user = await client.user.findUnique({ where: { id: userId } })
      return user ? mapPrismaUser(user) : null
    }

    const existing = this.memoryUsers.get(userId)
    if (!existing) {
      return null
    }
    existing.emailVerifiedAt = existing.emailVerifiedAt ?? verifiedAt
    existing.updatedAt = new Date()
    return existing
  }

  async updateUserPassword(
    userId: string,
    passwordHash: string,
    changedAt: Date = new Date(),
  ): Promise<StoredUser | null> {
    if (!isValidUuid(userId)) {
      return null
    }

    const client = this.getClient()
    if (client) {
      const updated = await client.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          passwordChangedAt: changedAt,
        },
      })
      return mapPrismaUser(updated)
    }

    const existing = this.memoryUsers.get(userId)
    if (!existing) {
      return null
    }
    existing.passwordHash = passwordHash
    existing.passwordChangedAt = changedAt
    existing.updatedAt = changedAt
    return existing
  }

  async updateUserLastLogin(userId: string, loginAt: Date = new Date()): Promise<void> {
    if (!isValidUuid(userId)) {
      return
    }

    const client = this.getClient()
    if (client) {
      await client.user.updateMany({
        where: { id: userId },
        data: { lastLoginAt: loginAt },
      })
      return
    }

    const existing = this.memoryUsers.get(userId)
    if (existing) {
      existing.lastLoginAt = loginAt
      existing.updatedAt = loginAt
    }
  }

  // ============================================================================
  // AuthSession Operations (Multi-Device Rotating Refresh Sessions)
  // ============================================================================

  async createAuthSession(data: {
    id?: string | undefined
    userId: string
    userAgent?: string | undefined
    refreshTokenHash?: string | null | undefined
    expiresAt: Date
  }): Promise<StoredAuthSession> {
    const resolvedId = data.id && isValidUuid(data.id) ? data.id : randomUUID()
    const normalizedUserAgent = normalizeUserAgent(data.userAgent) ?? null
    const client = this.getClient()

    if (client) {
      const created = await client.authSession.create({
        data: {
          id: resolvedId,
          userId: data.userId,
          userAgent: normalizedUserAgent,
          refreshTokenHash: data.refreshTokenHash ?? null,
          expiresAt: data.expiresAt,
        },
      })
      return mapPrismaAuthSession(created)
    }

    const session: StoredAuthSession = {
      id: resolvedId,
      userId: data.userId,
      refreshTokenHash: data.refreshTokenHash ?? null,
      userAgent: normalizedUserAgent,
      revokedAt: null,
      createdAt: new Date(),
      expiresAt: data.expiresAt,
    }
    this.storeMemoryAuthSession(session)
    return session
  }

  async findAuthSessionById(sessionId: string): Promise<StoredAuthSession | null> {
    if (!isValidUuid(sessionId)) {
      return null
    }

    const client = this.getClient()
    if (client) {
      const found = await client.authSession.findUnique({ where: { id: sessionId } })
      return found ? mapPrismaAuthSession(found) : null
    }

    this.pruneExpiredMemorySessions()
    return this.memoryAuthSessions.get(sessionId) ?? null
  }

  async setAuthSessionRefreshHash(sessionId: string, refreshTokenHash: string): Promise<void> {
    if (!isValidUuid(sessionId)) {
      return
    }

    const client = this.getClient()
    if (client) {
      await client.authSession.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { refreshTokenHash },
      })
      return
    }

    const existing = this.memoryAuthSessions.get(sessionId)
    if (existing && existing.revokedAt === null) {
      existing.refreshTokenHash = refreshTokenHash
    }
  }

  async rotateAuthSessionRefreshHash(
    sessionId: string,
    expectedCurrentHash: string,
    nextHash: string,
  ): Promise<boolean> {
    const now = new Date()
    const client = this.getClient()

    if (client) {
      const result = await client.authSession.updateMany({
        where: {
          id: sessionId,
          refreshTokenHash: expectedCurrentHash,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          refreshTokenHash: nextHash,
        },
      })
      return result.count === 1
    }

    this.pruneExpiredMemorySessions()
    const existing = this.memoryAuthSessions.get(sessionId)
    if (
      !existing ||
      existing.revokedAt !== null ||
      existing.expiresAt.getTime() <= now.getTime() ||
      existing.refreshTokenHash !== expectedCurrentHash
    ) {
      return false
    }

    existing.refreshTokenHash = nextHash
    return true
  }

  async revokeAuthSession(sessionId: string): Promise<void> {
    if (!isValidUuid(sessionId)) {
      return
    }
    const revokedAt = new Date()
    const client = this.getClient()

    if (client) {
      await client.authSession.updateMany({
        where: { id: sessionId },
        data: {
          revokedAt,
          refreshTokenHash: null,
        },
      })
      return
    }

    const existing = this.memoryAuthSessions.get(sessionId)
    if (existing) {
      existing.revokedAt = revokedAt
      existing.refreshTokenHash = null
    }
  }

  /**
   * Revokes all active sessions for a user and returns their session IDs so callers can clear
   * active Redis `auth:rt:<sid>` keys in one step.
   */
  async revokeAllUserSessions(userId: string): Promise<string[]> {
    if (!isValidUuid(userId)) {
      return []
    }
    const revokedAt = new Date()
    const client = this.getClient()

    if (client) {
      return client.$transaction(async (tx) => {
        const activeSessions = await tx.authSession.findMany({
          where: {
            userId,
            revokedAt: null,
          },
          select: { id: true },
        })
        const sessionIds = activeSessions.map((entry) => entry.id)
        if (sessionIds.length > 0) {
          await tx.authSession.updateMany({
            where: {
              userId,
              revokedAt: null,
            },
            data: {
              revokedAt,
              refreshTokenHash: null,
            },
          })
        }
        return sessionIds
      })
    }

    const revokedIds: string[] = []
    for (const session of this.memoryAuthSessions.values()) {
      if (session.userId === userId && session.revokedAt === null) {
        session.revokedAt = revokedAt
        session.refreshTokenHash = null
        revokedIds.push(session.id)
      }
    }
    return revokedIds
  }

  // ============================================================================
  // UserOnboardingStep Operations (Server-Clamped Timestamps + Pre-Signup Merge)
  // ============================================================================

  async getUserOnboardingProgress(userId: string): Promise<ExplorationProgress> {
    if (!isValidUuid(userId)) {
      return createEmptyExplorationProgress()
    }

    const progress = createEmptyExplorationProgress()
    const client = this.getClient()

    if (client) {
      const [user, rows] = await Promise.all([
        client.user.findUnique({
          where: { id: userId },
          select: { firstSeenAt: true, onboardingCompletedAt: true },
        }),
        client.userOnboardingStep.findMany({
          where: { userId },
        }),
      ])

      for (const row of rows) {
        const parsed = ExplorationMilestoneSchema.safeParse(row.stepKey)
        if (parsed.success) {
          progress.steps[parsed.data] = row.completedAt.toISOString()
        }
      }
      progress.startedAt = user?.firstSeenAt ? user.firstSeenAt.toISOString() : null
      progress.completedAt = user?.onboardingCompletedAt ? user.onboardingCompletedAt.toISOString() : null
      return progress
    }

    const user = this.memoryUsers.get(userId)
    const stepMap = this.memoryOnboardingSteps.get(userId)
    if (stepMap) {
      for (const [stepKey, record] of stepMap) {
        progress.steps[stepKey] = record.completedAt.toISOString()
      }
    }
    progress.startedAt = user?.firstSeenAt ? user.firstSeenAt.toISOString() : null
    progress.completedAt = user?.onboardingCompletedAt ? user.onboardingCompletedAt.toISOString() : null
    return progress
  }

  /**
   * Idempotently merges onboarding steps for `userId`, clamping client timestamps to `[now - 30d, now + 5m]`
   * and computing `User.onboardingCompletedAt` strictly on the server once all 6 milestones are complete.
   */
  async syncUserOnboardingSteps(userId: string, input: OnboardingSyncInput): Promise<ExplorationProgress> {
    if (!isValidUuid(userId)) {
      return createEmptyExplorationProgress()
    }

    const now = new Date()
    const source = parseOnboardingSource(input.source)
    const clampedStartedAt = input.startedAt ? clampOnboardingTimestamp(input.startedAt, now) : null
    const client = this.getClient()

    if (client) {
      return client.$transaction(async (tx) => {
        if (input.steps.length > 0) {
          await tx.userOnboardingStep.createMany({
            data: input.steps.map((step) => ({
              userId,
              stepKey: step.stepKey,
              completedAt: clampOnboardingTimestamp(step.completedAt, now),
              source,
            })),
            skipDuplicates: true,
          })
        }

        const [user, allSteps] = await Promise.all([
          tx.user.findUnique({
            where: { id: userId },
            select: { firstSeenAt: true, onboardingCompletedAt: true },
          }),
          tx.userOnboardingStep.findMany({ where: { userId } }),
        ])

        const completedEntries: Array<{ stepKey: ExplorationMilestone; completedAt: Date }> = []
        for (const row of allSteps) {
          const parsed = ExplorationMilestoneSchema.safeParse(row.stepKey)
          if (parsed.success) {
            completedEntries.push({ stepKey: parsed.data, completedAt: row.completedAt })
          }
        }

        const { progress, nextFirstSeenAt, nextCompletedAt } = computeOnboardingState({
          completedEntries,
          currentFirstSeenAt: user?.firstSeenAt ?? null,
          currentCompletedAt: user?.onboardingCompletedAt ?? null,
          clampedStartedAt,
          now,
        })

        const needsUserUpdate =
          nextFirstSeenAt?.getTime() !== user?.firstSeenAt?.getTime() ||
          nextCompletedAt?.getTime() !== user?.onboardingCompletedAt?.getTime()

        if (user && needsUserUpdate) {
          await tx.user.update({
            where: { id: userId },
            data: {
              firstSeenAt: nextFirstSeenAt,
              onboardingCompletedAt: nextCompletedAt,
            },
          })
        }

        return progress
      })
    }

    let stepMap = this.memoryOnboardingSteps.get(userId)
    if (!stepMap) {
      stepMap = new Map<ExplorationMilestone, StoredOnboardingStep>()
      this.memoryOnboardingSteps.set(userId, stepMap)
    }

    for (const step of input.steps) {
      if (!stepMap.has(step.stepKey)) {
        stepMap.set(step.stepKey, {
          userId,
          stepKey: step.stepKey,
          completedAt: clampOnboardingTimestamp(step.completedAt, now),
          source,
        })
      }
    }

    const user = this.memoryUsers.get(userId)
    const { progress, nextFirstSeenAt, nextCompletedAt } = computeOnboardingState({
      completedEntries: Array.from(stepMap.values()),
      currentFirstSeenAt: user?.firstSeenAt ?? null,
      currentCompletedAt: user?.onboardingCompletedAt ?? null,
      clampedStartedAt,
      now,
    })

    if (user) {
      user.firstSeenAt = nextFirstSeenAt
      user.onboardingCompletedAt = nextCompletedAt
      user.updatedAt = now
    }

    return progress
  }

  // ============================================================================
  // AuthToken Operations (Single-Use Email Verification & Password Reset Tokens)
  // ============================================================================

  /**
   * Creates a new single-use AuthToken while invalidating all prior unconsumed tokens of the
   * same `type` for `userId` and opportunistically pruning expired tokens of that user.
   */
  async createAuthToken(data: {
    userId: string
    type: AuthTokenType
    tokenHash: string
    codeHash?: string | null | undefined
    expiresAt: Date
  }): Promise<StoredAuthToken> {
    const now = new Date()
    const client = this.getClient()

    if (client) {
      const [, , created] = await client.$transaction([
        client.authToken.updateMany({
          where: {
            userId: data.userId,
            type: data.type,
            consumedAt: null,
          },
          data: {
            consumedAt: now,
          },
        }),
        client.authToken.deleteMany({
          where: {
            userId: data.userId,
            expiresAt: { lte: now },
          },
        }),
        client.authToken.create({
          data: {
            id: randomUUID(),
            userId: data.userId,
            type: data.type,
            tokenHash: data.tokenHash,
            codeHash: data.codeHash ?? null,
            expiresAt: data.expiresAt,
          },
        }),
      ])

      return mapPrismaAuthToken(created, data.type)
    }

    for (const [id, existing] of this.memoryAuthTokens) {
      if (existing.userId === data.userId && existing.expiresAt.getTime() <= now.getTime()) {
        this.memoryAuthTokens.delete(id)
        continue
      }
      if (existing.userId === data.userId && existing.type === data.type && existing.consumedAt === null) {
        existing.consumedAt = now
      }
    }

    while (this.memoryAuthTokens.size >= MAX_MEMORY_AUTH_TOKENS) {
      const oldestKey = this.memoryAuthTokens.keys().next().value
      if (!oldestKey) break
      this.memoryAuthTokens.delete(oldestKey)
    }

    const token: StoredAuthToken = {
      id: randomUUID(),
      userId: data.userId,
      type: data.type,
      tokenHash: data.tokenHash,
      codeHash: data.codeHash ?? null,
      attempts: 0,
      expiresAt: data.expiresAt,
      consumedAt: null,
      createdAt: now,
    }
    this.memoryAuthTokens.set(token.id, token)
    return token
  }

  async findValidAuthTokenByHash(tokenHash: string, type: AuthTokenType): Promise<StoredAuthToken | null> {
    const now = new Date()
    const client = this.getClient()

    if (client) {
      const found = await client.authToken.findUnique({ where: { tokenHash } })
      if (
        !found ||
        found.type !== type ||
        found.consumedAt !== null ||
        found.expiresAt.getTime() <= now.getTime() ||
        found.attempts >= MAX_OTP_ATTEMPTS
      ) {
        return null
      }
      return mapPrismaAuthToken(found, type)
    }

    for (const token of this.memoryAuthTokens.values()) {
      if (
        token.tokenHash === tokenHash &&
        token.type === type &&
        token.consumedAt === null &&
        token.expiresAt.getTime() > now.getTime() &&
        token.attempts < MAX_OTP_ATTEMPTS
      ) {
        return token
      }
    }
    return null
  }

  async findLatestActiveAuthTokenForUser(userId: string, type: AuthTokenType): Promise<StoredAuthToken | null> {
    if (!isValidUuid(userId)) {
      return null
    }
    const now = new Date()
    const client = this.getClient()

    if (client) {
      const found = await client.authToken.findFirst({
        where: {
          userId,
          type,
          consumedAt: null,
          expiresAt: { gt: now },
          attempts: { lt: MAX_OTP_ATTEMPTS },
        },
        orderBy: { createdAt: 'desc' },
      })
      return found ? mapPrismaAuthToken(found, type) : null
    }

    let latest: StoredAuthToken | null = null
    for (const token of this.memoryAuthTokens.values()) {
      if (
        token.userId === userId &&
        token.type === type &&
        token.consumedAt === null &&
        token.expiresAt.getTime() > now.getTime() &&
        token.attempts < MAX_OTP_ATTEMPTS
      ) {
        if (!latest || token.createdAt.getTime() > latest.createdAt.getTime()) {
          latest = token
        }
      }
    }
    return latest
  }

  /**
   * Atomically reserves 1 OTP verification attempt on the latest active token before checking
   * the HMAC secret, closing concurrent burst bypasses of `MAX_OTP_ATTEMPTS (5)`.
   */
  async claimOtpAuthTokenAttempt(
    userId: string,
    type: AuthTokenType = AUTH_TOKEN_TYPES.EMAIL_VERIFICATION,
  ): Promise<StoredAuthToken | null> {
    if (!isValidUuid(userId)) {
      return null
    }
    const now = new Date()
    const client = this.getClient()

    if (client) {
      const rows = await client.$queryRaw<
        Array<{
          id: string
          userId: string
          type: string
          tokenHash: string
          codeHash: string | null
          attempts: number
          expiresAt: Date
          consumedAt: Date | null
          createdAt: Date
        }>
      >`
        WITH latest AS (
          SELECT "id"
          FROM "AuthToken"
          WHERE "userId" = CAST(${userId} AS text)
            AND "type" = CAST(${type} AS text)
            AND "consumedAt" IS NULL
            AND "expiresAt" > NOW()
            AND "attempts" < CAST(${MAX_OTP_ATTEMPTS} AS integer)
          ORDER BY "createdAt" DESC
          LIMIT 1
          FOR UPDATE
        )
        UPDATE "AuthToken" AS t
        SET "attempts" = t."attempts" + 1
        FROM latest
        WHERE t."id" = latest."id"
        RETURNING t."id", t."userId", t."type", t."tokenHash", t."codeHash", t."attempts", t."expiresAt", t."consumedAt", t."createdAt"
      `
      const row = rows[0]
      return row ? mapPrismaAuthToken(row, type) : null
    }

    let latest: StoredAuthToken | null = null
    for (const token of this.memoryAuthTokens.values()) {
      if (
        token.userId === userId &&
        token.type === type &&
        token.consumedAt === null &&
        token.expiresAt.getTime() > now.getTime() &&
        token.attempts < MAX_OTP_ATTEMPTS
      ) {
        if (!latest || token.createdAt.getTime() > latest.createdAt.getTime()) {
          latest = token
        }
      }
    }

    if (!latest) {
      return null
    }

    latest.attempts += 1
    return { ...latest }
  }

  async invalidateAuthToken(tokenId: string): Promise<void> {
    if (!isValidUuid(tokenId)) {
      return
    }
    const now = new Date()
    const client = this.getClient()

    if (client) {
      await client.authToken.updateMany({
        where: { id: tokenId, consumedAt: null },
        data: { consumedAt: now },
      })
      return
    }

    const existing = this.memoryAuthTokens.get(tokenId)
    if (existing && existing.consumedAt === null) {
      existing.consumedAt = now
    }
  }

  /**
   * Atomically consumes a valid single-use AuthToken (CAS on `consumedAt: null`),
   * returning `true` only to the single winning request under concurrency.
   */
  async consumeAuthToken(tokenId: string, options?: { allowAtMaxAttempts?: boolean }): Promise<boolean> {
    if (!isValidUuid(tokenId)) {
      return false
    }
    const now = new Date()
    const allowAtMax = options?.allowAtMaxAttempts === true
    const client = this.getClient()

    if (client) {
      const result = await client.authToken.updateMany({
        where: {
          id: tokenId,
          consumedAt: null,
          expiresAt: { gt: now },
          attempts: allowAtMax ? { lte: MAX_OTP_ATTEMPTS } : { lt: MAX_OTP_ATTEMPTS },
        },
        data: {
          consumedAt: now,
        },
      })
      return result.count === 1
    }

    const existing = this.memoryAuthTokens.get(tokenId)
    const attemptsExceeded = existing
      ? allowAtMax
        ? existing.attempts > MAX_OTP_ATTEMPTS
        : existing.attempts >= MAX_OTP_ATTEMPTS
      : true
    if (
      !existing ||
      existing.consumedAt !== null ||
      existing.expiresAt.getTime() <= now.getTime() ||
      attemptsExceeded
    ) {
      return false
    }
    existing.consumedAt = now
    return true
  }

  // ============================================================================
  // Social OAuth Account Links (provider subject -> User)
  // ============================================================================

  async findUserByOAuthAccount(provider: string, providerAccountId: string): Promise<StoredUser | null> {
    const client = this.getClient()
    if (client) {
      const link = await client.userOAuthAccount.findUnique({
        where: { provider_providerAccountId: { provider, providerAccountId } },
        include: { user: true },
      })
      return link ? mapPrismaUser(link.user) : null
    }

    const userId = this.memoryOAuthLinks.get(`${provider}:${providerAccountId}`)
    return userId ? (this.memoryUsers.get(userId) ?? null) : null
  }

  /** Idempotently links a provider subject to a user (unique per provider + subject). */
  async linkOAuthAccount(data: {
    userId: string
    provider: string
    providerAccountId: string
    email?: string | null | undefined
  }): Promise<void> {
    const client = this.getClient()
    if (client) {
      await client.userOAuthAccount.upsert({
        where: { provider_providerAccountId: { provider: data.provider, providerAccountId: data.providerAccountId } },
        update: {},
        create: {
          userId: data.userId,
          provider: data.provider,
          providerAccountId: data.providerAccountId,
          email: data.email ?? null,
        },
      })
      return
    }

    const key = `${data.provider}:${data.providerAccountId}`
    if (!this.memoryOAuthLinks.has(key) && this.memoryOAuthLinks.size >= MAX_MEMORY_USERS) {
      const oldest = this.memoryOAuthLinks.keys().next().value
      if (oldest !== undefined) {
        this.memoryOAuthLinks.delete(oldest)
      }
    }
    this.memoryOAuthLinks.set(key, data.userId)
  }

  /**
   * Enforces PostgreSQL Free-Tier retention: deletes expired/consumed AuthTokens,
   * stale/revoked AuthSessions, and unverified USER accounts past the grace window
   * (verified users and ADMIN accounts are never deleted).
   */
  async pruneExpiredAuthRecords(options: {
    expiredTokensBefore: Date
    staleSessionsBefore: Date
    unverifiedUsersBefore: Date
  }): Promise<{
    deletedTokens: number
    deletedSessions: number
    deletedUnverifiedUsers: number
  }> {
    const client = this.getClient()

    if (client) {
      const tokensResult = await client.authToken.deleteMany({
        where: {
          OR: [{ expiresAt: { lt: options.expiredTokensBefore } }, { consumedAt: { lt: options.expiredTokensBefore } }],
        },
      })

      const sessionsResult = await client.authSession.deleteMany({
        where: {
          OR: [{ expiresAt: { lt: options.staleSessionsBefore } }, { revokedAt: { lt: options.staleSessionsBefore } }],
        },
      })

      const usersResult = await client.user.deleteMany({
        where: {
          role: ROLES.USER,
          emailVerifiedAt: null,
          createdAt: { lt: options.unverifiedUsersBefore },
        },
      })

      return {
        deletedTokens: tokensResult.count,
        deletedSessions: sessionsResult.count,
        deletedUnverifiedUsers: usersResult.count,
      }
    }

    const expiredTokensBeforeMs = options.expiredTokensBefore.getTime()
    const staleSessionsBeforeMs = options.staleSessionsBefore.getTime()
    const unverifiedUsersBeforeMs = options.unverifiedUsersBefore.getTime()

    let deletedTokens = 0
    for (const [id, token] of this.memoryAuthTokens) {
      const isExpired = token.expiresAt.getTime() < expiredTokensBeforeMs
      const isConsumed = token.consumedAt !== null && token.consumedAt.getTime() < expiredTokensBeforeMs
      if (isExpired || isConsumed) {
        this.memoryAuthTokens.delete(id)
        deletedTokens += 1
      }
    }

    let deletedSessions = 0
    for (const [id, session] of this.memoryAuthSessions) {
      const isExpired = session.expiresAt.getTime() < staleSessionsBeforeMs
      const isRevoked = session.revokedAt !== null && session.revokedAt.getTime() < staleSessionsBeforeMs
      if (isExpired || isRevoked) {
        this.memoryAuthSessions.delete(id)
        deletedSessions += 1
      }
    }

    let deletedUnverifiedUsers = 0
    const deletedUserIds = new Set<string>()
    for (const [id, user] of this.memoryUsers) {
      if (
        user.role === ROLES.USER &&
        user.emailVerifiedAt === null &&
        user.createdAt.getTime() < unverifiedUsersBeforeMs
      ) {
        this.memoryUsers.delete(id)
        this.memoryUserIdByEmail.delete(user.email)
        this.memoryOnboardingSteps.delete(id)
        deletedUserIds.add(id)
        deletedUnverifiedUsers += 1
      }
    }

    if (deletedUserIds.size > 0) {
      for (const [id, session] of this.memoryAuthSessions) {
        if (deletedUserIds.has(session.userId)) {
          this.memoryAuthSessions.delete(id)
        }
      }
      for (const [id, token] of this.memoryAuthTokens) {
        if (deletedUserIds.has(token.userId)) {
          this.memoryAuthTokens.delete(id)
        }
      }
    }

    return {
      deletedTokens,
      deletedSessions,
      deletedUnverifiedUsers,
    }
  }
}
