import { describe, expect, it, vi } from 'vitest'
import { INITIAL_ARTICLE_SEEDS } from '../../../migrations/scripts/seed-data.js'
import { KnowledgeMetricsRepository } from '../knowledge-metrics.repository.js'

describe('KnowledgeMetricsRepository (In-Memory fallback parity)', () => {
  it('seeds all INITIAL_ARTICLE_SEEDS and paginates with offset, category filter, and sortBy parity', async () => {
    const repo = new KnowledgeMetricsRepository(() => null)

    const all = await repo.getAllArticleMetrics()
    expect(all).toHaveLength(INITIAL_ARTICLE_SEEDS.length)

    const page1 = await repo.getPaginatedArticleMetrics({
      limit: 5,
      offset: 0,
      sortBy: 'viewsCount',
    })
    expect(page1.items).toHaveLength(5)
    expect(page1.total).toBe(10)
    expect(page1.hasMore).toBe(true)
    expect(page1.nextOffset).toBe(5)
    expect(page1.items[0]?.slug).toBe('this-project--knowledge-engine--server-mdx-ast-dual-theme-shiki')

    const page2 = await repo.getPaginatedArticleMetrics({
      limit: 5,
      offset: 5,
      sortBy: 'viewsCount',
    })
    expect(page2.items).toHaveLength(5)
    expect(page2.hasMore).toBe(false)
    expect(page2.nextOffset).toBeNull()

    const byHelpful = await repo.getPaginatedArticleMetrics({
      limit: 10,
      offset: 0,
      sortBy: 'helpfulCount',
    })
    const nestIdx = byHelpful.items.findIndex((i) => i.slug === 'nestjs--ai-mcp--nestjs-ai-and-mcp-architecture')
    const tsIdx = byHelpful.items.findIndex((i) => i.slug === 'strict-typescript-zod-contracts')
    expect(nestIdx).toBeGreaterThan(-1)
    expect(tsIdx).toBeGreaterThan(-1)
    expect(nestIdx).toBeLessThan(tsIdx)

    const tsOnly = await repo.getPaginatedArticleMetrics({
      limit: 5,
      offset: 0,
      category: 'typescript',
      sortBy: 'viewsCount',
    })
    expect(tsOnly.total).toBe(2)
    expect(tsOnly.hasMore).toBe(false)
    expect(tsOnly.items.every((item) => item.category === 'typescript')).toBe(true)

    const emptyCategory = await repo.getPaginatedArticleMetrics({
      limit: 5,
      offset: 0,
      category: 'system-design',
      sortBy: 'viewsCount',
    })
    expect(emptyCategory).toEqual({
      items: [],
      total: 0,
      limit: 5,
      offset: 0,
      hasMore: false,
      nextOffset: null,
    })
  })

  it('increments article view and helpful counters cleanly', async () => {
    const repo = new KnowledgeMetricsRepository(() => null)

    const incremented = await repo.incrementArticleView('adr-full-stack-catalog', 'typescript')
    expect(incremented.viewsCount).toBe(143)

    const helpful = await repo.incrementArticleHelpful('adr-full-stack-catalog', 'typescript')
    expect(helpful.helpfulCount).toBe(39)
  })

  it('returns real empty/zero database results instead of fake in-memory rows when PostgreSQL is connected', async () => {
    const mockClient = {
      articleMetrics: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
      },
    }
    const repo = new KnowledgeMetricsRepository(() => mockClient as never)

    const all = await repo.getAllArticleMetrics()
    expect(all).toEqual([])

    const single = await repo.getArticleMetricBySlug('adr-full-stack-catalog', 'typescript')
    expect(single.viewsCount).toBe(0)
    expect(single.helpfulCount).toBe(0)

    const page = await repo.getPaginatedArticleMetrics({ limit: 5, offset: 0, sortBy: 'viewsCount' })
    expect(page.items).toEqual([])
    expect(page.total).toBe(0)
  })
})
