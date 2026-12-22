'use client'

import {
  type AuthModalOpenSource,
  EXPLORATION_MILESTONES,
  EXPLORATION_STEPS,
  type ExplorationMilestone,
  type SupportedLocale,
  TECH_RADAR_COUNT,
} from '@repo/shared-schemas'
import { Button, HairlineRowButton } from '@repo/ui'
import { ArrowRight, ArrowUpRight, Check, Flame, KeyRound, Lock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type PointerEvent, useEffect, useMemo, useRef } from 'react'
import { useTrendingArticles } from '@/entities/knowledge-article/queries/use-knowledge-metrics'
import { useVisitorProfile } from '@/features/auth/queries/use-visitor-profile'
import { useSystemCapabilities } from '@/shared/api/use-system-capabilities'
import { APP_ROUTES, buildKnowledgeBasePath } from '@/shared/i18n/app-routes'
import { useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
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
}

interface LiveSystemBentoCardProps {
  locale: SupportedLocale
  articleMap: Record<string, BentoArticleProjection>
  defaultTrending: readonly BentoArticleProjection[]
}

export function LiveSystemBentoCard({ articleMap, defaultTrending }: LiveSystemBentoCardProps) {
  const t = useTranslations('Hero.bento')
  const router = useRouter()
  const { openCommandPalette, openAuthModal } = useUIActions()
  const { data: profile } = useVisitorProfile()
  const { data: capabilities, isPending: isCapabilitiesPending, isError: isCapabilitiesError } = useSystemCapabilities()
  const { data: trendingResponse } = useTrendingArticles(3)

  const explored = useExploredMilestones()
  const hasHydratedExploration = useHasHydratedExploration()
  const { hydrateFromSession } = useExplorationActions()

  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    hydrateFromSession()
  }, [hydrateFromSession])

  const currentRole = profile?.role ?? 'GUEST'
  const isUnlocked = currentRole === 'USER' || currentRole === 'ADMIN'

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
  const isApiChecking = isCapabilitiesPending && !capabilities && !isCapabilitiesError
  const statusText = isApiOnline
    ? isRedisLive
      ? t('statusOnline')
      : t('statusFallback')
    : isApiChecking
      ? t('statusChecking')
      : t('statusOffline')

  const openProtectedTarget = (href: string, source: AuthModalOpenSource) => {
    if (isUnlocked) {
      router.push(href)
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source })
    openAuthModal(href)
  }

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

  const handleStepClick = (milestone: ExplorationMilestone) => {
    switch (milestone) {
      case EXPLORATION_STEPS.CMD_K:
        openCommandPalette('')
        break
      case EXPLORATION_STEPS.THIS_PROJECT_KB:
        openProtectedTarget(`${APP_ROUTES.knowledgeBase}/this-project`, 'bento_step_this_project')
        break
      case EXPLORATION_STEPS.TECH_RADAR_ADR:
        router.push(`${APP_ROUTES.architecture}#tech-radar`)
        break
      case EXPLORATION_STEPS.CV_VIEW:
        router.push(APP_ROUTES.cv)
        break
      case EXPLORATION_STEPS.SYSTEM_STATUS:
        openProtectedTarget(APP_ROUTES.systemStatus, 'bento_step_system_status')
        break
      case EXPLORATION_STEPS.ACCOUNT_AUTH:
        openProtectedTarget(APP_ROUTES.knowledgeBase, 'bento_step_account_auth')
        break
    }
  }

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      className="group/bento relative overflow-hidden rounded-2xl border border-border/80 bg-surface-subtle/65 p-4 shadow-2xs sm:p-4.5"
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

      <div className="relative space-y-3">
        {/* 1. Live System Heartbeat Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
          <Button
            type="button"
            variant="ghost"
            size="inline"
            onClick={() => openProtectedTarget(APP_ROUTES.systemStatus, 'bento_status_bar')}
            className="min-w-0 justify-start gap-2 font-mono text-[11px] text-foreground hover:bg-transparent hover:text-brand-accent"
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
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="inline"
            onClick={() => openProtectedTarget(APP_ROUTES.systemStatus, 'bento_inspect_btn')}
            className="group shrink-0 gap-1 font-mono text-[11px] font-normal text-muted-foreground hover:bg-transparent hover:text-brand-accent"
          >
            {!isUnlocked ? <Lock aria-hidden="true" className="h-2.5 w-2.5 opacity-70" /> : null}
            <span>{t('inspectStatus')}</span>
            <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Button>
        </div>

        {/* 2. Platform Access Doors & Auth Funnel CTA */}
        <div className="space-y-2 border-b border-border/60 pb-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {t('platformHeading')}
            </p>
            <span
              className={`font-mono text-[10px] ${isUnlocked ? 'font-medium text-success' : 'text-muted-foreground'}`}
            >
              {isUnlocked ? t('platformBadgeUnlocked', { role: currentRole }) : t('platformBadgeLocked')}
            </span>
          </div>

          <div className="divide-y divide-border/45">
            <HairlineRowButton
              onClick={() => openProtectedTarget(`${APP_ROUTES.knowledgeBase}/this-project`, 'bento_door_this_project')}
              className="group flex items-center justify-between gap-3 py-1.5"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {!isUnlocked ? (
                    <Lock aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                  ) : null}
                  <span className="truncate">{t('doorNotesTitle')}</span>
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorNotesMeta')}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </HairlineRowButton>

            <HairlineRowButton
              onClick={() => openProtectedTarget(APP_ROUTES.knowledgeBase, 'bento_door_kb')}
              className="group flex items-center justify-between gap-3 py-1.5"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {!isUnlocked ? (
                    <Lock aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                  ) : null}
                  <span className="truncate">{t('doorKbTitle')}</span>
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorKbMeta')}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </HairlineRowButton>

            <HairlineRowButton
              onClick={() => openProtectedTarget(APP_ROUTES.systemStatus, 'bento_door_status')}
              className="group flex items-center justify-between gap-3 py-1.5"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {!isUnlocked ? (
                    <Lock aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                  ) : null}
                  <span className="truncate">{t('doorStatusTitle')}</span>
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorStatusMeta')}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </HairlineRowButton>

            <HairlineRowButton
              onClick={() => openProtectedTarget(APP_ROUTES.lab, 'bento_door_lab')}
              className="group flex items-center justify-between gap-3 py-1.5"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {!isUnlocked ? (
                    <Lock aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                  ) : null}
                  <span className="truncate">{t('doorLabTitle')}</span>
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorLabMeta')}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </HairlineRowButton>
          </div>

          {!isUnlocked ? (
            <div className="space-y-1.5 pt-1">
              <Button
                type="button"
                variant="accent"
                size="sm"
                onClick={() => openProtectedTarget(APP_ROUTES.knowledgeBase, 'bento_unlock_cta')}
                className="h-9 w-full justify-center gap-2 text-xs font-medium"
              >
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                <span>{t('unlockCta')}</span>
              </Button>
              <p className="text-center font-mono text-[10px] text-muted-foreground">{t('unlockHint')}</p>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push(APP_ROUTES.knowledgeBase)}
              className="h-8 w-full justify-between px-3 font-mono text-xs"
            >
              <span>{t('openWorkspaceCta')}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-brand-accent" />
            </Button>
          )}
        </div>

        {/* 3. Trending Notes (Redis ZSET with Zero-CLS SSR Fallback) */}
        <div className="space-y-1.5 border-b border-border/60 pb-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              <Flame className="h-3 w-3 text-brand-accent" />
              <span>{t('trendingHeading')}</span>
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {resolvedTrending.isLiveRedis ? t('trendingRedisBadge') : t('trendingCuratedBadge')}
            </span>
          </div>

          <div className="min-h-[4.75rem] divide-y divide-border/45">
            {resolvedTrending.items.map((item) => {
              const href = buildKnowledgeBasePath(item.routePath)
              return (
                <HairlineRowButton
                  key={item.slug}
                  onClick={() => openProtectedTarget(href, 'bento_trending_note')}
                  className="group flex items-center justify-between gap-2 py-1 text-xs hover:text-brand-accent"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    {!isUnlocked ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground/70" /> : null}
                    <span className="truncate text-foreground/90 group-hover:text-brand-accent">{item.title}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
                    {typeof item.viewsCount === 'number' && item.viewsCount > 0 ? <span>{item.viewsCount}</span> : null}
                    <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
                  </span>
                </HairlineRowButton>
              )
            })}
          </div>
        </div>

        {/* 4. Expanded Action-First Guided Exploration Progress */}
        <div className="space-y-2">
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

          {/* Interactive 6-Milestone Micro-Grid */}
          <div className="grid grid-cols-2 gap-1.5 pt-0.5 sm:grid-cols-3">
            {EXPLORATION_MILESTONES.map((step) => {
              const isDone = hasHydratedExploration && Boolean(explored[step])
              return (
                <Button
                  key={step}
                  type="button"
                  variant="outline"
                  size="inline"
                  onClick={() => handleStepClick(step)}
                  className={`justify-start gap-1.5 px-2 py-1 text-left font-mono text-[10px] font-normal ${
                    isDone
                      ? 'border-brand-accent/35 bg-brand-accent/10 text-foreground hover:bg-brand-accent/15 hover:text-foreground'
                      : 'border-border/60 bg-background/55 text-muted-foreground hover:border-brand-accent/40 hover:bg-background/80 hover:text-foreground'
                  }`}
                >
                  {isDone ? (
                    <Check aria-hidden="true" className="h-2.5 w-2.5 shrink-0 text-brand-accent" />
                  ) : (
                    <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-border" />
                  )}
                  <span className="truncate">{t(`stepLabels.${step}`, { count: TECH_RADAR_COUNT })}</span>
                </Button>
              )
            })}
          </div>

          {nextMilestone ? (
            <HairlineRowButton
              onClick={() => handleStepClick(nextMilestone)}
              className="group flex items-center justify-between gap-2 py-0 pt-0.5 text-[11px] text-muted-foreground hover:text-foreground"
            >
              <span className="truncate">
                <span className="mr-1 font-mono text-brand-accent">{t('nextPrefix')}</span>
                <span>{t(`nextSteps.${nextMilestone}`)}</span>
              </span>
              <ArrowRight className="h-3 w-3 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </HairlineRowButton>
          ) : null}
        </div>
      </div>
    </div>
  )
}
