import { type ArticleMeta, ROLES, type SessionProfile } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import type { PrismaService } from '../../../prisma/prisma.service.js'
import type { RedisService } from '../../../redis/redis.service.js'
import { REDIS_KEYS } from '../../../redis/redis-keys.js'
import type { TelemetryService } from '../../telemetry/telemetry.service.js'
import { computeTrendingScore, KnowledgeService } from '../knowledge.service.js'

const FIRST_METRIC: ArticleMeta = {
  slug: 'adr-full-stack-catalog',
  category: 'typescript',
  viewsCount: 100,
  helpfulCount: 20, // score = 100 + 100 = 200
  updatedAt: '2026-12-04T12:00:00.000Z',
}

const SAMPLE_METRICS: ArticleMeta[] = [
  FIRST_METRIC,
  {
    slug: 'react-18-vs-19-compiler-d3',
    category: 'react',
    viewsCount: 250,
    helpfulCount: 10, // score = 250 + 50 = 300
    updatedAt: '2026-12-04T12:00:00.000Z',
  },
]

const SAMPLE_ACTOR: SessionProfile = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  displayName: 'Demo User',
  role: ROLES.USER,
  expiresAt: '2026-12-05T12:00:00.000Z',
}

describe('KnowledgeService (Redis Cache-Aside, Dedup & Sorted Sets Leaderboard)', () => {
  it('serves cached paginated metrics on Redis hit and skips Redis caching when offset > 200 (Cache Flooding guard)', async () => {
    const cachedPage = {
      items: SAMPLE_METRICS,
      total: 2,
      limit: 5,
      offset: 0,
      hasMore: false,
      nextOffset: null,
    }
    const prisma = {
      getPaginatedArticleMetrics: vi.fn().mockResolvedValue({ ...cachedPage, offset: 250 }),
    } as unknown as PrismaService
    const telemetry = { publishEvent: vi.fn() } as unknown as TelemetryService
    const redis = {
      isReady: vi.fn().mockReturnValue(true),
      getNamespaceVersion: vi.fn().mockResolvedValue('3'),
      getJson: vi.fn().mockResolvedValue(cachedPage),
      setJsonWithJitter: vi.fn(),
    } as unknown as RedisService

    const service = new KnowledgeService(prisma, telemetry, undefined, undefined, redis)

    // Cache HIT: zero Prisma queries
    const hit = await service.getPaginatedMetrics({ limit: 5, offset: 0, sortBy: 'viewsCount' })
    expect(hit).toEqual(cachedPage)
    expect(prisma.getPaginatedArticleMetrics).not.toHaveBeenCalled()

    // Anti-Cache-Flooding guard: offset > 200 bypasses Redis completely
    await service.getPaginatedMetrics({ limit: 5, offset: 250, sortBy: 'viewsCount' })
    expect(prisma.getPaginatedArticleMetrics).toHaveBeenCalledTimes(1)
    expect(redis.setJsonWithJitter).not.toHaveBeenCalled()
  })

  it('invalidates versioned cache in O(1) and increments Redis Sorted Set score on view and helpful', async () => {
    const updatedView: ArticleMeta = { ...FIRST_METRIC, viewsCount: 101 }
    const updatedHelpful: ArticleMeta = { ...FIRST_METRIC, helpfulCount: 21 }

    const prisma = {
      incrementArticleView: vi.fn().mockResolvedValue(updatedView),
      incrementArticleHelpful: vi.fn().mockResolvedValue(updatedHelpful),
      getArticleMetricBySlug: vi.fn().mockResolvedValue(updatedHelpful),
    } as unknown as PrismaService
    const telemetry = { publishEvent: vi.fn().mockResolvedValue(undefined) } as unknown as TelemetryService
    const redis = {
      isReady: vi.fn().mockReturnValue(true),
      exists: vi.fn().mockResolvedValue(true),
      bumpNamespaceVersion: vi.fn().mockResolvedValue(undefined),
      zIncrBy: vi.fn().mockResolvedValue(201),
      setIfNotExists: vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false),
    } as unknown as RedisService

    const service = new KnowledgeService(prisma, telemetry, undefined, undefined, redis)

    await service.recordView('adr-full-stack-catalog', 'others', SAMPLE_ACTOR)
    expect(prisma.incrementArticleView).toHaveBeenCalledWith('adr-full-stack-catalog', 'typescript')
    expect(redis.bumpNamespaceVersion).toHaveBeenCalledWith(REDIS_KEYS.knowledgeMetricsVersion)
    expect(redis.zIncrBy).toHaveBeenCalledWith(REDIS_KEYS.knowledgeTrendingLeaderboard, 1, 'adr-full-stack-catalog')
    expect(telemetry.publishEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'ARTICLE_VIEWED', slug: 'adr-full-stack-catalog' }),
      { persistToDb: false },
    )

    // First helpful vote succeeds & increments ZSET by +5
    await service.recordHelpful('adr-full-stack-catalog', 'typescript', SAMPLE_ACTOR)
    expect(redis.zIncrBy).toHaveBeenCalledWith(REDIS_KEYS.knowledgeTrendingLeaderboard, 5, 'adr-full-stack-catalog')
    expect(telemetry.publishEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'ARTICLE_HELPFUL', slug: 'adr-full-stack-catalog' }),
    )

    // Second helpful vote for the same session is blocked by Redis SET NX EX
    await service.recordHelpful('adr-full-stack-catalog', 'typescript', SAMPLE_ACTOR)
    expect(prisma.incrementArticleHelpful).toHaveBeenCalledTimes(1)
    expect(prisma.getArticleMetricBySlug).toHaveBeenCalledTimes(1)
  })

  it('self-hydrates cold Redis Sorted Set on GET /api/knowledge/trending and returns source=redis-zset', async () => {
    const prisma = {
      getAllArticleMetrics: vi.fn().mockResolvedValue(SAMPLE_METRICS),
    } as unknown as PrismaService
    const telemetry = { publishEvent: vi.fn() } as unknown as TelemetryService
    const redis = {
      isReady: vi.fn().mockReturnValue(true),
      getNamespaceVersion: vi.fn().mockResolvedValue('1'),
      getJson: vi.fn().mockResolvedValue(SAMPLE_METRICS),
      zRevRangeWithScores: vi.fn().mockResolvedValue([]),
      zAddBatch: vi.fn().mockResolvedValue(true),
    } as unknown as RedisService

    const service = new KnowledgeService(prisma, telemetry, undefined, undefined, redis)
    const trending = await service.getTrendingArticles(2)

    expect(trending.source).toBe('redis-zset')
    expect(redis.zAddBatch).toHaveBeenCalledWith(
      REDIS_KEYS.knowledgeTrendingLeaderboard,
      [
        { member: 'adr-full-stack-catalog', score: computeTrendingScore(100, 20) },
        { member: 'react-18-vs-19-compiler-d3', score: computeTrendingScore(250, 10) },
      ],
      3_600,
    )
    expect(trending.items.map((item) => item.slug)).toEqual(['react-18-vs-19-compiler-d3', 'adr-full-stack-catalog'])
    expect(trending.items[0]?.score).toBe(300)
  })

  it('gracefully computes trending leaderboard from database-fallback when Redis is unavailable', async () => {
    const prisma = {
      getAllArticleMetrics: vi.fn().mockResolvedValue(SAMPLE_METRICS),
    } as unknown as PrismaService
    const telemetry = { publishEvent: vi.fn() } as unknown as TelemetryService

    const service = new KnowledgeService(prisma, telemetry)
    const trending = await service.getTrendingArticles(1)

    expect(trending.source).toBe('database-fallback')
    expect(trending.items).toHaveLength(1)
    expect(trending.items[0]?.slug).toBe('react-18-vs-19-compiler-d3')
  })

  it('skips ZINCRBY on cold Redis leaderboard and deduplicates repeated views within 5 minutes', async () => {
    const prisma = {
      incrementArticleView: vi.fn().mockResolvedValue(FIRST_METRIC),
      getArticleMetricBySlug: vi.fn().mockResolvedValue(FIRST_METRIC),
    } as unknown as PrismaService
    const telemetry = { publishEvent: vi.fn().mockResolvedValue(undefined) } as unknown as TelemetryService
    const redis = {
      isReady: vi.fn().mockReturnValue(true),
      exists: vi.fn().mockResolvedValue(false),
      bumpNamespaceVersion: vi.fn().mockResolvedValue(undefined),
      zIncrBy: vi.fn(),
      setIfNotExists: vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false),
    } as unknown as RedisService

    const service = new KnowledgeService(prisma, telemetry, undefined, undefined, redis)

    await service.recordView('adr-full-stack-catalog', 'typescript', SAMPLE_ACTOR, 'viewer-1')
    expect(prisma.incrementArticleView).toHaveBeenCalledTimes(1)
    expect(redis.exists).toHaveBeenCalledWith(REDIS_KEYS.knowledgeTrendingLeaderboard)
    expect(redis.zIncrBy).not.toHaveBeenCalled()

    await service.recordView('adr-full-stack-catalog', 'typescript', SAMPLE_ACTOR, 'viewer-1')
    expect(prisma.incrementArticleView).toHaveBeenCalledTimes(1)
    expect(prisma.getArticleMetricBySlug).toHaveBeenCalledWith('adr-full-stack-catalog', 'typescript')
  })
})
