'use client'

import {
  type AuthModalOpenSource,
  EXPLORATION_MILESTONES,
  EXPLORATION_STEPS,
  type ExplorationMilestone,
  TECH_RADAR_COUNT,
} from '@repo/shared-schemas'
import { Button } from '@repo/ui'
import { ArrowRight, ArrowUpRight, Check, KeyRound } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect } from 'react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { Link, useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import {
  useExplorationActions,
  useExploredMilestones,
  useHasHydratedExploration,
} from '@/shared/store/use-exploration-store'
import { useUIActions } from '@/shared/store/use-ui-store'

interface WorkfolioClosingCtaProps {
  eyebrow: string
  title: string
  description: string
  unlockCta: string
  openKbCta: string
  architectureCta: string
  cvCta: string
}

export function WorkfolioClosingCta({
  eyebrow,
  title,
  description,
  unlockCta,
  openKbCta,
  architectureCta,
  cvCta,
}: WorkfolioClosingCtaProps) {
  const tExplore = useTranslations('Hero.exploration')
  const router = useRouter()
  const { isUnlocked } = useCachedAuth()
  const { openAuthModal, openCommandPalette } = useUIActions()

  const explored = useExploredMilestones()
  const hasHydratedExploration = useHasHydratedExploration()
  const { hydrateFromSession } = useExplorationActions()

  useEffect(() => {
    hydrateFromSession()
  }, [hydrateFromSession])

  const handleWorkspaceClick = () => {
    if (isUnlocked) {
      router.push(APP_ROUTES.knowledgeBase)
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: 'home_closing_cta' })
    openAuthModal(APP_ROUTES.knowledgeBase)
  }

  const openProtectedTarget = (href: string, source: AuthModalOpenSource) => {
    if (isUnlocked) {
      router.push(href)
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source })
    openAuthModal(href)
  }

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
      case EXPLORATION_STEPS.INTERACTIVE_LAB:
        openProtectedTarget(APP_ROUTES.lab, 'bento_step_interactive_lab')
        break
    }
  }

  return (
    <section className="rounded-2xl border border-border/75 bg-surface-subtle/60 p-6 sm:p-8">
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="min-w-0 max-w-2xl space-y-2">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-accent">{eyebrow}</p>
          <h2 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">{title}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>

        <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-fit">
          <Button
            type="button"
            variant="accent"
            size="lg"
            onClick={handleWorkspaceClick}
            className="group w-full justify-center gap-2 whitespace-nowrap"
          >
            {!isUnlocked ? <KeyRound className="h-4 w-4 shrink-0" /> : null}
            <span>{isUnlocked ? openKbCta : unlockCta}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Button>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-2">
            <Button
              asChild
              variant="outline"
              size="lg"
              className="group w-full justify-center gap-2 whitespace-nowrap sm:w-auto sm:grow"
            >
              <Link href={APP_ROUTES.architecture}>
                <span>{architectureCta}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
              </Link>
            </Button>

            <Button
              asChild
              variant="outline"
              size="lg"
              className="group w-full justify-center gap-1.5 whitespace-nowrap sm:w-auto sm:grow"
            >
              <Link href={APP_ROUTES.cv}>
                <span>{cvCta}</span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Migrated Action-First Guided Exploration Tour (Option A: kept off above-the-fold Hero) */}
      <div className="mt-6 space-y-3 border-t border-border/60 pt-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
            <span className="font-medium uppercase tracking-[0.12em] text-muted-foreground">{tExplore('heading')}</span>
            <span className="text-foreground/85">
              {exploredCount >= totalMilestones
                ? tExplore('progressAllDone')
                : tExplore('progressLabel', { done: exploredCount, total: totalMilestones })}
            </span>
            <span className="text-brand-accent">{Math.round((exploredCount / totalMilestones) * 100)}%</span>
          </div>

          {nextMilestone ? (
            <Button
              type="button"
              variant="ghost"
              size="inline"
              onClick={() => handleStepClick(nextMilestone)}
              className="group max-w-full justify-start gap-1.5 text-xs font-normal text-muted-foreground hover:bg-transparent hover:text-foreground sm:justify-end"
            >
              <span className="truncate">
                <span className="mr-1 font-mono text-brand-accent">{tExplore('nextPrefix')}</span>
                <span>{tExplore(`nextSteps.${nextMilestone}`, { count: TECH_RADAR_COUNT })}</span>
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </Button>
          ) : null}
        </div>

        <div className="h-1 w-full overflow-hidden rounded-full bg-border/60">
          <div
            className="h-full rounded-full bg-brand-accent transition-[width] duration-300"
            style={{ width: `${(exploredCount / totalMilestones) * 100}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
          {EXPLORATION_MILESTONES.map((step) => {
            const isDone = hasHydratedExploration && Boolean(explored[step])
            return (
              <Button
                key={step}
                type="button"
                variant="outline"
                size="inline"
                onClick={() => handleStepClick(step)}
                className={`justify-start gap-1.5 px-2.5 py-1.5 text-left font-mono text-[11px] font-normal ${
                  isDone
                    ? 'border-brand-accent/35 bg-brand-accent/10 text-foreground hover:bg-brand-accent/15 hover:text-foreground'
                    : 'border-border/60 bg-background/55 text-muted-foreground hover:border-brand-accent/40 hover:bg-background/80 hover:text-foreground'
                }`}
              >
                {isDone ? (
                  <Check aria-hidden="true" className="h-3 w-3 shrink-0 text-brand-accent" />
                ) : (
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-border" />
                )}
                <span className="truncate">{tExplore(`stepLabels.${step}`, { count: TECH_RADAR_COUNT })}</span>
              </Button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
