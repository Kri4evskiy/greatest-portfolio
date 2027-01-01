import {
  EXPLORATION_MILESTONES,
  EXPLORATION_STEPS,
  type ExplorationMilestone,
  type SupportedLocale,
  TECH_RADAR_COUNT,
} from '@repo/shared-schemas'
import { Button } from '@repo/ui'
import { ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/shared/i18n/navigation'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { ScrollReveal } from '@/shared/ui/scroll-reveal'
import {
  type GuidedExplorationLabels,
  GuidedExplorationTour,
  WorkspaceUnlockButton,
} from './workfolio-closing-cta-islands'

interface WorkfolioClosingCtaProps {
  locale: SupportedLocale
}

export async function WorkfolioClosingCta({ locale }: WorkfolioClosingCtaProps) {
  const t = await getTranslations({ locale, namespace: 'Hero' })
  const totalMilestones = EXPLORATION_MILESTONES.length

  const stepLabels: Record<ExplorationMilestone, string> = {
    [EXPLORATION_STEPS.CMD_K]: t('exploration.stepLabels.cmd_k'),
    [EXPLORATION_STEPS.THIS_PROJECT_KB]: t('exploration.stepLabels.this_project_kb'),
    [EXPLORATION_STEPS.TECH_RADAR_ADR]: t('exploration.stepLabels.tech_radar_adr', { count: TECH_RADAR_COUNT }),
    [EXPLORATION_STEPS.CV_VIEW]: t('exploration.stepLabels.cv_view'),
    [EXPLORATION_STEPS.SYSTEM_STATUS]: t('exploration.stepLabels.system_status'),
    [EXPLORATION_STEPS.INTERACTIVE_LAB]: t('exploration.stepLabels.interactive_lab'),
  }

  const nextSteps: Record<ExplorationMilestone, string> = {
    [EXPLORATION_STEPS.CMD_K]: t('exploration.nextSteps.cmd_k'),
    [EXPLORATION_STEPS.THIS_PROJECT_KB]: t('exploration.nextSteps.this_project_kb'),
    [EXPLORATION_STEPS.TECH_RADAR_ADR]: t('exploration.nextSteps.tech_radar_adr', { count: TECH_RADAR_COUNT }),
    [EXPLORATION_STEPS.CV_VIEW]: t('exploration.nextSteps.cv_view'),
    [EXPLORATION_STEPS.SYSTEM_STATUS]: t('exploration.nextSteps.system_status'),
    [EXPLORATION_STEPS.INTERACTIVE_LAB]: t('exploration.nextSteps.interactive_lab'),
  }

  const explorationLabels: GuidedExplorationLabels = {
    heading: t('exploration.heading'),
    progressByCount: Array.from({ length: totalMilestones }, (_, done) =>
      t('exploration.progressLabel', { done, total: totalMilestones }),
    ),
    progressAllDone: t('exploration.progressAllDone'),
    nextPrefix: t('exploration.nextPrefix'),
    stepLabels,
    nextSteps,
  }

  return (
    <ScrollReveal>
      <section className="rounded-2xl border border-border/75 bg-surface-subtle/60 p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="min-w-0 max-w-2xl space-y-2">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-accent">
              {t('closing.eyebrow')}
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{t('closing.title')}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t('closing.description', { count: TECH_RADAR_COUNT })}
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-2.5 sm:w-fit">
            <WorkspaceUnlockButton unlockCta={t('closing.unlockCta')} openKbCta={t('closing.openKbCta')} />

            <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-2">
              <Button
                asChild
                variant="outline"
                size="lg"
                className="group w-full justify-center gap-2 whitespace-nowrap sm:w-auto sm:grow"
              >
                <Link href={APP_ROUTES.architecture}>
                  <span>{t('closing.architectureCta', { count: TECH_RADAR_COUNT })}</span>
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
                  <span>{t('closing.cvCta')}</span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
                </Link>
              </Button>
            </div>
          </div>
        </div>

        {/* Migrated Action-First Guided Exploration Tour (Option A: kept off above-the-fold Hero) */}
        <GuidedExplorationTour labels={explorationLabels} />
      </section>
    </ScrollReveal>
  )
}
