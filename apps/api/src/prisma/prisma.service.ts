import { randomUUID } from 'node:crypto'
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'
import {
  type ArticleMeta,
  type KnowledgeCategory,
  KnowledgeCategoryEnum,
  type PaginatedArticleMetricsQuery,
  type PaginatedArticleMetricsResponse,
  type PaginatedSystemEventsResponse,
  ROLES,
  type Role,
  RoleEnum,
  type SystemEventLogItem,
  type SystemEventsQuery,
  TelemetryEventTypeEnum,
  type VisitorRoleType,
  VisitorRoleTypeEnum,
} from '@repo/shared-schemas'
import { Pool } from 'pg'
import { isValidUuid } from '../common/utils/uuid.util.js'
import { databaseConfig, extractPostgresSchema } from '../config/database.config.js'
import { type Prisma, PrismaClient } from '../generated/prisma/client.js'
import { INITIAL_ARTICLE_SEEDS } from '../migrations/scripts/seed-data.js'

export interface AdminDatabaseStats {
  mode: 'postgresql' | 'in-memory-fallback'
  databaseSizeBytes: number | null
  sessionsCount: number
  articleMetricsCount: number
  systemEventsCount: number
}

export interface StoredVisitorSession {
  id: string
  displayName: string
  visitorType: VisitorRoleType
  role: Role
  userAgent: string | null
  refreshTokenHash: string | null
  revokedAt: Date | null
  createdAt: Date
  expiresAt: Date
}

const MAX_MEMORY_SYSTEM_EVENTS = 200
export const MAX_MEMORY_SESSIONS = 200
export const MAX_MEMORY_METRICS = 200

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

function parseVisitorRole(raw: unknown, fallback: VisitorRoleType = 'OTHER'): VisitorRoleType {
  const parsed = VisitorRoleTypeEnum.safeParse(raw)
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

  private readonly memorySessions = new Map<string, StoredVisitorSession>()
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

  getMemoryStoreStats(): { sessions: number; metrics: number; events: number } {
    this.pruneExpiredMemorySessions()
    return {
      sessions: this.memorySessions.size,
      metrics: this.memoryMetrics.size,
      events: this.memoryEvents.length,
    }
  }

  async getAdminDatabaseStats(): Promise<AdminDatabaseStats> {
    if (this.dbConnected && this.client) {
      try {
        const [sizeRows, sessionsCount, articleMetricsCount, systemEventsCount] = await Promise.all([
          this.client.$queryRaw<Array<{ size_bytes: bigint | number | string | null }>>`
              SELECT pg_database_size(current_database()) AS size_bytes
            `.catch(() => [] as Array<{ size_bytes: bigint | number | string | null }>),
          this.client.visitorSession.count(),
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
          sessionsCount,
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
      sessionsCount: fallback.sessions,
      articleMetricsCount: fallback.metrics,
      systemEventsCount: fallback.events,
    }
  }

  private pruneExpiredMemorySessions(): void {
    const nowMs = Date.now()
    for (const [id, session] of this.memorySessions) {
      if (session.expiresAt.getTime() <= nowMs) {
        this.memorySessions.delete(id)
      }
    }
  }

  private storeMemorySession(session: StoredVisitorSession): void {
    this.pruneExpiredMemorySessions()
    while (this.memorySessions.size >= MAX_MEMORY_SESSIONS) {
      const oldestKey = this.memorySessions.keys().next().value
      if (!oldestKey) {
        break
      }
      this.memorySessions.delete(oldestKey)
    }
    this.memorySessions.set(session.id, session)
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

  async createVisitorSession(data: {
    id?: string | undefined
    displayName: string
    visitorType: VisitorRoleType
    role: Role
    userAgent?: string | undefined
    refreshTokenHash?: string | null | undefined
    expiresAt: Date
  }): Promise<StoredVisitorSession> {
    const resolvedId = data.id && isValidUuid(data.id) ? data.id : randomUUID()

    if (this.dbConnected && this.client) {
      try {
        const created = await this.client.visitorSession.create({
          data: {
            id: resolvedId,
            displayName: data.displayName,
            visitorType: data.visitorType,
            role: data.role,
            userAgent: data.userAgent ?? null,
            refreshTokenHash: data.refreshTokenHash ?? null,
            expiresAt: data.expiresAt,
          },
        })
        return {
          id: created.id,
          displayName: created.displayName,
          visitorType: parseVisitorRole(created.visitorType, data.visitorType),
          role: parseRole(created.role, data.role),
          userAgent: created.userAgent,
          refreshTokenHash: created.refreshTokenHash,
          revokedAt: created.revokedAt,
          createdAt: created.createdAt,
          expiresAt: created.expiresAt,
        }
      } catch (err) {
        this.logger.warn(`Prisma createVisitorSession fallback: ${String(err)}`)
      }
    }

    const session: StoredVisitorSession = {
      id: resolvedId,
      displayName: data.displayName,
      visitorType: data.visitorType,
      role: data.role,
      userAgent: data.userAgent ?? null,
      refreshTokenHash: data.refreshTokenHash ?? null,
      revokedAt: null,
      createdAt: new Date(),
      expiresAt: data.expiresAt,
    }
    this.storeMemorySession(session)
    return session
  }

  async findVisitorSessionById(sessionId: string): Promise<StoredVisitorSession | null> {
    if (!isValidUuid(sessionId)) {
      return null
    }

    if (this.dbConnected && this.client) {
      try {
        const found = await this.client.visitorSession.findUnique({
          where: { id: sessionId },
        })
        if (!found) {
          return null
        }
        return {
          id: found.id,
          displayName: found.displayName,
          visitorType: parseVisitorRole(found.visitorType),
          role: parseRole(found.role),
          userAgent: found.userAgent,
          refreshTokenHash: found.refreshTokenHash,
          revokedAt: found.revokedAt,
          createdAt: found.createdAt,
          expiresAt: found.expiresAt,
        }
      } catch (err) {
        this.logger.warn(`Prisma findVisitorSessionById fallback: ${String(err)}`)
      }
    }

    this.pruneExpiredMemorySessions()
    return this.memorySessions.get(sessionId) ?? null
  }

  async setVisitorSessionRefreshHash(sessionId: string, refreshTokenHash: string): Promise<void> {
    if (this.dbConnected && this.client) {
      try {
        await this.client.visitorSession.update({
          where: { id: sessionId },
          data: { refreshTokenHash },
        })
        return
      } catch (err) {
        this.logger.warn(`Prisma setVisitorSessionRefreshHash fallback: ${String(err)}`)
      }
    }

    const existing = this.memorySessions.get(sessionId)
    if (existing) {
      existing.refreshTokenHash = refreshTokenHash
    }
  }

  async rotateVisitorSessionRefreshHash(
    sessionId: string,
    expectedCurrentHash: string,
    nextHash: string,
  ): Promise<boolean> {
    const now = new Date()

    if (this.dbConnected && this.client) {
      try {
        const result = await this.client.visitorSession.updateMany({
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
      } catch (err) {
        this.logger.warn(`Prisma rotateVisitorSessionRefreshHash fallback: ${String(err)}`)
      }
    }

    this.pruneExpiredMemorySessions()
    const existing = this.memorySessions.get(sessionId)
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

  async revokeVisitorSession(sessionId: string): Promise<void> {
    if (!isValidUuid(sessionId)) {
      return
    }

    const revokedAt = new Date()

    if (this.dbConnected && this.client) {
      try {
        await this.client.visitorSession.updateMany({
          where: { id: sessionId },
          data: {
            revokedAt,
            refreshTokenHash: null,
          },
        })
      } catch (err) {
        this.logger.warn(`Prisma revokeVisitorSession fallback: ${String(err)}`)
      }
    }

    const existing = this.memorySessions.get(sessionId)
    if (existing) {
      existing.revokedAt = revokedAt
      existing.refreshTokenHash = null
    }
  }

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
      // Persist the exact UUID broadcast over SSE so client-side `seenIds` deduplication
      // prevents duplicate rows when merging live SSE events with GET /api/telemetry/events.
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
