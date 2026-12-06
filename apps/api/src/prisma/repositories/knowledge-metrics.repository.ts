import { Logger } from '@nestjs/common'
import {
  type ArticleMeta,
  type KnowledgeCategory,
  KnowledgeCategoryEnum,
  type PaginatedArticleMetricsQuery,
  type PaginatedArticleMetricsResponse,
} from '@repo/shared-schemas'
import { INITIAL_ARTICLE_SEEDS } from '../../migrations/scripts/seed-data.js'
import type { PrismaClientAccessor } from '../prisma.types.js'

export const MAX_MEMORY_METRICS = 200

const SEEDED_METRIC_SLUGS = new Set(INITIAL_ARTICLE_SEEDS.map((item) => item.slug))

function parseKnowledgeCategory(raw: unknown, fallback: KnowledgeCategory = 'others'): KnowledgeCategory {
  const parsed = KnowledgeCategoryEnum.safeParse(raw)
  return parsed.success ? parsed.data : fallback
}

function mapArticleMetricRow(
  row: { slug: string; category: string; viewsCount: number; helpfulCount: number; updatedAt: Date },
  fallbackCategory: KnowledgeCategory = 'others',
): ArticleMeta {
  return {
    slug: row.slug,
    category: parseKnowledgeCategory(row.category, fallbackCategory),
    viewsCount: row.viewsCount,
    helpfulCount: row.helpfulCount,
    updatedAt: row.updatedAt.toISOString(),
  }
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

/**
 * Domain repository for `ArticleMetrics` (Knowledge Base views, helpful reactions, and offset pagination)
 * with resilient In-Memory fallback parity.
 */
export class KnowledgeMetricsRepository {
  private readonly logger = new Logger(KnowledgeMetricsRepository.name)
  private readonly memoryMetrics = new Map<string, ArticleMeta>()

  constructor(private readonly getClient: PrismaClientAccessor) {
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

  getMemoryCount(): number {
    return this.memoryMetrics.size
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

  async getAllArticleMetrics(): Promise<ArticleMeta[]> {
    const client = this.getClient()
    if (client) {
      try {
        const rows = await client.articleMetrics.findMany({
          orderBy: { slug: 'asc' },
        })
        if (rows.length > 0) {
          return rows.map((row) => mapArticleMetricRow(row))
        }
      } catch (err) {
        this.logger.warn(`Prisma getAllArticleMetrics fallback: ${String(err)}`)
      }
    }

    return Array.from(this.memoryMetrics.values())
  }

  async getArticleMetricBySlug(slug: string, fallbackCategory: KnowledgeCategory): Promise<ArticleMeta> {
    const client = this.getClient()
    if (client) {
      try {
        const row = await client.articleMetrics.findUnique({ where: { slug } })
        if (row) {
          return mapArticleMetricRow(row, fallbackCategory)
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
    const client = this.getClient()

    if (client) {
      try {
        const where = query.category ? { category: query.category } : {}
        const orderBy =
          sortBy === 'helpfulCount'
            ? [{ helpfulCount: 'desc' as const }, { viewsCount: 'desc' as const }, { slug: 'asc' as const }]
            : [{ viewsCount: 'desc' as const }, { helpfulCount: 'desc' as const }, { slug: 'asc' as const }]

        const [rows, total, allRowsCount] = await Promise.all([
          client.articleMetrics.findMany({
            where,
            orderBy,
            take: query.limit,
            skip: query.offset,
          }),
          client.articleMetrics.count({ where }),
          query.category ? client.articleMetrics.count() : Promise.resolve(1),
        ])
        if (total > 0 || (query.category && allRowsCount > 0)) {
          const items = rows.map((row) => mapArticleMetricRow(row))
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
    const client = this.getClient()
    if (client) {
      try {
        const updated = await client.articleMetrics.upsert({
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
        return mapArticleMetricRow(updated, category)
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
    const client = this.getClient()
    if (client) {
      try {
        const updated = await client.articleMetrics.upsert({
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
        return mapArticleMetricRow(updated, category)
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
}
