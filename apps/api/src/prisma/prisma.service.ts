import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'
import type {
  ArticleMeta,
  AuthTokenType,
  ExplorationProgress,
  KnowledgeCategory,
  OnboardingSyncInput,
  PaginatedArticleMetricsQuery,
  PaginatedArticleMetricsResponse,
  PaginatedSystemEventsResponse,
  Role,
  SystemEventsQuery,
} from '@repo/shared-schemas'
import { Pool } from 'pg'
import { databaseConfig, extractPostgresSchema } from '../config/database.config.js'
import { PrismaClient } from '../generated/prisma/client.js'
import type { AdminDatabaseStats, StoredAuthSession, StoredAuthToken, StoredUser } from './prisma.types.js'
import {
  AuthRepository,
  DEV_DEMO_ADMIN_EMAIL,
  DEV_DEMO_ADMIN_PASSWORD,
  DEV_DEMO_USER_EMAIL,
  DEV_DEMO_USER_PASSWORD,
  MAX_MEMORY_AUTH_TOKENS,
  MAX_MEMORY_SESSIONS,
  MAX_MEMORY_USERS,
} from './repositories/auth.repository.js'
import { KnowledgeMetricsRepository, MAX_MEMORY_METRICS } from './repositories/knowledge-metrics.repository.js'
import { MAX_MEMORY_SYSTEM_EVENTS, SystemEventsRepository } from './repositories/system-events.repository.js'

export type {
  AdminDatabaseStats,
  PrismaClientAccessor,
  StoredAuthSession,
  StoredAuthToken,
  StoredOnboardingStep,
  StoredUser,
} from './prisma.types.js'
export { formatUserDisplayName, MAX_OTP_ATTEMPTS, toSessionProfile } from './prisma.types.js'
export {
  AuthRepository,
  DEV_DEMO_ADMIN_EMAIL,
  DEV_DEMO_ADMIN_PASSWORD,
  DEV_DEMO_USER_EMAIL,
  DEV_DEMO_USER_PASSWORD,
  KnowledgeMetricsRepository,
  MAX_MEMORY_AUTH_TOKENS,
  MAX_MEMORY_METRICS,
  MAX_MEMORY_SESSIONS,
  MAX_MEMORY_SYSTEM_EVENTS,
  MAX_MEMORY_USERS,
  SystemEventsRepository,
}

/**
 * Explicit pg.Pool limits tuned for Render Free (512 MB RAM) + Neon Scale-to-Zero (5 min idle).
 * Keeping `max` low avoids PgBouncer saturation and memory spikes, `idleTimeoutMillis` releases
 * idle sockets so Neon can auto-suspend, and `connectionTimeoutMillis` tolerates cold-start wake-ups.
 */
export const PG_POOL_MAX_CONNECTIONS = 5
export const PG_POOL_IDLE_TIMEOUT_MS = 30_000
export const PG_POOL_CONNECTION_TIMEOUT_MS = 15_000
export const DB_RECONNECT_COOLDOWN_MS = 60_000

/**
 * Manages the Prisma 7 + `@prisma/adapter-pg` connection lifecycle and composes focused domain repositories
 * (`auth`, `knowledge`, `events`) with resilient In-Memory fallback parity when `DATABASE_URL` is absent.
 */
@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name)
  private client: PrismaClient | null = null
  private pool: Pool | null = null
  private dbConnected = false
  private isShuttingDown = false
  private lastReconnectAttemptAt = 0
  private reconnectInFlight: Promise<boolean> | null = null

  readonly auth: AuthRepository
  readonly knowledge: KnowledgeMetricsRepository
  readonly events: SystemEventsRepository

  constructor() {
    const getActiveClient = (): PrismaClient | null => (this.dbConnected ? this.client : null)
    this.auth = new AuthRepository(getActiveClient)
    this.knowledge = new KnowledgeMetricsRepository(getActiveClient)
    this.events = new SystemEventsRepository(getActiveClient)
  }

  // ============================================================================
  // Connection Lifecycle & Cross-Domain Stats
  // ============================================================================

  async onModuleInit(): Promise<void> {
    if (!this.isDatabaseConfigured()) {
      this.logger.warn('DATABASE_URL not set — using resilient in-memory store with Prisma schema contract')
      await this.auth.seedDevDemoAccountsIfAllowed()
      return
    }

    await this.connectAndVerify()
    await this.auth.seedDevDemoAccountsIfAllowed()
  }

  async onModuleDestroy(): Promise<void> {
    this.isShuttingDown = true
    await this.disconnectClient()
  }

  isDatabaseConfigured(): boolean {
    return Boolean(databaseConfig.isConfigured && databaseConfig.databaseUrl)
  }

  async tryReconnect(options?: { force?: boolean }): Promise<boolean> {
    if (this.dbConnected) {
      return true
    }
    if (this.isShuttingDown || !this.isDatabaseConfigured()) {
      return false
    }
    if (this.reconnectInFlight) {
      return this.reconnectInFlight
    }

    const nowMs = Date.now()
    if (!options?.force && nowMs - this.lastReconnectAttemptAt < DB_RECONNECT_COOLDOWN_MS) {
      return false
    }

    this.lastReconnectAttemptAt = nowMs
    this.reconnectInFlight = (async () => {
      const connected = await this.connectAndVerify()
      if (connected) {
        await this.auth.seedDevDemoAccountsIfAllowed()
      }
      return connected
    })().finally(() => {
      this.reconnectInFlight = null
    })

    return this.reconnectInFlight
  }

  private async connectAndVerify(): Promise<boolean> {
    const databaseUrl = databaseConfig.databaseUrl
    if (!databaseConfig.isConfigured || !databaseUrl) {
      return false
    }

    try {
      const pool = new Pool({
        connectionString: databaseUrl,
        max: PG_POOL_MAX_CONNECTIONS,
        idleTimeoutMillis: PG_POOL_IDLE_TIMEOUT_MS,
        connectionTimeoutMillis: PG_POOL_CONNECTION_TIMEOUT_MS,
      })
      pool.on('error', (error) => {
        this.logger.warn(`PostgreSQL pool error: ${error.message}`)
      })

      const schema = extractPostgresSchema(databaseUrl)
      const adapter = schema ? new PrismaPg(pool, { schema }) : new PrismaPg(pool)
      const client = new PrismaClient({
        adapter,
        log: ['error', 'warn'],
      })

      this.pool = pool
      this.client = client

      await client.$connect()
      await client.$queryRaw`SELECT 1`
      const targetSchema = schema ?? 'public'
      const schemaRows = await client.$queryRaw<Array<{ user_table: string | null }>>`
        SELECT tablename AS user_table
        FROM pg_catalog.pg_tables
        WHERE schemaname = CAST(${targetSchema} AS text)
          AND tablename = 'User'
        LIMIT 1
      `
      if (!schemaRows[0]?.user_table) {
        throw new Error(
          `PostgreSQL schema "${targetSchema}" is not migrated ("User" table missing — run prisma migrate deploy)`,
        )
      }
      this.dbConnected = true
      this.logger.log('Connected to PostgreSQL via Prisma 7 ORM (pg adapter)')
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      this.logger.warn(`PostgreSQL connection unavailable (${message}) — falling back to resilient in-memory store`)
      await this.disconnectClient()
      return false
    }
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
    const authCounts = this.auth.getMemoryCounts()
    return {
      users: authCounts.users,
      sessions: authCounts.activeSessions,
      metrics: this.knowledge.getMemoryCount(),
      events: this.events.getMemoryCount(),
    }
  }

  async getAdminDatabaseStats(): Promise<AdminDatabaseStats> {
    if (!this.dbConnected && this.isDatabaseConfigured()) {
      await this.tryReconnect()
    }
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

  // ============================================================================
  // Auth Domain Delegates (`this.auth`: Users, AuthSessions, Onboarding, AuthTokens)
  // ============================================================================

  seedDevDemoAccountsIfAllowed(options?: { nodeEnv?: string; isDemoMode?: boolean }): Promise<boolean> {
    return this.auth.seedDevDemoAccountsIfAllowed(options)
  }

  createUser(data: {
    id?: string | undefined
    email: string
    passwordHash: string
    firstName?: string | null | undefined
    lastName?: string | null | undefined
    role?: Role | undefined
    emailVerifiedAt?: Date | null | undefined
    firstSeenAt?: Date | null | undefined
  }): Promise<StoredUser> {
    return this.auth.createUser(data)
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    if (!this.dbConnected && this.isDatabaseConfigured()) {
      await this.tryReconnect()
    }
    return this.auth.findUserByEmail(email)
  }

  findUserById(userId: string): Promise<StoredUser | null> {
    return this.auth.findUserById(userId)
  }

  findUserByOAuthAccount(provider: string, providerAccountId: string): Promise<StoredUser | null> {
    return this.auth.findUserByOAuthAccount(provider, providerAccountId)
  }

  linkOAuthAccount(data: {
    userId: string
    provider: string
    providerAccountId: string
    email?: string | null | undefined
  }): Promise<void> {
    return this.auth.linkOAuthAccount(data)
  }

  markUserEmailVerified(userId: string, verifiedAt?: Date): Promise<StoredUser | null> {
    return this.auth.markUserEmailVerified(userId, verifiedAt)
  }

  updateUserPassword(userId: string, passwordHash: string, changedAt?: Date): Promise<StoredUser | null> {
    return this.auth.updateUserPassword(userId, passwordHash, changedAt)
  }

  updateUserLastLogin(userId: string, loginAt?: Date): Promise<void> {
    return this.auth.updateUserLastLogin(userId, loginAt)
  }

  createAuthSession(data: {
    id?: string | undefined
    userId: string
    userAgent?: string | undefined
    refreshTokenHash?: string | null | undefined
    expiresAt: Date
  }): Promise<StoredAuthSession> {
    return this.auth.createAuthSession(data)
  }

  findAuthSessionById(sessionId: string): Promise<StoredAuthSession | null> {
    return this.auth.findAuthSessionById(sessionId)
  }

  setAuthSessionRefreshHash(sessionId: string, refreshTokenHash: string): Promise<void> {
    return this.auth.setAuthSessionRefreshHash(sessionId, refreshTokenHash)
  }

  rotateAuthSessionRefreshHash(sessionId: string, expectedCurrentHash: string, nextHash: string): Promise<boolean> {
    return this.auth.rotateAuthSessionRefreshHash(sessionId, expectedCurrentHash, nextHash)
  }

  revokeAuthSession(sessionId: string): Promise<void> {
    return this.auth.revokeAuthSession(sessionId)
  }

  revokeAllUserSessions(userId: string): Promise<string[]> {
    return this.auth.revokeAllUserSessions(userId)
  }

  getUserOnboardingProgress(userId: string): Promise<ExplorationProgress> {
    return this.auth.getUserOnboardingProgress(userId)
  }

  syncUserOnboardingSteps(userId: string, input: OnboardingSyncInput): Promise<ExplorationProgress> {
    return this.auth.syncUserOnboardingSteps(userId, input)
  }

  createAuthToken(data: {
    userId: string
    type: AuthTokenType
    tokenHash: string
    codeHash?: string | null | undefined
    expiresAt: Date
  }): Promise<StoredAuthToken> {
    return this.auth.createAuthToken(data)
  }

  findValidAuthTokenByHash(tokenHash: string, type: AuthTokenType): Promise<StoredAuthToken | null> {
    return this.auth.findValidAuthTokenByHash(tokenHash, type)
  }

  findLatestActiveAuthTokenForUser(userId: string, type: AuthTokenType): Promise<StoredAuthToken | null> {
    return this.auth.findLatestActiveAuthTokenForUser(userId, type)
  }

  claimOtpAuthTokenAttempt(userId: string, type?: AuthTokenType): Promise<StoredAuthToken | null> {
    return this.auth.claimOtpAuthTokenAttempt(userId, type)
  }

  invalidateAuthToken(tokenId: string): Promise<void> {
    return this.auth.invalidateAuthToken(tokenId)
  }

  consumeAuthToken(tokenId: string, options?: { allowAtMaxAttempts?: boolean }): Promise<boolean> {
    return this.auth.consumeAuthToken(tokenId, options)
  }

  // ============================================================================
  // Knowledge Domain Delegates (`this.knowledge`: ArticleMetrics)
  // ============================================================================

  getAllArticleMetrics(): Promise<ArticleMeta[]> {
    return this.knowledge.getAllArticleMetrics()
  }

  getArticleMetricBySlug(slug: string, fallbackCategory: KnowledgeCategory): Promise<ArticleMeta> {
    return this.knowledge.getArticleMetricBySlug(slug, fallbackCategory)
  }

  getPaginatedArticleMetrics(query: PaginatedArticleMetricsQuery): Promise<PaginatedArticleMetricsResponse> {
    return this.knowledge.getPaginatedArticleMetrics(query)
  }

  incrementArticleView(slug: string, category: KnowledgeCategory): Promise<ArticleMeta> {
    return this.knowledge.incrementArticleView(slug, category)
  }

  incrementArticleHelpful(slug: string, category: KnowledgeCategory): Promise<ArticleMeta> {
    return this.knowledge.incrementArticleHelpful(slug, category)
  }

  // ============================================================================
  // System Events Domain Delegates (`this.events`: SystemEventLog)
  // ============================================================================

  logSystemEvent(eventType: string, payload: Record<string, unknown>): Promise<void> {
    return this.events.logSystemEvent(eventType, payload)
  }

  getCursorPaginatedSystemEvents(query: SystemEventsQuery): Promise<PaginatedSystemEventsResponse> {
    return this.events.getCursorPaginatedSystemEvents(query)
  }

  pruneSystemEvents(options: { olderThan: Date; maxRows: number }): Promise<number> {
    return this.events.pruneSystemEvents(options)
  }

  pruneExpiredAuthRecords(options: {
    expiredTokensBefore: Date
    staleSessionsBefore: Date
    unverifiedUsersBefore: Date
  }): Promise<{
    deletedTokens: number
    deletedSessions: number
    deletedUnverifiedUsers: number
  }> {
    return this.auth.pruneExpiredAuthRecords(options)
  }
}
