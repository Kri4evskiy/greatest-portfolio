'use client'

import {
  type AuthModalOpenSource,
  EXPLORATION_MILESTONES,
  EXPLORATION_STEPS,
  type ExplorationMilestone,
} from '@repo/shared-schemas'
import { Button } from '@repo/ui'
import { ArrowRight, ArrowUpRight, Check, KeyRound } from 'lucide-react'
import { useEffect } from 'react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import {
  useExplorationActions,
  useExploredMilestones,
  useHasHydratedExploration,
} from '@/shared/store/use-exploration-store'
import { useUIActions } from '@/shared/store/use-ui-store'

export interface GuidedExplorationLabels {
  heading: string
  progressByCount: readonly string[]
  progressAllDone: string
  nextPrefix: string
  stepLabels: Record<ExplorationMilestone, string>
  nextSteps: Record<ExplorationMilestone, string>
}

interface WorkspaceUnlockButtonProps {
  unlockCta: string
  openKbCta: string
}

export function WorkspaceUnlockButton({ unlockCta, openKbCta }: WorkspaceUnlockButtonProps) {
  const router = useRouter()
  const { isUnlocked } = useCachedAuth()
  const { openAuthModal } = useUIActions()

  const handleWorkspaceClick = () => {
    if (isUnlocked) {
      router.push(APP_ROUTES.knowledgeBase)
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: 'home_closing_cta' })
    openAuthModal(APP_ROUTES.knowledgeBase)
  }

  return (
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
  )
}

interface GuidedExplorationTourProps {
  labels: GuidedExplorationLabels
}

export function GuidedExplorationTour({ labels }: GuidedExplorationTourProps) {
  const router = useRouter()
  const { isUnlocked } = useCachedAuth()
  const { openAuthModal, openCommandPalette } = useUIActions()

  const explored = useExploredMilestones()
  const hasHydratedExploration = useHasHydratedExploration()
  const { hydrateFromSession } = useExplorationActions()

  useEffect(() => {
    hydrateFromSession()
  }, [hydrateFromSession])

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
  const progressText =
    exploredCount >= totalMilestones
      ? labels.progressAllDone
      : (labels.progressByCount[exploredCount] ?? labels.progressByCount[0] ?? '')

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
    <div className="mt-6 space-y-3 border-t border-border/60 pt-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
          <span className="font-medium uppercase tracking-[0.12em] text-muted-foreground">{labels.heading}</span>
          <span className="text-foreground/85">{progressText}</span>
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
              <span className="mr-1 font-mono text-brand-accent">{labels.nextPrefix}</span>
              <span>{labels.nextSteps[nextMilestone]}</span>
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
              <span className="truncate">{labels.stepLabels[step]}</span>
            </Button>
          )
        })}
      </div>
    </div>
  )
}
