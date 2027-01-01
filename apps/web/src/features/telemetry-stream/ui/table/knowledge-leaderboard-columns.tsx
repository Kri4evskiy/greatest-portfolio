'use client'

import {
  type ArticleMeta,
  getKnowledgeCategoryLabel,
  type KnowledgeMetricsSortBy,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { Button } from '@repo/ui'
import { ArrowDown, Eye, ThumbsUp } from 'lucide-react'
import type { ObservabilityColumnDef } from './observability-data-table'

export interface KnowledgeLeaderboardColumnLabels {
  articleSlug: string
  category: string
  views: string
  helpful: string
}

interface CreateKnowledgeLeaderboardColumnsParams {
  locale: SupportedLocale
  offset: number
  sortBy: KnowledgeMetricsSortBy
  onSortChange: (value: KnowledgeMetricsSortBy) => void
  labels: KnowledgeLeaderboardColumnLabels
}

export function createKnowledgeLeaderboardColumns({
  locale,
  offset,
  sortBy,
  onSortChange,
  labels,
}: CreateKnowledgeLeaderboardColumnsParams): ObservabilityColumnDef<ArticleMeta>[] {
  return [
    {
      id: 'rank',
      header: () => '#',
      meta: {
        headerClassName: 'w-px whitespace-nowrap px-3 py-2.5 font-medium',
        cellClassName:
          'col-start-1 row-start-1 block font-mono text-xs font-medium tabular-nums text-brand-accent md:table-cell md:w-px md:whitespace-nowrap md:px-3 md:py-2.5 md:align-middle',
      },
      cell: ({ row }) => `#${String(offset + row.index + 1).padStart(2, '0')}`,
    },
    {
      accessorKey: 'slug',
      header: () => labels.articleSlug,
      meta: {
        headerClassName: 'w-full px-3 py-2.5 font-medium',
        cellClassName:
          'col-start-2 col-span-3 row-start-1 block min-w-0 break-all font-mono text-xs font-medium text-foreground md:table-cell md:w-full md:break-words md:px-3 md:py-2.5 md:align-middle',
      },
      cell: ({ row }) => row.original.slug,
    },
    {
      accessorKey: 'category',
      header: () => labels.category,
      meta: {
        headerClassName: 'w-px whitespace-nowrap px-3 py-2.5 font-medium',
        cellClassName:
          'col-start-2 row-start-2 block truncate font-mono text-[11px] text-muted-foreground md:table-cell md:w-px md:whitespace-nowrap md:px-3 md:py-2.5 md:align-middle',
      },
      cell: ({ row }) => getKnowledgeCategoryLabel(row.original.category, locale),
    },
    {
      accessorKey: 'viewsCount',
      header: () => (
        <Button
          type="button"
          variant="ghost"
          size="inline"
          onClick={() => onSortChange('viewsCount')}
          className={`gap-1 font-mono text-[10px] uppercase tracking-[0.12em] hover:bg-transparent hover:text-foreground ${
            sortBy === 'viewsCount' ? 'text-brand-accent' : 'text-muted-foreground'
          }`}
        >
          <span>{labels.views}</span>
          {sortBy === 'viewsCount' ? <ArrowDown className="h-3 w-3" /> : null}
        </Button>
      ),
      meta: {
        headerClassName: 'w-px whitespace-nowrap px-3 py-2.5 text-right font-medium',
        cellClassName:
          'col-start-3 row-start-2 block whitespace-nowrap text-right font-mono text-xs font-semibold tabular-nums text-foreground md:table-cell md:w-px md:px-3 md:py-2.5 md:align-middle',
      },
      cell: ({ row }) => (
        <span className="inline-flex items-center justify-end gap-1">
          <Eye aria-hidden="true" className="h-3 w-3 text-muted-foreground md:hidden" />
          <span>{row.original.viewsCount}</span>
        </span>
      ),
    },
    {
      accessorKey: 'helpfulCount',
      header: () => (
        <Button
          type="button"
          variant="ghost"
          size="inline"
          onClick={() => onSortChange('helpfulCount')}
          className={`gap-1 font-mono text-[10px] uppercase tracking-[0.12em] hover:bg-transparent hover:text-foreground ${
            sortBy === 'helpfulCount' ? 'text-brand-accent' : 'text-muted-foreground'
          }`}
        >
          <span>{labels.helpful}</span>
          {sortBy === 'helpfulCount' ? <ArrowDown className="h-3 w-3" /> : null}
        </Button>
      ),
      meta: {
        headerClassName: 'w-px whitespace-nowrap px-3 py-2.5 text-right font-medium',
        cellClassName:
          'col-start-4 row-start-2 block whitespace-nowrap text-right font-mono text-xs font-semibold tabular-nums text-success md:table-cell md:w-px md:px-3 md:py-2.5 md:align-middle',
      },
      cell: ({ row }) => (
        <span className="inline-flex items-center justify-end gap-1">
          <ThumbsUp aria-hidden="true" className="h-3 w-3 text-success/80 md:hidden" />
          <span>{row.original.helpfulCount}</span>
        </span>
      ),
    },
  ]
}
