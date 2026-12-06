import { randomUUID } from 'node:crypto'
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'
import {
  type ArticleMeta,
  type AuthTokenType,
  AuthTokenTypeEnum,
  createEmptyExplorationProgress,
  EXPLORATION_MILESTONES,
  type ExplorationMilestone,
  ExplorationMilestoneSchema,
  type ExplorationProgress,
  type KnowledgeCategory,
  KnowledgeCategoryEnum,
  type OnboardingStepSource,
  OnboardingStepSourceEnum,
  type OnboardingSyncInput,
  type PaginatedArticleMetricsQuery,
  type PaginatedArticleMetricsResponse,
  type PaginatedSystemEventsResponse,
  ROLES,
  type Role,
  RoleEnum,
  type SystemEventLogItem,
  type SystemEventsQuery,
  TelemetryEventTypeEnum,
  VisitorRoleTypeEnum,
} from '@repo/shared-schemas'
import { Pool } from 'pg'
import { hashPassword } from '../common/utils/password.util.js'
import { isValidUuid } from '../common/utils/uuid.util.js'
import { appConfig } from '../config/app.config.js'
import { databaseConfig, extractPostgresSchema } from '../config/database.config.js'
import { type Prisma, PrismaClient } from '../generated/prisma/client.js'
import { INITIAL_ARTICLE_SEEDS } from '../migrations/scripts/seed-data.js'
import {
  type AdminDatabaseStats,
  clampOnboardingTimestamp,
  MAX_OTP_ATTEMPTS,
  type StoredAuthSession,
  type StoredAuthToken,
  type StoredOnboardingStep,
  type StoredUser,
} from './prisma.types.js'

export type {
  AdminDatabaseStats,
  StoredAuthSession,
  StoredAuthToken,
  StoredOnboardingStep,
  StoredUser,
} from './prisma.types.js'
export { formatUserDisplayName, MAX_OTP_ATTEMPTS, toSessionProfile } from './prisma.types.js'

export const DEV_DEMO_ADMIN_EMAIL = 'admin@workfolio.dev'
export const DEV_DEMO_ADMIN_PASSWORD = 'WorkfolioAdmin2026!'
export const DEV_DEMO_USER_EMAIL = 'demo@workfolio.dev'
export const DEV_DEMO_USER_PASSWORD = 'WorkfolioDemo2026!'

const MAX_MEMORY_SYSTEM_EVENTS = 200
export const MAX_MEMORY_SESSIONS = 200
export const MAX_MEMORY_METRICS = 200
export const MAX_MEMORY_USERS = 200
export const MAX_MEMORY_AUTH_TOKENS = 400

/**
 * Explicit pg.Pool limits tuned for Render Free (512 MB RAM) + Neon Scale-to-Zero (5 min idle).
 * Keeping `max` low avoids PgBouncer saturation and memory spikes, `idleTimeoutMillis` releases
 * idle sockets so Neon can auto-suspend, and `connectionTimeoutMillis` tolerates cold-start wake-ups.
 */
export const PG_POOL_MAX_CONNECTIONS = 5
export const PG_POOL_IDLE_TIMEOUT_MS = 30_000
export const PG_POOL_CONNECTION_TIMEOUT_MS = 10_000

const SEEDED_METRIC_SLUGS = new Set(INITIAL_ARTICLE_SEEDS.map((item) => item.slug))

function parseKnowledgeCategory(raw: unknown, fallback: KnowledgeCategory = 'others'): KnowledgeCategory {
  const parsed = KnowledgeCategoryEnum.safeParse(raw)
  return parsed.success ? parsed.data : fallback
}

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

function buildOffsetMetricsPage(
  items: ArticleMeta[],
  total: number,
  query: Pick<PaginatedArticleMetricsQuery, 'limit' | 'offset'>,
): PaginatedArticleMetricsResponse {
  const consumed = query.offset + items.length
  const hasMore = consumed < total
  return {
    items,
    total,
    limit: query.limit,
    offset: query.offset,
    hasMore,
    nextOffset: hasMore ? consumed : null,
  }
}

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name)
  private client: PrismaClient | null = null
  private pool: Pool | null = null
  private dbConnected = false

  // Resilient in-memory fallback stores (used when DATABASE_URL is absent or during isolated tests)
  private readonly memoryUsers = new Map<string, StoredUser>()
  private readonly memoryUserIdByEmail = new Map<string, string>()
  private readonly memoryAuthSessions = new Map<string, StoredAuthSession>()
  private readonly memoryOnboardingSteps = new Map<string, Map<ExplorationMilestone, StoredOnboardingStep>>()
  private readonly memoryAuthTokens = new Map<string, StoredAuthToken>()
  private readonly memoryMetrics = new Map<string, ArticleMeta>()
  private readonly memoryEvents: SystemEventLogItem[] = []

  constructor() {
    const now = new Date().toISOString()
    for (const item of INITIAL_ARTICLE_SEEDS) {
      this.memoryMetrics.set(item.slug, {
        slug: item.slug,
        category: item.category,
        viewsCount: item.viewsCount,
        helpfulCount: item.helpfulCount,
        updatedAt: now,
      })
    }
  }

  async onModuleInit(): Promise<void> {
    if (!databaseConfig.isConfigured || !databaseConfig.databaseUrl) {
      this.logger.warn('DATABASE_URL not set — using resilient in-memory store with Prisma schema contract')
      await this.seedDevDemoAccountsIfAllowed()
      return
    }

    try {
      const pool = new Pool({
        connectionString: databaseConfig.databaseUrl,
        max: PG_POOL_MAX_CONNECTIONS,
        idleTimeoutMillis: PG_POOL_IDLE_TIMEOUT_MS,
        connectionTimeoutMillis: PG_POOL_CONNECTION_TIMEOUT_MS,
      })
      pool.on('error', (error) => {
        this.logger.warn(`PostgreSQL pool error: ${error.message}`)
      })

      const schema = extractPostgresSchema(databaseConfig.databaseUrl)
      const adapter = schema ? new PrismaPg(pool, { schema }) : new PrismaPg(pool)
      const client = new PrismaClient({
        adapter,
        log: ['error', 'warn'],
      })

      this.pool = pool
      this.client = client

      await client.$connect()
      await client.$queryRaw`SELECT 1`
      this.dbConnected = true
      this.logger.log('Connected to PostgreSQL via Prisma 7 ORM (pg adapter)')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      this.logger.warn(`PostgreSQL connection unavailable (${message}) — falling back to resilient in-memory store`)
      await this.disconnectClient()
    }

    await this.seedDevDemoAccountsIfAllowed()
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

  async onModuleDestroy(): Promise<void> {
    await this.disconnectClient()
  }

  private async disconnectClient(): Promise<void> {
    this.dbConnected = false
    const client = this.client
    const pool = this.pool
    this.client = null
    this.pool = null

    if (client) {
      try {
        await client.$disconnect()
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error'
        this.logger.warn(`Prisma disconnect warning: ${message}`)
      }
    }

    if (pool) {
      try {
        await pool.end()
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error'
        this.logger.warn(`PostgreSQL pool shutdown warning: ${message}`)
      }
    }
  }

  isDatabaseConnected(): boolean {
    return this.dbConnected
  }

  getMemoryStoreStats(): { users: number; sessions: number; metrics: number; events: number } {
    this.pruneExpiredMemorySessions()
    const activeAuthSessions = this.countActiveMemoryAuthSessions()
    return {
      users: this.memoryUsers.size,
      sessions: activeAuthSessions,
      metrics: this.memoryMetrics.size,
      events: this.memoryEvents.length,
    }
  }

  async getAdminDatabaseStats(): Promise<AdminDatabaseStats> {
    if (this.dbConnected && this.client) {
      try {
        const now = new Date()
        const [sizeRows, usersCount, activeSessionsCount, articleMetricsCount, systemEventsCount] = await Promise.all([
          this.client.$queryRaw<Array<{ size_bytes: bigint | number | string | null }>>`
              SELECT pg_database_size(current_database()) AS size_bytes
            `.catch(() => [] as Array<{ size_bytes: bigint | number | string | null }>),
          this.client.user.count(),
          this.client.authSession.count({
            where: {
              revokedAt: null,
              expiresAt: { gt: now },
            },
          }),
          this.client.articleMetrics.count(),
          this.client.systemEventLog.count(),
        ])

        const rawSize = sizeRows[0]?.size_bytes
        const parsedSize =
          typeof rawSize === 'bigint'
            ? Number(rawSize)
            : typeof rawSize === 'number'
              ? rawSize
              : typeof rawSize === 'string'
                ? Number.parseInt(rawSize, 10)
                : null

        return {
          mode: 'postgresql',
          databaseSizeBytes: parsedSize !== null && Number.isFinite(parsedSize) ? parsedSize : null,
          usersCount,
          activeSessionsCount,
          sessionsCount: activeSessionsCount,
          articleMetricsCount,
          systemEventsCount,
        }
      } catch (err) {
        this.logger.warn(`Prisma getAdminDatabaseStats fallback: ${String(err)}`)
      }
    }

    const fallback = this.getMemoryStoreStats()
    return {
      mode: 'in-memory-fallback',
      databaseSizeBytes: null,
      usersCount: fallback.users,
      activeSessionsCount: fallback.sessions,
      sessionsCount: fallback.sessions,
      articleMetricsCount: fallback.metrics,
      systemEventsCount: fallback.events,
    }
  }

  private countActiveMemoryAuthSessions(): number {
    const nowMs = Date.now()
    let count = 0
    for (const [id, session] of this.memoryAuthSessions) {
      if (session.expiresAt.getTime() <= nowMs) {
        this.memoryAuthSessions.delete(id)
        continue
      }
      if (session.revokedAt === null) {
        count += 1
      }
    }
    return count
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

  private storeMemoryMetric(slug: string, metric: ArticleMeta): void {
    if (!this.memoryMetrics.has(slug) && this.memoryMetrics.size >= MAX_MEMORY_METRICS) {
      for (const existingSlug of this.memoryMetrics.keys()) {
        if (!SEEDED_METRIC_SLUGS.has(existingSlug)) {
          this.memoryMetrics.delete(existingSlug)
          break
        }
      }
    }
    this.memoryMetrics.set(slug, metric)
  }

  // ============================================================================
  // User Repository
  // ============================================================================

  private mapPrismaUser(row: {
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

    if (this.dbConnected && this.client) {
      const created = await this.client.user.create({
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
      return this.mapPrismaUser(created)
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

    if (this.dbConnected && this.client) {
      const found = await this.client.user.findUnique({ where: { email: normalizedEmail } })
      return found ? this.mapPrismaUser(found) : null
    }

    const id = this.memoryUserIdByEmail.get(normalizedEmail)
    return id ? (this.memoryUsers.get(id) ?? null) : null
  }

  async findUserById(userId: string): Promise<StoredUser | null> {
    if (!isValidUuid(userId)) {
      return null
    }

    if (this.dbConnected && this.client) {
      const found = await this.client.user.findUnique({ where: { id: userId } })
      return found ? this.mapPrismaUser(found) : null
    }

    return this.memoryUsers.get(userId) ?? null
  }

  async markUserEmailVerified(userId: string, verifiedAt: Date = new Date()): Promise<StoredUser | null> {
    if (!isValidUuid(userId)) {
      return null
    }

    if (this.dbConnected && this.client) {
      await this.client.user.updateMany({
        where: { id: userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: verifiedAt },
      })
      const user = await this.client.user.findUnique({ where: { id: userId } })
      return user ? this.mapPrismaUser(user) : null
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

    if (this.dbConnected && this.client) {
      const updated = await this.client.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          passwordChangedAt: changedAt,
        },
      })
      return this.mapPrismaUser(updated)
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

    if (this.dbConnected && this.client) {
      await this.client.user.updateMany({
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
  // AuthSession Repository (Multi-Device Rotating Refresh Sessions)
  // ============================================================================

  async createAuthSession(data: {
    id?: string | undefined
    userId: string
    userAgent?: string | undefined
    refreshTokenHash?: string | null | undefined
    expiresAt: Date
  }): Promise<StoredAuthSession> {
    const resolvedId = data.id && isValidUuid(data.id) ? data.id : randomUUID()

    if (this.dbConnected && this.client) {
      const created = await this.client.authSession.create({
        data: {
          id: resolvedId,
          userId: data.userId,
          userAgent: data.userAgent ?? null,
          refreshTokenHash: data.refreshTokenHash ?? null,
          expiresAt: data.expiresAt,
        },
      })
      return {
        id: created.id,
        userId: created.userId,
        refreshTokenHash: created.refreshTokenHash,
        userAgent: created.userAgent,
        revokedAt: created.revokedAt,
        createdAt: created.createdAt,
        expiresAt: created.expiresAt,
      }
    }

    const session: StoredAuthSession = {
      id: resolvedId,
      userId: data.userId,
      refreshTokenHash: data.refreshTokenHash ?? null,
      userAgent: data.userAgent ?? null,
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

    if (this.dbConnected && this.client) {
      const found = await this.client.authSession.findUnique({ where: { id: sessionId } })
      if (!found) {
        return null
      }
      return {
        id: found.id,
        userId: found.userId,
        refreshTokenHash: found.refreshTokenHash,
        userAgent: found.userAgent,
        revokedAt: found.revokedAt,
        createdAt: found.createdAt,
        expiresAt: found.expiresAt,
      }
    }

    this.pruneExpiredMemorySessions()
    return this.memoryAuthSessions.get(sessionId) ?? null
  }

  async setAuthSessionRefreshHash(sessionId: string, refreshTokenHash: string): Promise<void> {
    if (!isValidUuid(sessionId)) {
      return
    }

    if (this.dbConnected && this.client) {
      await this.client.authSession.updateMany({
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

    if (this.dbConnected && this.client) {
      const result = await this.client.authSession.updateMany({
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

    if (this.dbConnected && this.client) {
      await this.client.authSession.updateMany({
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

    if (this.dbConnected && this.client) {
      const activeSessions = await this.client.authSession.findMany({
        where: {
          userId,
          revokedAt: null,
        },
        select: { id: true },
      })
      const sessionIds = activeSessions.map((entry) => entry.id)
      if (sessionIds.length > 0) {
        await this.client.authSession.updateMany({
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
  // UserOnboardingStep Repository (Server-Clamped Timestamps + Pre-Signup Merge)
  // ============================================================================

  async getUserOnboardingProgress(userId: string): Promise<ExplorationProgress> {
    if (!isValidUuid(userId)) {
      return createEmptyExplorationProgress()
    }

    const progress = createEmptyExplorationProgress()

    if (this.dbConnected && this.client) {
      const [user, rows] = await Promise.all([
        this.client.user.findUnique({
          where: { id: userId },
          select: { firstSeenAt: true, onboardingCompletedAt: true },
        }),
        this.client.userOnboardingStep.findMany({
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

    if (this.dbConnected && this.client) {
      if (input.steps.length > 0) {
        await this.client.userOnboardingStep.createMany({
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
        this.client.user.findUnique({
          where: { id: userId },
          select: { firstSeenAt: true, onboardingCompletedAt: true },
        }),
        this.client.userOnboardingStep.findMany({ where: { userId } }),
      ])

      const completedStepSet = new Set<ExplorationMilestone>()
      let earliestStepDate: Date | null = null
      let latestStepDate: Date | null = null

      for (const row of allSteps) {
        const parsed = ExplorationMilestoneSchema.safeParse(row.stepKey)
        if (!parsed.success) continue
        completedStepSet.add(parsed.data)
        if (!earliestStepDate || row.completedAt.getTime() < earliestStepDate.getTime()) {
          earliestStepDate = row.completedAt
        }
        if (!latestStepDate || row.completedAt.getTime() > latestStepDate.getTime()) {
          latestStepDate = row.completedAt
        }
      }

      const candidateStarts = [user?.firstSeenAt ?? null, clampedStartedAt, earliestStepDate].filter(
        (d): d is Date => d !== null,
      )
      const nextFirstSeenAt =
        candidateStarts.length > 0 ? candidateStarts.reduce((a, b) => (a.getTime() <= b.getTime() ? a : b)) : null

      const allCompleted = EXPLORATION_MILESTONES.every((step) => completedStepSet.has(step))
      const nextCompletedAt = allCompleted ? (user?.onboardingCompletedAt ?? latestStepDate ?? now) : null

      const needsUserUpdate =
        nextFirstSeenAt?.getTime() !== user?.firstSeenAt?.getTime() ||
        nextCompletedAt?.getTime() !== user?.onboardingCompletedAt?.getTime()

      if (user && needsUserUpdate) {
        await this.client.user.update({
          where: { id: userId },
          data: {
            firstSeenAt: nextFirstSeenAt,
            onboardingCompletedAt: nextCompletedAt,
          },
        })
      }

      const result = createEmptyExplorationProgress()
      for (const row of allSteps) {
        const parsed = ExplorationMilestoneSchema.safeParse(row.stepKey)
        if (parsed.success) {
          result.steps[parsed.data] = row.completedAt.toISOString()
        }
      }
      result.startedAt = nextFirstSeenAt ? nextFirstSeenAt.toISOString() : null
      result.completedAt = nextCompletedAt ? nextCompletedAt.toISOString() : null
      return result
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
    let earliestStepDate: Date | null = null
    let latestStepDate: Date | null = null
    for (const record of stepMap.values()) {
      if (!earliestStepDate || record.completedAt.getTime() < earliestStepDate.getTime()) {
        earliestStepDate = record.completedAt
      }
      if (!latestStepDate || record.completedAt.getTime() > latestStepDate.getTime()) {
        latestStepDate = record.completedAt
      }
    }

    const candidateStarts = [user?.firstSeenAt ?? null, clampedStartedAt, earliestStepDate].filter(
      (d): d is Date => d !== null,
    )
    const nextFirstSeenAt =
      candidateStarts.length > 0 ? candidateStarts.reduce((a, b) => (a.getTime() <= b.getTime() ? a : b)) : null

    const allCompleted = EXPLORATION_MILESTONES.every((step) => stepMap.has(step))
    const nextCompletedAt = allCompleted ? (user?.onboardingCompletedAt ?? latestStepDate ?? now) : null

    if (user) {
      user.firstSeenAt = nextFirstSeenAt
      user.onboardingCompletedAt = nextCompletedAt
      user.updatedAt = now
    }

    const result = createEmptyExplorationProgress()
    for (const [stepKey, record] of stepMap) {
      result.steps[stepKey] = record.completedAt.toISOString()
    }
    result.startedAt = nextFirstSeenAt ? nextFirstSeenAt.toISOString() : null
    result.completedAt = nextCompletedAt ? nextCompletedAt.toISOString() : null
    return result
  }

  // ============================================================================
  // AuthToken Repository (Single-Use Email Verification & Password Reset Tokens)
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

    if (this.dbConnected && this.client) {
      const [, , created] = await this.client.$transaction([
        this.client.authToken.updateMany({
          where: {
            userId: data.userId,
            type: data.type,
            consumedAt: null,
          },
          data: {
            consumedAt: now,
          },
        }),
        this.client.authToken.deleteMany({
          where: {
            userId: data.userId,
            expiresAt: { lte: now },
          },
        }),
        this.client.authToken.create({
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

      return {
        id: created.id,
        userId: created.userId,
        type: parseAuthTokenType(created.type, data.type),
        tokenHash: created.tokenHash,
        codeHash: created.codeHash,
        attempts: created.attempts,
        expiresAt: created.expiresAt,
        consumedAt: created.consumedAt,
        createdAt: created.createdAt,
      }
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

    if (this.dbConnected && this.client) {
      const found = await this.client.authToken.findUnique({ where: { tokenHash } })
      if (
        !found ||
        found.type !== type ||
        found.consumedAt !== null ||
        found.expiresAt.getTime() <= now.getTime() ||
        found.attempts >= MAX_OTP_ATTEMPTS
      ) {
        return null
      }
      return {
        id: found.id,
        userId: found.userId,
        type: parseAuthTokenType(found.type, type),
        tokenHash: found.tokenHash,
        codeHash: found.codeHash,
        attempts: found.attempts,
        expiresAt: found.expiresAt,
        consumedAt: found.consumedAt,
        createdAt: found.createdAt,
      }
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

    if (this.dbConnected && this.client) {
      const found = await this.client.authToken.findFirst({
        where: {
          userId,
          type,
          consumedAt: null,
          expiresAt: { gt: now },
          attempts: { lt: MAX_OTP_ATTEMPTS },
        },
        orderBy: { createdAt: 'desc' },
      })
      if (!found) {
        return null
      }
      return {
        id: found.id,
        userId: found.userId,
        type: parseAuthTokenType(found.type, type),
        tokenHash: found.tokenHash,
        codeHash: found.codeHash,
        attempts: found.attempts,
        expiresAt: found.expiresAt,
        consumedAt: found.consumedAt,
        createdAt: found.createdAt,
      }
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
   * Increments OTP verification failure counter and auto-invalidates (`consumedAt = now`)
   * once `attempts >= MAX_OTP_ATTEMPTS (5)`.
   */
  async incrementAuthTokenAttempts(tokenId: string): Promise<{ attempts: number; invalidated: boolean }> {
    if (!isValidUuid(tokenId)) {
      return { attempts: MAX_OTP_ATTEMPTS, invalidated: true }
    }
    const now = new Date()

    if (this.dbConnected && this.client) {
      const updated = await this.client.authToken.update({
        where: { id: tokenId },
        data: { attempts: { increment: 1 } },
        select: { attempts: true },
      })
      const invalidated = updated.attempts >= MAX_OTP_ATTEMPTS
      if (invalidated) {
        await this.client.authToken.updateMany({
          where: { id: tokenId, consumedAt: null },
          data: { consumedAt: now },
        })
      }
      return { attempts: updated.attempts, invalidated }
    }

    const existing = this.memoryAuthTokens.get(tokenId)
    if (!existing) {
      return { attempts: MAX_OTP_ATTEMPTS, invalidated: true }
    }
    existing.attempts += 1
    const invalidated = existing.attempts >= MAX_OTP_ATTEMPTS
    if (invalidated && existing.consumedAt === null) {
      existing.consumedAt = now
    }
    return { attempts: existing.attempts, invalidated }
  }

  /**
   * Atomically consumes a valid single-use AuthToken (CAS on `consumedAt: null`),
   * returning `true` only to the single winning request under concurrency.
   */
  async consumeAuthToken(tokenId: string): Promise<boolean> {
    if (!isValidUuid(tokenId)) {
      return false
    }
    const now = new Date()

    if (this.dbConnected && this.client) {
      const result = await this.client.authToken.updateMany({
        where: {
          id: tokenId,
          consumedAt: null,
          expiresAt: { gt: now },
          attempts: { lt: MAX_OTP_ATTEMPTS },
        },
        data: {
          consumedAt: now,
        },
      })
      return result.count === 1
    }

    const existing = this.memoryAuthTokens.get(tokenId)
    if (
      !existing ||
      existing.consumedAt !== null ||
      existing.expiresAt.getTime() <= now.getTime() ||
      existing.attempts >= MAX_OTP_ATTEMPTS
    ) {
      return false
    }
    existing.consumedAt = now
    return true
  }

  // ============================================================================
  // ArticleMetrics & SystemEventLog Repositories
  // ============================================================================

  async getAllArticleMetrics(): Promise<ArticleMeta[]> {
    if (this.dbConnected && this.client) {
      try {
        const rows = await this.client.articleMetrics.findMany({
          orderBy: { slug: 'asc' },
        })
        if (rows.length > 0) {
          return rows.map((r) => ({
            slug: r.slug,
            category: parseKnowledgeCategory(r.category),
            viewsCount: r.viewsCount,
            helpfulCount: r.helpfulCount,
            updatedAt: r.updatedAt.toISOString(),
          }))
        }
      } catch (err) {
        this.logger.warn(`Prisma getAllArticleMetrics fallback: ${String(err)}`)
      }
    }

    return Array.from(this.memoryMetrics.values())
  }

  async getArticleMetricBySlug(slug: string, fallbackCategory: KnowledgeCategory): Promise<ArticleMeta> {
    if (this.dbConnected && this.client) {
      try {
        const row = await this.client.articleMetrics.findUnique({ where: { slug } })
        if (row) {
          return {
            slug: row.slug,
            category: parseKnowledgeCategory(row.category, fallbackCategory),
            viewsCount: row.viewsCount,
            helpfulCount: row.helpfulCount,
            updatedAt: row.updatedAt.toISOString(),
          }
        }
      } catch (err) {
        this.logger.warn(`Prisma getArticleMetricBySlug fallback: ${String(err)}`)
      }
    }

    const existing = this.memoryMetrics.get(slug)
    return (
      existing ?? {
        slug,
        category: fallbackCategory,
        viewsCount: 0,
        helpfulCount: 0,
        updatedAt: new Date().toISOString(),
      }
    )
  }

  async getPaginatedArticleMetrics(query: PaginatedArticleMetricsQuery): Promise<PaginatedArticleMetricsResponse> {
    const sortBy = query.sortBy ?? 'viewsCount'

    if (this.dbConnected && this.client) {
      try {
        const where = query.category ? { category: query.category } : {}
        const orderBy =
          sortBy === 'helpfulCount'
            ? [{ helpfulCount: 'desc' as const }, { viewsCount: 'desc' as const }, { slug: 'asc' as const }]
            : [{ viewsCount: 'desc' as const }, { helpfulCount: 'desc' as const }, { slug: 'asc' as const }]

        const [rows, total, allRowsCount] = await Promise.all([
          this.client.articleMetrics.findMany({
            where,
            orderBy,
            take: query.limit,
            skip: query.offset,
          }),
          this.client.articleMetrics.count({ where }),
          query.category ? this.client.articleMetrics.count() : Promise.resolve(1),
        ])
        if (total > 0 || (query.category && allRowsCount > 0)) {
          const items: ArticleMeta[] = rows.map((r) => ({
            slug: r.slug,
            category: parseKnowledgeCategory(r.category),
            viewsCount: r.viewsCount,
            helpfulCount: r.helpfulCount,
            updatedAt: r.updatedAt.toISOString(),
          }))
          return buildOffsetMetricsPage(items, total, query)
        }
      } catch (err) {
        this.logger.warn(`Prisma getPaginatedArticleMetrics fallback: ${String(err)}`)
      }
    }

    const filtered = query.category
      ? Array.from(this.memoryMetrics.values()).filter((item) => item.category === query.category)
      : Array.from(this.memoryMetrics.values())

    const sorted = filtered.sort((a, b) => {
      const primaryDiff = sortBy === 'helpfulCount' ? b.helpfulCount - a.helpfulCount : b.viewsCount - a.viewsCount
      if (primaryDiff !== 0) {
        return primaryDiff
      }
      return a.slug.localeCompare(b.slug)
    })
    const items = sorted.slice(query.offset, query.offset + query.limit)
    return buildOffsetMetricsPage(items, sorted.length, query)
  }

  async incrementArticleView(slug: string, category: KnowledgeCategory): Promise<ArticleMeta> {
    if (this.dbConnected && this.client) {
      try {
        const updated = await this.client.articleMetrics.upsert({
          where: { slug },
          update: {
            viewsCount: { increment: 1 },
          },
          create: {
            slug,
            category,
            viewsCount: 1,
            helpfulCount: 0,
          },
        })
        return {
          slug: updated.slug,
          category: parseKnowledgeCategory(updated.category, category),
          viewsCount: updated.viewsCount,
          helpfulCount: updated.helpfulCount,
          updatedAt: updated.updatedAt.toISOString(),
        }
      } catch (err) {
        this.logger.warn(`Prisma incrementArticleView fallback: ${String(err)}`)
      }
    }

    const existing = this.memoryMetrics.get(slug)
    const next: ArticleMeta = {
      slug,
      category: existing?.category ?? category,
      viewsCount: (existing?.viewsCount ?? 0) + 1,
      helpfulCount: existing?.helpfulCount ?? 0,
      updatedAt: new Date().toISOString(),
    }
    this.storeMemoryMetric(slug, next)
    return next
  }

  async incrementArticleHelpful(slug: string, category: KnowledgeCategory): Promise<ArticleMeta> {
    if (this.dbConnected && this.client) {
      try {
        const updated = await this.client.articleMetrics.upsert({
          where: { slug },
          update: {
            helpfulCount: { increment: 1 },
          },
          create: {
            slug,
            category,
            viewsCount: 1,
            helpfulCount: 1,
          },
        })
        return {
          slug: updated.slug,
          category: parseKnowledgeCategory(updated.category, category),
          viewsCount: updated.viewsCount,
          helpfulCount: updated.helpfulCount,
          updatedAt: updated.updatedAt.toISOString(),
        }
      } catch (err) {
        this.logger.warn(`Prisma incrementArticleHelpful fallback: ${String(err)}`)
      }
    }

    const existing = this.memoryMetrics.get(slug)
    const next: ArticleMeta = {
      slug,
      category: existing?.category ?? category,
      viewsCount: existing?.viewsCount ?? 1,
      helpfulCount: (existing?.helpfulCount ?? 0) + 1,
      updatedAt: new Date().toISOString(),
    }
    this.storeMemoryMetric(slug, next)
    return next
  }

  private toPublicSystemEventItem(
    id: string,
    eventType: string,
    payload: unknown,
    createdAt: Date,
  ): SystemEventLogItem | null {
    const parsedType = TelemetryEventTypeEnum.safeParse(eventType)
    if (!parsedType.success) {
      return null
    }

    const record =
      typeof payload === 'object' && payload !== null && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : null

    const message =
      typeof record?.message === 'string' && record.message.trim().length > 0 ? record.message : parsedType.data
    const parsedRole = VisitorRoleTypeEnum.safeParse(record?.actorRole)
    const actorRole = parsedRole.success ? parsedRole.data : undefined
    const slug = typeof record?.slug === 'string' && record.slug.trim().length > 0 ? record.slug : undefined

    return {
      id,
      type: parsedType.data,
      message,
      ...(actorRole ? { actorRole } : {}),
      ...(slug ? { slug } : {}),
      createdAt: createdAt.toISOString(),
    }
  }

  async logSystemEvent(eventType: string, payload: Record<string, unknown>): Promise<void> {
    const now = new Date()
    const eventId = isValidUuid(payload.id) ? payload.id : randomUUID()
    const inMemoryItem = this.toPublicSystemEventItem(eventId, eventType, payload, now)
    if (inMemoryItem) {
      this.memoryEvents.unshift(inMemoryItem)
      if (this.memoryEvents.length > MAX_MEMORY_SYSTEM_EVENTS) {
        this.memoryEvents.pop()
      }
    }

    if (!this.dbConnected || !this.client) {
      return
    }
    try {
      const jsonPayload = JSON.parse(JSON.stringify(payload)) as Prisma.InputJsonValue
      await this.client.systemEventLog.create({
        data: {
          id: eventId,
          eventType,
          payload: jsonPayload,
        },
      })
    } catch (err) {
      this.logger.warn(`Prisma logSystemEvent fallback: ${String(err)}`)
    }
  }

  async getCursorPaginatedSystemEvents(query: SystemEventsQuery): Promise<PaginatedSystemEventsResponse> {
    if (this.dbConnected && this.client) {
      try {
        const rows = await this.client.systemEventLog.findMany({
          ...(query.eventType ? { where: { eventType: query.eventType } } : {}),
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: query.limit + 1,
          ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        })
        const hasMore = rows.length > query.limit
        const pageRows = hasMore ? rows.slice(0, query.limit) : rows
        const items = pageRows
          .map((row) => this.toPublicSystemEventItem(row.id, row.eventType, row.payload, row.createdAt))
          .filter((item): item is SystemEventLogItem => item !== null)
        const lastRow = pageRows.at(-1)
        return {
          items,
          limit: query.limit,
          hasMore,
          nextCursor: hasMore && lastRow ? lastRow.id : null,
        }
      } catch (err) {
        this.logger.warn(`Prisma getCursorPaginatedSystemEvents fallback: ${String(err)}`)
      }
    }

    const filteredEvents = query.eventType
      ? this.memoryEvents.filter((item) => item.type === query.eventType)
      : this.memoryEvents

    let startIndex = 0
    if (query.cursor) {
      const cursorIndex = filteredEvents.findIndex((item) => item.id === query.cursor)
      if (cursorIndex === -1) {
        return {
          items: [],
          limit: query.limit,
          hasMore: false,
          nextCursor: null,
        }
      }
      startIndex = cursorIndex + 1
    }

    const sliced = filteredEvents.slice(startIndex, startIndex + query.limit + 1)
    const hasMore = sliced.length > query.limit
    const items = hasMore ? sliced.slice(0, query.limit) : sliced
    return {
      items,
      limit: query.limit,
      hasMore,
      nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
    }
  }
}
