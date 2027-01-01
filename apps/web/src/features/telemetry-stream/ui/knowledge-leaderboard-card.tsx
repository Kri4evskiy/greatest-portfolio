'use client'

import {
  type ArticleMeta,
  getKnowledgeCategoryLabel,
  type KnowledgeCategory,
  KnowledgeCategoryEnum,
  type KnowledgeMetricsSortBy,
  KnowledgeMetricsSortByEnum,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { Button, EditorialSectionHeader, Skeleton, ToggleGroup, ToggleGroupItem } from '@repo/ui'
import { ChevronLeft, ChevronRight, Eye, ThumbsUp } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useMemo, useState } from 'react'
import { usePaginatedKnowledgeMetrics } from '@/entities/knowledge-article/queries/use-knowledge-metrics'
import { computeOffsetPagination } from '../lib/system-status-helpers'
import { createKnowledgeLeaderboardColumns } from './table/knowledge-leaderboard-columns'
import { ObservabilityDataTable } from './table/observability-data-table'

const PAGE_LIMIT = 5
const EMPTY_ARTICLES: ArticleMeta[] = []
type CategoryFilterValue = 'ALL' | KnowledgeCategory

export function KnowledgeLeaderboardCard({ locale }: { locale: SupportedLocale }) {
  const t = useTranslations('SystemStatusPage')
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilterValue>('ALL')
  const [sortBy, setSortBy] = useState<KnowledgeMetricsSortBy>('viewsCount')
  const [offset, setOffset] = useState(0)

  const { data, isLoading, isError, isFetching, isPlaceholderData } = usePaginatedKnowledgeMetrics({
    limit: PAGE_LIMIT,
    offset,
    category: categoryFilter === 'ALL' ? undefined : categoryFilter,
    sortBy,
  })

  const total = data?.total ?? 0
  const { currentPage, totalPages, pageNumbers } = computeOffsetPagination(total, PAGE_LIMIT, offset)

  const handleCategoryChange = (value: string) => {
    if (!value) return
    setOffset(0)
    if (value === 'ALL') {
      setCategoryFilter('ALL')
      return
    }
    const parsed = KnowledgeCategoryEnum.safeParse(value)
    if (parsed.success) {
      setCategoryFilter(parsed.data)
    }
  }

  const handleSortChange = useCallback((value: string) => {
    if (!value) return
    const parsed = KnowledgeMetricsSortByEnum.safeParse(value)
    if (parsed.success) {
      setOffset(0)
      setSortBy(parsed.data)
    }
  }, [])

  const goToPage = (pageNumber: number) => {
    const nextOffset = Math.max(0, (pageNumber - 1) * PAGE_LIMIT)
    setOffset(nextOffset)
  }

  const columns = useMemo(
    () =>
      createKnowledgeLeaderboardColumns({
        locale,
        offset,
        sortBy,
        onSortChange: handleSortChange,
        labels: {
          articleSlug: t('colArticleSlug'),
          category: t('colCategory'),
          views: t('colViews'),
          helpful: t('colHelpful'),
        },
      }),
    [handleSortChange, locale, offset, sortBy, t],
  )

  return (
    <section aria-labelledby="knowledge-leaderboard-heading" className="space-y-4">
      <EditorialSectionHeader
        headingId="knowledge-leaderboard-heading"
        indexLabel={t('module3Index')}
        title={t('module3Title')}
        description={t('module3Subtitle')}
        action={
          <ToggleGroup
            type="single"
            value={sortBy}
            onValueChange={handleSortChange}
            variant="segmented"
            size="sm"
            aria-label={t('sortByAria')}
            className="shrink-0"
          >
            <ToggleGroupItem
              value="viewsCount"
              className="gap-1 font-mono text-[11px] data-[state=on]:text-brand-accent"
            >
              <Eye className="h-3 w-3" />
              <span>{t('sortViews')}</span>
            </ToggleGroupItem>
            <ToggleGroupItem
              value="helpfulCount"
              className="gap-1 font-mono text-[11px] data-[state=on]:text-brand-accent"
            >
              <ThumbsUp className="h-3 w-3" />
              <span>{t('sortHelpful')}</span>
            </ToggleGroupItem>
          </ToggleGroup>
        }
      />

      {/* Category Filter Control Strip */}
      <div className="rounded-lg border border-border/60 bg-surface-subtle/40 px-3.5 py-2.5">
        <div className="overflow-x-auto pb-0.5 sm:pb-0">
          <ToggleGroup
            type="single"
            value={categoryFilter}
            onValueChange={handleCategoryChange}
            variant="outline"
            size="xs"
            aria-label={t('categoryFilterAria')}
            className="flex-nowrap sm:flex-wrap"
          >
            <ToggleGroupItem
              value="ALL"
              className="h-7 shrink-0 border-border/70 bg-background/80 px-2.5 font-mono text-[11px] text-muted-foreground hover:bg-background hover:text-foreground data-[state=on]:border-brand-accent/60 data-[state=on]:bg-brand-accent/10 data-[state=on]:text-brand-accent"
            >
              {t('filterAllCategories')}
            </ToggleGroupItem>
            {KnowledgeCategoryEnum.options.map((category) => (
              <ToggleGroupItem
                key={category}
                value={category}
                className="h-7 shrink-0 border-border/70 bg-background/80 px-2.5 font-mono text-[11px] text-muted-foreground hover:bg-background hover:text-foreground data-[state=on]:border-brand-accent/60 data-[state=on]:bg-brand-accent/10 data-[state=on]:text-brand-accent"
              >
                {getKnowledgeCategoryLabel(category, locale)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>

      <div className="min-h-[220px]">
        {isLoading ? (
          <div className="divide-y divide-border/60 border-y border-border/60">
            {Array.from({ length: 5 }, (_, idx) => (
              <div key={`leaderboard-skeleton-${String(idx)}`} className="px-3 py-3">
                <Skeleton className="h-5 w-full" />
              </div>
            ))}
          </div>
        ) : isError && !data ? (
          <div className="rounded-lg border border-warning/35 bg-warning/10 p-4 text-xs text-muted-foreground">
            {t('leaderboardFetchError')}
          </div>
        ) : (
          <ObservabilityDataTable
            data={data?.items ?? EMPTY_ARTICLES}
            columns={columns}
            emptyState={t('leaderboardEmptyState')}
            responsiveStack
            mobileRowClassName="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-baseline gap-x-2.5 gap-y-1 px-3 py-3 md:table-row md:px-0 md:py-0"
            getRowId={(row) => row.slug}
            isDimmed={isPlaceholderData}
            tableTestId="leaderboard-table"
          />
        )}
      </div>

      {/* Offset Pagination Footer */}
      <div className="flex flex-col items-stretch justify-between gap-3 pt-1 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center font-mono text-[11px] tabular-nums text-muted-foreground">
          <span>limit={data?.limit ?? PAGE_LIMIT}</span>
          <span aria-hidden="true" className="mx-1.5 text-border">
            ·
          </span>
          <span>offset={data?.offset ?? offset}</span>
          <span aria-hidden="true" className="mx-1.5 text-border">
            ·
          </span>
          <span>total={total}</span>
          <span
            aria-live="polite"
            className={`ml-2 text-warning transition-opacity ${isPlaceholderData ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
          >
            {t('updatingPage')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage <= 1 || isFetching}
            onClick={() => goToPage(currentPage - 1)}
            className="h-8 gap-1 px-2.5 font-mono text-xs"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>{t('prevPageBtn')}</span>
          </Button>

          {pageNumbers.map((pageNum) => (
            <Button
              key={`page-${String(pageNum)}`}
              data-testid={`leaderboard-page-${String(pageNum)}-btn`}
              variant="outline"
              size="sm"
              disabled={isFetching}
              onClick={() => goToPage(pageNum)}
              className={`h-8 min-w-8 px-2.5 font-mono text-xs tabular-nums ${
                pageNum === currentPage
                  ? 'border-brand-accent/70 bg-brand-accent/10 text-brand-accent hover:bg-brand-accent/15 hover:text-brand-accent'
                  : ''
              }`}
            >
              {pageNum}
            </Button>
          ))}

          <Button
            variant="outline"
            size="sm"
            disabled={currentPage >= totalPages || !data?.hasMore || isFetching}
            onClick={() => goToPage(currentPage + 1)}
            className="h-8 gap-1 px-2.5 font-mono text-xs"
          >
            <span>{t('nextPageBtn')}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </section>
  )
}
