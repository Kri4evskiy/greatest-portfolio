'use client'

import { Button, HairlineRowButton } from '@repo/ui'
import { ArrowUpRight, Lock } from 'lucide-react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { isProtectedRoutePath } from '@/shared/i18n/app-routes'
import { useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useUIActions } from '@/shared/store/use-ui-store'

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
      className={`group gap-1.5 font-mono text-xs text-foreground hover:bg-transparent hover:text-brand-accent focus-visible:ring-brand-accent/40 ${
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
        <h3 className="text-base font-medium tracking-tight text-foreground transition-colors group-hover:text-brand-accent">
          {title}
        </h3>
        <p className="line-clamp-2 max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">{subtitle}</p>
        <p className="pt-0.5 font-mono text-[11px] text-muted-foreground/85">{tags.join(' · ')}</p>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 md:justify-end">
        <span className="font-mono text-[11px] text-muted-foreground">{metrics}</span>
        <span className="inline-flex shrink-0 items-center gap-1.5">
          {!isAccessible ? <Lock aria-hidden="true" className="h-3 w-3 text-muted-foreground/75" /> : null}
          <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
        </span>
      </div>
    </HairlineRowButton>
  )
}
