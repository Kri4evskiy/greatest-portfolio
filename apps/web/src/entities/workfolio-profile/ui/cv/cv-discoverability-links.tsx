'use client'

import type { AuthModalOpenSource } from '@repo/shared-schemas'
import { Button } from '@repo/ui'
import { ArrowUpRight, Lock } from 'lucide-react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { Link, useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { useUIActions } from '@/shared/store/use-ui-store'

interface CvDiscoverabilityLinksProps {
  notesLabel: string
  statusLabel: string
  labLabel: string
  radarLabel: string
}

const DISCOVERABILITY_LINK_CLASS =
  'group h-9 justify-between gap-3 bg-background/60 px-3 text-xs font-medium text-foreground hover:border-brand-accent/45 hover:bg-background/90 hover:text-brand-accent'

export function CvDiscoverabilityLinks({ notesLabel, statusLabel, labLabel, radarLabel }: CvDiscoverabilityLinksProps) {
  const router = useRouter()
  const { isUnlocked } = useCachedAuth()
  const { openAuthModal } = useUIActions()

  const handleProtectedNavigate = (targetHref: string, source: AuthModalOpenSource) => {
    if (isUnlocked) {
      router.push(targetHref)
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source })
    openAuthModal(targetHref)
  }

  return (
    <div className="grid w-full shrink-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:w-auto">
      <Button asChild variant="outline" size="sm" className={DISCOVERABILITY_LINK_CLASS}>
        <Link href={`${APP_ROUTES.architecture}#tech-radar`}>
          <span>{radarLabel}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
        </Link>
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => handleProtectedNavigate(`${APP_ROUTES.knowledgeBase}/this-project`, 'cv_discoverability_notes')}
        className={DISCOVERABILITY_LINK_CLASS}
      >
        <span className="inline-flex items-center gap-1.5">
          {!isUnlocked ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground" /> : null}
          <span>{notesLabel}</span>
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => handleProtectedNavigate(APP_ROUTES.lab, 'cv_discoverability_lab')}
        className={DISCOVERABILITY_LINK_CLASS}
      >
        <span className="inline-flex items-center gap-1.5">
          {!isUnlocked ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground" /> : null}
          <span>{labLabel}</span>
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => handleProtectedNavigate(APP_ROUTES.systemStatus, 'cv_discoverability_status')}
        className={DISCOVERABILITY_LINK_CLASS}
      >
        <span className="inline-flex items-center gap-1.5">
          {isUnlocked ? (
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
          ) : (
            <Lock className="h-3 w-3 shrink-0 text-muted-foreground" />
          )}
          <span>{statusLabel}</span>
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </Button>
    </div>
  )
}
