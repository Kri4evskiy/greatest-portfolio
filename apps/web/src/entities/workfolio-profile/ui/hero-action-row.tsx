'use client'

import { Button } from '@repo/ui'
import { ArrowUpRight, Lock } from 'lucide-react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { Link, useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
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
