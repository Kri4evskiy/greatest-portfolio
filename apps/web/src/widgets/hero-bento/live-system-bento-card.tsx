'use client'

import {
  EXPLORATION_MILESTONES,
  EXPLORATION_STEPS,
  type ExplorationMilestone,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { ArrowRight, ArrowUpRight, Flame, Lock, Search } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type PointerEvent, useEffect, useMemo, useRef } from 'react'
import { useTrendingArticles } from '@/entities/knowledge-article/queries/use-knowledge-metrics'
import { useVisitorProfile } from '@/features/auth/queries/use-visitor-profile'
import { prefetchKnowledgeSearchIndex } from '@/features/search/search-index-client'
import { useSystemCapabilities } from '@/features/telemetry-stream/queries/use-system-observability'
import { useSectionNavigation } from '@/shared/hooks/use-section-navigation'
import { APP_ROUTES, buildKnowledgeBasePath } from '@/shared/i18n/app-routes'
import { Link, useRouter } from '@/shared/i18n/navigation'
import {
  useExplorationActions,
  useExploredMilestones,
  useHasHydratedExploration,
} from '@/shared/store/use-exploration-store'
import { useUIActions } from '@/shared/store/use-ui-store'

export interface BentoArticleProjection {
  slug: string
  routePath: string
  title: string
  isPublic: boolean
}

interface LiveSystemBentoCardProps {
  locale: SupportedLocale
  articleMap: Record<string, BentoArticleProjection>
  defaultTrending: readonly BentoArticleProjection[]
  labSoonLabel: string
}

export function LiveSystemBentoCard({ locale, articleMap, defaultTrending, labSoonLabel }: LiveSystemBentoCardProps) {
  const t = useTranslations('Hero.bento')
  const router = useRouter()
  const { scrollToSection } = useSectionNavigation()
  const { openCommandPalette, openGuestPassModal } = useUIActions()
  const { data: profile } = useVisitorProfile()
  const { data: capabilities, isError: isCapabilitiesError } = useSystemCapabilities()
  const { data: trendingResponse } = useTrendingArticles(3)

  const explored = useExploredMilestones()
  const hasHydratedExploration = useHasHydratedExploration()
  const { hydrateFromSession } = useExplorationActions()

  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    hydrateFromSession()
  }, [hydrateFromSession])

  const isUnlocked = profile?.role === 'USER' || profile?.role === 'ADMIN'

  // Zero-rerender spotlight position via CSS custom properties on ref
  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    el.style.setProperty('--my', `${e.clientY - rect.top}px`)
  }

  const isRedisLive = capabilities?.integrations.redisCache === true || capabilities?.rateLimiter === 'redis'
  const isApiOnline = Boolean(capabilities) && !isCapabilitiesError

  const statusText = isApiOnline ? (isRedisLive ? t('statusOnline') : t('statusFallback')) : t('statusOffline')

  // Merge live Redis ZSET trending slugs with server-projected titles/paths (Zero-CLS fallback to featured notes)
  const resolvedTrending = useMemo((): {
    isLiveRedis: boolean
    items: Array<BentoArticleProjection & { viewsCount?: number | undefined }>
  } => {
    const liveItems = trendingResponse?.items ?? []
    const matched: Array<BentoArticleProjection & { viewsCount?: number | undefined }> = []

    for (const entry of liveItems) {
      const projection = articleMap[entry.slug]
      if (projection) {
        matched.push({
          ...projection,
          viewsCount: entry.viewsCount,
        })
      }
      if (matched.length === 3) break
    }

    if (matched.length > 0) {
      return {
        isLiveRedis: trendingResponse?.source === 'redis-zset',
        items: matched,
      }
    }

    return {
      isLiveRedis: false,
      items: defaultTrending.slice(0, 3).map((item) => ({ ...item })),
    }
  }, [articleMap, defaultTrending, trendingResponse])

  const exploredCount = hasHydratedExploration
    ? EXPLORATION_MILESTONES.filter((key) => Boolean(explored[key])).length
    : 0
  const totalMilestones = EXPLORATION_MILESTONES.length
  const nextMilestone: ExplorationMilestone | null = hasHydratedExploration
    ? (EXPLORATION_MILESTONES.find((key) => !explored[key]) ?? null)
    : EXPLORATION_STEPS.CMD_K

  const handleNextStepClick = (milestone: ExplorationMilestone) => {
    switch (milestone) {
      case EXPLORATION_STEPS.CMD_K:
        openCommandPalette('')
        break
      case EXPLORATION_STEPS.THIS_PROJECT_KB:
        router.push(`${APP_ROUTES.knowledgeBase}/this-project`)
        break
      case EXPLORATION_STEPS.TECH_RADAR_ADR:
        scrollToSection('tech-radar')
        break
      case EXPLORATION_STEPS.CV_VIEW:
        router.push(APP_ROUTES.cv)
        break
      case EXPLORATION_STEPS.SYSTEM_STATUS:
        router.push(APP_ROUTES.systemStatus)
        break
      case EXPLORATION_STEPS.GUEST_PASS_AUTH:
        openGuestPassModal(APP_ROUTES.knowledgeBase)
        break
    }
  }

  const handleOpenTrending = (item: BentoArticleProjection) => {
    const href = buildKnowledgeBasePath(item.routePath)
    if (!item.isPublic && !isUnlocked) {
      openGuestPassModal(href)
      return
    }
    router.push(href)
  }

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      className="group/bento relative overflow-hidden rounded-2xl border border-border/80 bg-surface-subtle/65 p-5 shadow-2xs"
    >
      {/* Subtle zero-rerender spotlight glow (dark & light friendly, disabled under reduced-motion) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px opacity-0 transition-opacity duration-300 group-hover/bento:opacity-100 motion-reduce:hidden"
        style={{
          background:
            'radial-gradient(360px circle at var(--mx, 50%) var(--my, 0%), hsl(var(--brand-accent) / 0.08), transparent 70%)',
        }}
      />

      <div className="relative space-y-4">
        {/* 1. Live System Status Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
          <Link
            href={APP_ROUTES.systemStatus}
            className="inline-flex min-w-0 items-center gap-2 font-mono text-[11px] font-medium text-foreground transition-colors hover:text-brand-accent"
          >
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              {isApiOnline ? (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-70" />
              ) : null}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  isApiOnline ? 'bg-success' : 'bg-muted-foreground/60'
                }`}
              />
            </span>
            <span className="truncate">{statusText}</span>
          </Link>

          <Link
            href={APP_ROUTES.systemStatus}
            className="group inline-flex shrink-0 items-center gap-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:text-brand-accent"
          >
            <span>{t('inspectStatus')}</span>
            <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* 2. Built-in Cmd+K Quick Search Trigger */}
        <button
          type="button"
          onMouseEnter={() => prefetchKnowledgeSearchIndex(locale)}
          onFocus={() => prefetchKnowledgeSearchIndex(locale)}
          onClick={() => openCommandPalette('')}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-border/75 bg-background/85 px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:border-brand-accent/50 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-accent/40"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate">{t('searchPlaceholder')}</span>
          </span>
          <kbd className="shrink-0 rounded-xs border border-border bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ⌘K
          </kbd>
        </button>

        {/* 3. Trending Articles (Redis ZSET with Zero-CLS SSR Fallback) */}
        <div className="space-y-1.5 border-b border-border/60 pb-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              <Flame className="h-3 w-3 text-brand-accent" />
              <span>{t('trendingHeading')}</span>
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {resolvedTrending.isLiveRedis ? t('trendingRedisBadge') : t('trendingCuratedBadge')}
            </span>
          </div>

          <div className="min-h-[6.25rem] divide-y divide-border/45">
            {resolvedTrending.items.map((item) => {
              const needsUnlock = !item.isPublic && !isUnlocked
              return (
                <button
                  key={item.slug}
                  type="button"
                  onClick={() => handleOpenTrending(item)}
                  className="group flex w-full items-center justify-between gap-2 py-1.5 text-left text-xs transition-colors hover:text-brand-accent"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {needsUnlock ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground/70" /> : null}
                    <span className="truncate text-foreground/90 group-hover:text-brand-accent">{item.title}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                    {typeof item.viewsCount === 'number' && item.viewsCount > 0 ? <span>{item.viewsCount}</span> : null}
                    <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* 4. Explore Under the Hood — 4 Native Doors */}
        <div className="space-y-1">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('exploreHeading')}
          </p>
          <div className="divide-y divide-border/45">
            <Link
              href={`${APP_ROUTES.knowledgeBase}/this-project`}
              className="group flex items-center justify-between gap-3 py-2 transition-colors"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {t('doorNotesTitle')}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorNotesMeta')}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </Link>

            <Link href={APP_ROUTES.cv} className="group flex items-center justify-between gap-3 py-2 transition-colors">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {t('doorCvTitle')}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorCvMeta')}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </Link>

            <Link
              href={APP_ROUTES.systemStatus}
              className="group flex items-center justify-between gap-3 py-2 transition-colors"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {t('doorStatusTitle')}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorStatusMeta')}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </Link>

            {/* Disabled Interactive Lab slot calibrated for Priority #2 */}
            <div
              aria-disabled="true"
              className="flex cursor-not-allowed items-center justify-between gap-3 py-2 opacity-60"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-medium text-muted-foreground">{t('doorLabTitle')}</p>
                  <span className="rounded-xs border border-border/80 px-1 py-px font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                    {labSoonLabel}
                  </span>
                </div>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorLabMeta')}</p>
              </div>
            </div>
          </div>
        </div>

        {/* 5. Action-First Guided Exploration Progress */}
        <div className="space-y-2 border-t border-border/60 pt-3">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
            <span className="text-muted-foreground">
              {exploredCount >= totalMilestones
                ? t('progressAllDone')
                : t('progressLabel', { done: exploredCount, total: totalMilestones })}
            </span>
            <span className="text-[10px] text-brand-accent">
              {Math.round((exploredCount / totalMilestones) * 100)}%
            </span>
          </div>

          <div className="h-1 w-full overflow-hidden rounded-full bg-border/60">
            <div
              className="h-full rounded-full bg-brand-accent transition-[width] duration-300"
              style={{ width: `${(exploredCount / totalMilestones) * 100}%` }}
            />
          </div>

          {nextMilestone ? (
            <button
              type="button"
              onClick={() => handleNextStepClick(nextMilestone)}
              className="group flex w-full items-center justify-between gap-2 pt-0.5 text-left text-[11px] text-muted-foreground transition-colors hover:text-foreground"
            >
              <span className="truncate">
                <span className="mr-1 font-mono text-brand-accent">{t('nextPrefix')}</span>
                <span>{t(`nextSteps.${nextMilestone}`)}</span>
              </span>
              <ArrowRight className="h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
