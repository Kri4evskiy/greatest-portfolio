import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common'
import {
  type ArticleMeta,
  type KnowledgeCategory,
  type PaginatedArticleMetricsQuery,
  type PaginatedArticleMetricsResponse,
  ROLES,
  SERVER_ANALYTICS_EVENTS,
  type SessionProfile,
  type TrendingArticleEntry,
  type TrendingArticlesResponse,
} from '@repo/shared-schemas'
import { PostHogService } from '../../common/observability/posthog.service.js'
import { escapeTelegramHtml, TelegramNotifierService } from '../../common/observability/telegram-notifier.service.js'
import { KNOWN_KNOWLEDGE_SLUGS, resolveAuthoritativeArticleCategory } from '../../migrations/scripts/seed-data.js'
import { PrismaService } from '../../prisma/prisma.service.js'
import { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'
import { TelemetryService } from '../telemetry/telemetry.service.js'

const MAX_HELPFUL_DEDUP_KEYS = 2_000
const HELPFUL_DEDUP_TTL_SECONDS = 24 * 60 * 60 // 24 hours (matches 1d session lifetime)
const MAX_VIEW_DEDUP_KEYS = 2_000
const VIEW_DEDUP_TTL_SECONDS = 5 * 60 // 5 minutes per viewer/article
const TRENDING_LEADERBOARD_TTL_SECONDS = 3_600 // 1 hour self-healing leaderboard TTL
const METRICS_CACHE_BASE_TTL_SECONDS = 60
const MAX_CACHEABLE_OFFSET = 200
const TRENDING_VIEW_WEIGHT = 1
const TRENDING_HELPFUL_WEIGHT = 5

function resolvePublicActorLabel(_actor?: SessionProfile | undefined): string {
  return 'Reader'
}

export function computeTrendingScore(viewsCount: number, helpfulCount: number): number {
  return viewsCount * TRENDING_VIEW_WEIGHT + helpfulCount * TRENDING_HELPFUL_WEIGHT
}

export function buildPaginatedMetricsCacheKey(version: string, query: PaginatedArticleMetricsQuery): string {
  return REDIS_KEYS.knowledgeMetricsPage(version, query)
}

@Injectable()
export class KnowledgeService {
  // Local bounded fallback deduplication set used when Redis is not configured or unavailable
  private readonly helpfulReactionsBySession = new Set<string>()

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
    @Optional() @Inject(PostHogService) private readonly posthog?: PostHogService,
    @Optional() @Inject(TelegramNotifierService) private readonly telegram?: TelegramNotifierService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {}

  private readonly localViewDedup = new Map<string, number>()

  private assertKnownArticleSlug(slug: string): void {
    if (!KNOWN_KNOWLEDGE_SLUGS.has(slug)) {
      throw new NotFoundException(`Unknown knowledge article slug: "${slug}"`)
    }
  }

  private async incrementTrendingLeaderboardIfWarm(slug: string, weight: number): Promise<void> {
    if (!this.redis?.isReady()) {
      return
    }
    const isWarm = await this.redis.exists(REDIS_KEYS.knowledgeTrendingLeaderboard)
    if (!isWarm) {
      return
    }
    await this.redis.zIncrBy(REDIS_KEYS.knowledgeTrendingLeaderboard, weight, slug)
  }

  private async claimArticleView(viewerKey: string, slug: string): Promise<boolean> {
    if (this.redis?.isReady()) {
      const redisClaimed = await this.redis.setIfNotExists(
        REDIS_KEYS.knowledgeViewDedup(viewerKey, slug),
        '1',
        VIEW_DEDUP_TTL_SECONDS,
      )
      if (redisClaimed !== null) {
        return redisClaimed
      }
    }

    const now = Date.now()
    const compositeKey = `${viewerKey}:${slug}`
    const existingExpiry = this.localViewDedup.get(compositeKey)
    if (existingExpiry !== undefined && existingExpiry > now) {
      return false
    }

    if (this.localViewDedup.size >= MAX_VIEW_DEDUP_KEYS) {
      for (const [key, expiresAt] of this.localViewDedup.entries()) {
        if (expiresAt <= now) {
          this.localViewDedup.delete(key)
        }
      }
      while (this.localViewDedup.size >= MAX_VIEW_DEDUP_KEYS) {
        const oldestKey = this.localViewDedup.keys().next().value
        if (oldestKey === undefined) {
          break
        }
        this.localViewDedup.delete(oldestKey)
      }
    }

    this.localViewDedup.set(compositeKey, now + VIEW_DEDUP_TTL_SECONDS * 1_000)
    return true
  }

  private rememberHelpfulReaction(dedupKey: string): void {
    if (this.helpfulReactionsBySession.size >= MAX_HELPFUL_DEDUP_KEYS) {
      const oldestKey = this.helpfulReactionsBySession.values().next().value
      if (oldestKey) {
        this.helpfulReactionsBySession.delete(oldestKey)
      }
    }
    this.helpfulReactionsBySession.add(dedupKey)
  }

  private async claimHelpfulReaction(sessionId: string, slug: string): Promise<boolean> {
    const localKey = `${sessionId}:${slug}`
    const redisKey = REDIS_KEYS.knowledgeHelpfulDedup(sessionId, slug)
    const redisClaimed = await this.redis?.setIfNotExists(redisKey, '1', HELPFUL_DEDUP_TTL_SECONDS)

    if (redisClaimed === false) {
      return false
    }

    if (redisClaimed === true) {
      this.rememberHelpfulReaction(localKey)
      return true
    }

    if (this.helpfulReactionsBySession.has(localKey)) {
      return false
    }
    this.rememberHelpfulReaction(localKey)
    return true
  }

  async getAllMetrics(): Promise<ArticleMeta[]> {
    if (this.redis?.isReady()) {
      const version = await this.redis.getNamespaceVersion(REDIS_KEYS.knowledgeMetricsVersion)
      const cacheKey = REDIS_KEYS.knowledgeMetricsAll(version)
      const cached = await this.redis.getJson<ArticleMeta[]>(cacheKey)
      if (cached !== null) {
        return cached
      }

      const metrics = await this.prisma.getAllArticleMetrics()
      await this.redis.setJsonWithJitter(cacheKey, metrics, METRICS_CACHE_BASE_TTL_SECONDS)
      return metrics
    }

    return this.prisma.getAllArticleMetrics()
  }

  async getPaginatedMetrics(query: PaginatedArticleMetricsQuery): Promise<PaginatedArticleMetricsResponse> {
    // Anti-Cache-Flooding cardinality guard: skip Redis caching for deep offsets
    if (this.redis?.isReady() && query.offset <= MAX_CACHEABLE_OFFSET) {
      const version = await this.redis.getNamespaceVersion(REDIS_KEYS.knowledgeMetricsVersion)
      const cacheKey = REDIS_KEYS.knowledgeMetricsPage(version, query)
      const cached = await this.redis.getJson<PaginatedArticleMetricsResponse>(cacheKey)
      if (cached !== null) {
        return cached
      }

      const page = await this.prisma.getPaginatedArticleMetrics(query)
      await this.redis.setJsonWithJitter(cacheKey, page, METRICS_CACHE_BASE_TTL_SECONDS)
      return page
    }

    return this.prisma.getPaginatedArticleMetrics(query)
  }

  async getTrendingArticles(limit: number): Promise<TrendingArticlesResponse> {
    const generatedAt = new Date().toISOString()

    if (this.redis?.isReady()) {
      let zsetEntries = await this.redis.zRevRangeWithScores(REDIS_KEYS.knowledgeTrendingLeaderboard, 0, limit - 1)

      if (zsetEntries !== null) {
        const allMetrics = await this.getAllMetrics()
        const metricsBySlug = new Map(allMetrics.map((metric) => [metric.slug, metric]))

        // Self-hydrate cold Redis Sorted Set once from cached metrics
        if (zsetEntries.length === 0 && allMetrics.length > 0) {
          const seedEntries = allMetrics.map((metric) => ({
            member: metric.slug,
            score: computeTrendingScore(metric.viewsCount, metric.helpfulCount),
          }))
          await this.redis.zAddBatch(
            REDIS_KEYS.knowledgeTrendingLeaderboard,
            seedEntries,
            TRENDING_LEADERBOARD_TTL_SECONDS,
          )
          zsetEntries = [...seedEntries]
            .sort((a, b) => b.score - a.score || a.member.localeCompare(b.member))
            .slice(0, limit)
        }

        const items: TrendingArticleEntry[] = []
        for (const entry of zsetEntries) {
          const metric = metricsBySlug.get(entry.member)
          if (!metric) {
            continue
          }
          items.push({
            slug: metric.slug,
            category: metric.category,
            score: entry.score,
            viewsCount: metric.viewsCount,
            helpfulCount: metric.helpfulCount,
          })
        }

        return {
          source: 'redis-zset',
          items,
          generatedAt,
        }
      }
    }

    const allMetrics = await this.prisma.getAllArticleMetrics()
    const items: TrendingArticleEntry[] = allMetrics
      .map((metric) => ({
        slug: metric.slug,
        category: metric.category,
        score: computeTrendingScore(metric.viewsCount, metric.helpfulCount),
        viewsCount: metric.viewsCount,
        helpfulCount: metric.helpfulCount,
      }))
      .sort((a, b) => b.score - a.score || b.viewsCount - a.viewsCount || a.slug.localeCompare(b.slug))
      .slice(0, limit)

    return {
      source: 'database-fallback',
      items,
      generatedAt,
    }
  }

  async recordView(
    slug: string,
    category: KnowledgeCategory,
    actor?: SessionProfile | undefined,
    viewerKey?: string | undefined,
  ): Promise<ArticleMeta> {
    this.assertKnownArticleSlug(slug)
    const authoritativeCategory = resolveAuthoritativeArticleCategory(slug, category)

    const resolvedViewerKey = viewerKey ?? actor?.id
    if (resolvedViewerKey) {
      const claimed = await this.claimArticleView(resolvedViewerKey, slug)
      if (!claimed) {
        return this.prisma.getArticleMetricBySlug(slug, authoritativeCategory)
      }
    }

    const updated = await this.prisma.incrementArticleView(slug, authoritativeCategory)

    if (this.redis?.isReady()) {
      await Promise.all([
        this.redis.bumpNamespaceVersion(REDIS_KEYS.knowledgeMetricsVersion),
        this.incrementTrendingLeaderboardIfWarm(slug, TRENDING_VIEW_WEIGHT),
      ])
    }

    await this.telemetry.publishEvent(
      {
        type: 'ARTICLE_VIEWED',
        message: `${resolvePublicActorLabel(actor)} opened article "${slug}" (${updated.viewsCount} views)`,
        actorRole: actor?.role === ROLES.USER ? ROLES.USER : undefined,
        slug,
      },
      { persistToDb: false },
    )

    return updated
  }

  async recordHelpful(
    slug: string,
    category: KnowledgeCategory,
    actor?: SessionProfile | undefined,
  ): Promise<ArticleMeta> {
    this.assertKnownArticleSlug(slug)
    const authoritativeCategory = resolveAuthoritativeArticleCategory(slug, category)

    const sessionId = actor?.id
    if (sessionId) {
      const claimed = await this.claimHelpfulReaction(sessionId, slug)
      if (!claimed) {
        return this.prisma.getArticleMetricBySlug(slug, authoritativeCategory)
      }
    }

    const updated = await this.prisma.incrementArticleHelpful(slug, authoritativeCategory)

    if (this.redis?.isReady()) {
      await Promise.all([
        this.redis.bumpNamespaceVersion(REDIS_KEYS.knowledgeMetricsVersion),
        this.incrementTrendingLeaderboardIfWarm(slug, TRENDING_HELPFUL_WEIGHT),
      ])
    }

    await this.telemetry.publishEvent({
      type: 'ARTICLE_HELPFUL',
      message: `${resolvePublicActorLabel(actor)} marked "${slug}" as Helpful (${updated.helpfulCount} reactions)`,
      actorRole: actor?.role === ROLES.USER ? ROLES.USER : undefined,
      slug,
    })

    if (actor?.id) {
      this.posthog?.captureForUser(actor.id, SERVER_ANALYTICS_EVENTS.articleHelpfulRecorded, {
        slug,
        category,
        role: actor.role,
      })
    } else {
      this.posthog?.captureAnonymous(SERVER_ANALYTICS_EVENTS.articleHelpfulRecorded, { slug, category })
    }

    void this.telegram?.sendNotification({
      topic: 'visitors',
      dedupKey: `helpful:${slug}`,
      cooldownMs: 30_000,
      html: [
        '👍 <b>Article Marked Helpful</b>',
        `Slug: <code>${escapeTelegramHtml(slug)}</code>`,
        `By: <b>${escapeTelegramHtml(actor?.displayName ?? resolvePublicActorLabel(actor))}</b>`,
        `Total helpful: <code>${updated.helpfulCount}</code>`,
      ].join('\n'),
    })

    return updated
  }
}
