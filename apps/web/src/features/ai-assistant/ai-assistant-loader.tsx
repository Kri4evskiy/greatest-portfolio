'use client'

import { ROLES, type SupportedLocale, TECH_RADAR_COUNT } from '@repo/shared-schemas'
import { Button } from '@repo/ui'
import { Sparkles, X } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { usePathname } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { hasSeenAiIntroTooltip, markAiIntroTooltipSeen } from './lib/ai-chat-session-storage'

// Mount strictly on public routes: the read-only AI assistant has zero access to
// authenticated `/knowledge-base/**` MDX articles, avoiding misleading expectations inside Workspace.
const PUBLIC_AI_ASSISTANT_ROUTES = new Set<string>([
  APP_ROUTES.home,
  APP_ROUTES.architecture,
  APP_ROUTES.cv,
  APP_ROUTES.privacy,
])

const LazyAiAssistantSheet = dynamic(
  () => import('./ui/ai-assistant-sheet').then((module) => module.AiAssistantSheet),
  { ssr: false },
)

/**
 * Lightweight floating trigger mounted in the root locale layout.
 * Keeps `AiAssistantSheet` (`0 KB` initial bundle) unloaded until the first click.
 */
export function AiAssistantLoader({ locale }: { locale: SupportedLocale }) {
  const t = useTranslations('AiAssistant.fab')
  const pathname = usePathname()
  const { profile } = useCachedAuth()
  const [isOpen, setIsOpen] = useState(false)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [showTooltip, setShowTooltip] = useState(false)
  const fabButtonRef = useRef<HTMLButtonElement | null>(null)
  const normalizedPathname = pathname && pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  const isPublicRoute = Boolean(normalizedPathname && PUBLIC_AI_ASSISTANT_ROUTES.has(normalizedPathname))

  useEffect(() => {
    if (!hasSeenAiIntroTooltip()) {
      setShowTooltip(true)
    }
  }, [])

  useEffect(() => {
    if (!isPublicRoute && isOpen) {
      setIsOpen(false)
    }
  }, [isOpen, isPublicRoute])

  const handleCloseSheet = useCallback(() => {
    setIsOpen(false)
    window.requestAnimationFrame(() => {
      fabButtonRef.current?.focus()
    })
  }, [])

  const handleDismissTooltip = () => {
    setShowTooltip(false)
    markAiIntroTooltipSeen()
  }

  const handleToggle = () => {
    const nextOpen = !isOpen
    setIsOpen(nextOpen)
    if (nextOpen) {
      setHasLoaded(true)
      if (showTooltip) {
        handleDismissTooltip()
      }
      trackEvent(CLIENT_ANALYTICS_EVENTS.aiAssistantOpened, {
        locale,
        role: profile?.role ?? ROLES.GUEST,
      })
    }
  }

  if (!isPublicRoute) {
    return null
  }

  return (
    <>
      {hasLoaded ? <LazyAiAssistantSheet locale={locale} isOpen={isOpen} onClose={handleCloseSheet} /> : null}

      <div
        className={`fixed bottom-4 right-[calc(1rem_+_var(--removed-body-scroll-bar-size,0px))] z-40 items-center gap-2 print:hidden sm:bottom-6 sm:right-[calc(1.5rem_+_var(--removed-body-scroll-bar-size,0px))] ${isOpen ? 'hidden sm:flex' : 'flex'}`}
      >
        {showTooltip && !isOpen ? (
          <div
            data-testid="ai-fab-tooltip"
            className="hidden items-center gap-1.5 rounded-full border border-border bg-card py-1 pl-3 pr-1.5 text-[11px] font-medium text-foreground shadow-md md:flex"
          >
            <span>{t('tooltipText', { count: TECH_RADAR_COUNT })}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('dismissTooltipAria')}
              onClick={handleDismissTooltip}
              className="h-7 w-7 rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </Button>
          </div>
        ) : null}

        <Button
          ref={fabButtonRef}
          type="button"
          variant="accent"
          size="default"
          aria-expanded={isOpen}
          aria-label={isOpen ? t('closeAria') : t('openAria')}
          data-testid="ai-assistant-fab"
          onClick={handleToggle}
          className="relative h-11 rounded-full px-4 shadow-lg"
        >
          {!isOpen ? (
            <span className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-3 w-3" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full motion-safe:animate-ping rounded-full bg-success opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-success ring-2 ring-background" />
            </span>
          ) : null}
          {isOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
          <span className="text-xs font-semibold">{t('label')}</span>
        </Button>
      </div>
    </>
  )
}
