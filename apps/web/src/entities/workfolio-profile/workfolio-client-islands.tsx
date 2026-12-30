'use client'

import {
  type AuthModalOpenSource,
  EXPLORATION_MILESTONES,
  EXPLORATION_STEPS,
  type ExplorationMilestone,
  TECH_RADAR_COUNT,
} from '@repo/shared-schemas'
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  HairlineRowButton,
} from '@repo/ui'
import { ArrowRight, ArrowUpRight, Check, ChevronDown, Eye, KeyRound, Lock } from 'lucide-react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { type ReactNode, useEffect, useState } from 'react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { APP_ROUTES, isProtectedRoutePath } from '@/shared/i18n/app-routes'
import { Link, useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import {
  useExplorationActions,
  useExploredMilestones,
  useHasHydratedExploration,
} from '@/shared/store/use-exploration-store'
import { useUIActions } from '@/shared/store/use-ui-store'

interface HeroActionRowProps {
  ctaPrimary: string
  ctaSecondary: string
}

export function HeroActionRow({ ctaPrimary, ctaSecondary }: HeroActionRowProps) {
  const router = useRouter()
  const { isUnlocked } = useCachedAuth()
  const { openAuthModal } = useUIActions()

  const handlePrimaryClick = () => {
    if (isUnlocked) {
      router.push(APP_ROUTES.knowledgeBase)
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: 'hero_primary_cta' })
    openAuthModal(APP_ROUTES.knowledgeBase)
  }

  return (
    <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
      <Button
        type="button"
        variant="accent"
        size="lg"
        onClick={handlePrimaryClick}
        className="group w-full justify-center gap-2 sm:w-auto"
      >
        {!isUnlocked ? <Lock className="h-3.5 w-3.5 shrink-0 opacity-90" /> : null}
        <span>{ctaPrimary}</span>
        <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </Button>

      <Button asChild variant="outline" size="lg" className="group w-full justify-center gap-2 sm:w-auto">
        <Link href={APP_ROUTES.cv}>
          <span>{ctaSecondary}</span>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
        </Link>
      </Button>
    </div>
  )
}

interface CaseStudyReadButtonProps {
  category: string
  slug: string
  readUnlockedLabel: string
  readLockedLabel: string
  compact?: boolean | undefined
}

export function CaseStudyReadButton({
  category,
  slug,
  readUnlockedLabel,
  readLockedLabel,
  compact = false,
}: CaseStudyReadButtonProps) {
  const router = useRouter()
  const { isUnlocked } = useCachedAuth()
  const { openAuthModal } = useUIActions()

  const targetUrl = `/knowledge-base/${category}/${slug}`
  const isAccessible = isUnlocked || !isProtectedRoutePath(targetUrl)

  const handleReadCaseStudy = () => {
    if (isAccessible) {
      router.push(targetUrl)
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: `case_study_${slug}` })
    openAuthModal(targetUrl)
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="inline"
      onClick={handleReadCaseStudy}
      className={`group gap-1.5 font-mono text-foreground hover:bg-transparent hover:text-brand-accent focus-visible:ring-brand-accent/40 ${
        compact ? '' : 'pt-1'
      }`}
    >
      {!isAccessible ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground" /> : null}
      <span>{isAccessible ? readUnlockedLabel : readLockedLabel}</span>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
    </Button>
  )
}

interface CaseStudyArchiveRowProps {
  category: string
  slug: string
  title: string
  subtitle: string
  metrics: string
  tags: readonly string[]
}

export function CaseStudyArchiveRow({ category, slug, title, subtitle, metrics, tags }: CaseStudyArchiveRowProps) {
  const router = useRouter()
  const { isUnlocked } = useCachedAuth()
  const { openAuthModal } = useUIActions()

  const targetUrl = `/knowledge-base/${category}/${slug}`
  const isAccessible = isUnlocked || !isProtectedRoutePath(targetUrl)

  const handleClick = () => {
    if (isAccessible) {
      router.push(targetUrl)
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: `case_study_${slug}` })
    openAuthModal(targetUrl)
  }

  return (
    <HairlineRowButton
      inset
      onClick={handleClick}
      className="group flex flex-col gap-2 py-4 md:flex-row md:items-baseline md:justify-between md:gap-8"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-medium tracking-tight text-foreground transition-colors group-hover:text-brand-accent">
            {title}
          </h3>
          {!isAccessible ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground/75" /> : null}
        </div>
        <p className="line-clamp-2 max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">{subtitle}</p>
        <p className="pt-0.5 font-mono text-[11px] text-muted-foreground/85">{tags.slice(0, 4).join(' · ')}</p>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 md:justify-end">
        <span className="font-mono text-[11px] text-muted-foreground">{metrics}</span>
        <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </div>
    </HairlineRowButton>
  )
}

interface EarlierRolesDisclosureProps {
  showLabel: string
  hideLabel: string
  children: ReactNode
}

export function EarlierRolesDisclosure({ showLabel, hideLabel, children }: EarlierRolesDisclosureProps) {
  const [open, setOpen] = useState(false)

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <HairlineRowButton className="group flex items-center justify-between gap-3 border-b border-border/60 font-mono text-xs text-muted-foreground hover:text-foreground">
          <span>{open ? hideLabel : showLabel}</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${open ? 'rotate-180 text-brand-accent' : ''}`}
          />
        </HairlineRowButton>
      </CollapsibleTrigger>

      <CollapsibleContent className="divide-y divide-border/60 border-b border-border/60">
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}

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
      case EXPLORATION_STEPS.ACCOUNT_AUTH:
        openProtectedTarget(APP_ROUTES.knowledgeBase, 'bento_step_account_auth')
        break
    }
  }

  return (
    <section className="rounded-2xl border border-border/75 bg-surface-subtle/60 p-6 sm:p-8">
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
        <div className="max-w-2xl space-y-2">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-accent">{eyebrow}</p>
          <h2 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">{title}</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <Button
            type="button"
            variant="accent"
            size="lg"
            onClick={handleWorkspaceClick}
            className="group w-full justify-center gap-2 sm:w-auto"
          >
            {!isUnlocked ? <KeyRound className="h-4 w-4 shrink-0" /> : null}
            <span>{isUnlocked ? openKbCta : unlockCta}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Button>

          <Button asChild variant="outline" size="lg" className="group w-full justify-center gap-2 sm:w-auto">
            <Link href={APP_ROUTES.architecture}>
              <span>{architectureCta}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>
          </Button>

          <Button asChild variant="ghost" size="lg" className="group w-full justify-center gap-1.5 sm:w-auto">
            <Link href={APP_ROUTES.cv}>
              <span>{cvCta}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
            </Link>
          </Button>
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
                <span>{tExplore(`nextSteps.${nextMilestone}`)}</span>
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

interface RecommendationQuoteBodyProps {
  quote: string
  readMoreLabel: string
  readLessLabel: string
}

const LONG_RECOMMENDATION_THRESHOLD = 360

/**
 * Renders full verbatim quote text in SSR HTML for Googlebot and `Ctrl+F` while
 * clamping long quotes visually on the client until expanded.
 */
export function RecommendationQuoteBody({ quote, readMoreLabel, readLessLabel }: RecommendationQuoteBodyProps) {
  const [expanded, setExpanded] = useState(false)
  const paragraphs = quote.split('\n\n')
  const isLong = quote.length > LONG_RECOMMENDATION_THRESHOLD

  return (
    <div className="space-y-2.5">
      <blockquote
        className={`space-y-2.5 text-xs leading-relaxed text-foreground/85 sm:text-[13px] ${
          isLong && !expanded ? 'line-clamp-4' : ''
        }`}
      >
        {paragraphs.map((paragraph) => (
          <p key={paragraph} className="whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </blockquote>

      {isLong ? (
        <Button
          type="button"
          variant="ghost"
          size="inline"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="font-mono text-[11px] font-normal text-muted-foreground hover:bg-transparent hover:text-brand-accent"
        >
          <span>{expanded ? readLessLabel : readMoreLabel}</span>
        </Button>
      ) : null}
    </div>
  )
}

interface MoreRecommendationsDisclosureProps {
  showLabel: string
  hideLabel: string
  children: ReactNode
}

export function MoreRecommendationsDisclosure({ showLabel, hideLabel, children }: MoreRecommendationsDisclosureProps) {
  const [open, setOpen] = useState(false)

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <HairlineRowButton className="group flex items-center justify-between gap-3 border-y border-border/60 font-mono text-xs text-muted-foreground hover:text-foreground">
          <span>{open ? hideLabel : showLabel}</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${open ? 'rotate-180 text-brand-accent' : ''}`}
          />
        </HairlineRowButton>
      </CollapsibleTrigger>

      <CollapsibleContent className="divide-y divide-border/60 border-b border-border/60">
        {children}
      </CollapsibleContent>
    </Collapsible>
  )
}

interface TrackedRecommendationLinkProps {
  href: string
  label: string
  source: 'home_endorsements' | 'cv_endorsements'
  className?: string | undefined
}

export function TrackedRecommendationLink({ href, label, source, className }: TrackedRecommendationLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() =>
        trackEvent(CLIENT_ANALYTICS_EVENTS.recommendationLinkClicked, {
          source,
          target: 'linkedin_recommendations',
        })
      }
      className={
        className ??
        'group inline-flex shrink-0 items-center gap-1 font-mono text-xs text-muted-foreground transition-colors hover:text-brand-accent'
      }
    >
      <span>{label}</span>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
    </a>
  )
}

interface TrackedCertificationsAllLinkProps {
  href: string
  label: string
  source: 'home_credentials' | 'cv_certifications'
  className?: string | undefined
}

export function TrackedCertificationsAllLink({ href, label, source, className }: TrackedCertificationsAllLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() =>
        trackEvent(CLIENT_ANALYTICS_EVENTS.certificationLinkClicked, {
          certificationId: 'all',
          issuer: 'LinkedIn',
          action: 'linkedin_all',
          source,
        })
      }
      className={
        className ??
        'group inline-flex shrink-0 items-center gap-1 font-mono text-xs text-muted-foreground transition-colors hover:text-brand-accent'
      }
    >
      <span>{label}</span>
      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
    </a>
  )
}

interface CertificationActionControlProps {
  certificationId: string
  issuer: string
  title: string
  credentialId: string
  dateLabel: string
  source: 'home_credentials' | 'cv_certifications'
  verifyUrl?: string | undefined
  previewImagePath?: string | undefined
  verifyLabel: string
  previewLabel: string
  linkedinAllUrl: string
  linkedinAllLabel: string
  credentialIdLabel: string
}

export function CertificationActionControl({
  certificationId,
  issuer,
  title,
  credentialId,
  dateLabel,
  source,
  verifyUrl,
  previewImagePath,
  verifyLabel,
  previewLabel,
  linkedinAllUrl,
  linkedinAllLabel,
  credentialIdLabel,
}: CertificationActionControlProps) {
  if (!verifyUrl && !previewImagePath) {
    return null
  }

  return (
    <div className="flex shrink-0 items-center justify-end gap-4">
      {verifyUrl ? (
        <a
          href={verifyUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackEvent(CLIENT_ANALYTICS_EVENTS.certificationLinkClicked, {
              certificationId,
              issuer,
              action: 'verify',
              source,
            })
          }
          className="group inline-flex shrink-0 items-center gap-1 font-mono text-xs text-foreground transition-colors hover:text-brand-accent"
        >
          <span>{verifyLabel}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
        </a>
      ) : null}

      {previewImagePath ? (
        <Dialog
          onOpenChange={(open) => {
            if (open) {
              trackEvent(CLIENT_ANALYTICS_EVENTS.certificationLinkClicked, {
                certificationId,
                issuer,
                action: 'preview',
                source,
              })
            }
          }}
        >
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="inline"
              className="group shrink-0 gap-1.5 font-mono text-xs font-normal text-foreground hover:bg-transparent hover:text-brand-accent"
            >
              <Eye className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-brand-accent" />
              <span>{previewLabel}</span>
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-3xl">
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                {issuer} · {dateLabel} · {credentialIdLabel}: {credentialId}
              </DialogDescription>
            </DialogHeader>
            <Image
              src={previewImagePath}
              alt={`${title} — ${issuer}`}
              width={1400}
              height={1000}
              unoptimized
              className="h-auto max-h-[70vh] w-full rounded-lg border border-border/60 bg-background object-contain"
            />
            <div className="flex flex-wrap items-center justify-end gap-4">
              {verifyUrl ? (
                <a
                  href={verifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent(CLIENT_ANALYTICS_EVENTS.certificationLinkClicked, {
                      certificationId,
                      issuer,
                      action: 'verify',
                      source,
                    })
                  }
                  className="group inline-flex shrink-0 items-center gap-1 font-mono text-xs text-foreground transition-colors hover:text-brand-accent"
                >
                  <span>{verifyLabel}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
                </a>
              ) : null}
              <TrackedCertificationsAllLink href={linkedinAllUrl} label={linkedinAllLabel} source={source} />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  )
}
