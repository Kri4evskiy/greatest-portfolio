'use client'

import type { KnowledgeCategory } from '@repo/shared-schemas'
import { Button, Skeleton } from '@repo/ui'
import { Database, Eye, Loader2, ThumbsUp } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'
import {
  useIncrementHelpfulMutation,
  useIncrementViewMutation,
  useKnowledgeMetrics,
} from '@/entities/knowledge-article/queries/use-knowledge-metrics'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { usePathname } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { explorationStore } from '@/shared/store/use-exploration-store'
import { useUIActions } from '@/shared/store/use-ui-store'

export function ArticleMetricsBar({ slug, category }: { slug: string; category: KnowledgeCategory }) {
  const t = useTranslations('KnowledgeBase')
  const pathname = usePathname()
  const { isUnlocked } = useCachedAuth()
  const { openGuestPassModal } = useUIActions()

  const { data: metricsList, isPending: isMetricsPending } = useKnowledgeMetrics(true)
  const { mutate: recordArticleView } = useIncrementViewMutation()
  const { mutate: recordArticleHelpful, isPending: isMarkingHelpful } = useIncrementHelpfulMutation()
  const viewRecordedRef = useRef<string | null>(null)

  useEffect(() => {
    if (category === 'this-project') {
      explorationStore.getState().actions.markExplored('this_project_kb')
    }
  }, [category])

  useEffect(() => {
    if (!isUnlocked || viewRecordedRef.current === slug) {
      return
    }
    viewRecordedRef.current = slug
    recordArticleView({ slug, category })
    trackEvent(CLIENT_ANALYTICS_EVENTS.articleRead, { slug, category })
  }, [isUnlocked, slug, category, recordArticleView])

  const currentMetric = metricsList?.find((m) => m.slug === slug)
  const isLoadingCounts = isMetricsPending && !currentMetric
  const viewsCount = currentMetric?.viewsCount ?? 0
  const helpfulCount = currentMetric?.helpfulCount ?? 0

  const handleHelpfulClick = () => {
    if (!isUnlocked) {
      openGuestPassModal(pathname)
      return
    }
    recordArticleHelpful({ slug, category })
    trackEvent(CLIENT_ANALYTICS_EVENTS.articleHelpfulClicked, { slug, category })
  }

  return (
    <div className="my-6 flex flex-wrap items-center justify-between gap-3 border-y border-border/60 py-3">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-1.5 font-mono text-muted-foreground">
          <Eye className="h-3.5 w-3.5 text-brand-accent" />
          {isLoadingCounts ? (
            <Skeleton className="h-4 w-16 rounded-xs" />
          ) : (
            <span>{t('viewsLabel', { count: viewsCount })}</span>
          )}
        </div>
        <span aria-hidden="true" className="text-border">
          ·
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
          <Database className="h-3 w-3 text-success" />
          <span>{t('indexedDbBadge')}</span>
        </span>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isMarkingHelpful}
        onClick={handleHelpfulClick}
        className="h-8 gap-1.5 font-mono text-xs"
      >
        {isMarkingHelpful ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-success" />
        ) : (
          <ThumbsUp className="h-3.5 w-3.5 text-success" />
        )}
        {isLoadingCounts ? (
          <Skeleton className="h-3.5 w-14 rounded-xs" />
        ) : (
          <span>{t('helpfulBtn', { count: helpfulCount })}</span>
        )}
      </Button>
    </div>
  )
}
