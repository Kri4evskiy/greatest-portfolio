'use client'

import { DEFAULT_LOCALE, SupportedLocaleEnum } from '@repo/shared-schemas'
import { Button, Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui'
import { useIsRestoring } from '@tanstack/react-query'
import { Search, ShieldAlert } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import type { MouseEvent } from 'react'
import { useLogoutMutation, useVisitorProfile } from '@/features/auth/queries/use-visitor-profile'
import { prefetchKnowledgeSearchIndex } from '@/shared/api/search-index-client'
import { Link, usePathname } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { APP_ROUTES, type AppStaticRoute, buildLocalizedPath, isProtectedRoutePath } from '@/shared/routes/app-routes'
import { useUIActions } from '@/shared/store/use-ui-store'
import { ContactPopover } from './contact-popover'
import { HeaderDesktopNav } from './header-desktop-nav'
import { HeaderJoinButton, HeaderSessionPopover } from './header-session-menu'
import { LanguageSwitcher } from './language-switcher'
import { MobileNavSheet } from './mobile-nav-sheet'
import { ThemeToggle } from './theme-toggle'

const AUTHOR_INITIALS = 'SK'

export function WorkfolioHeader() {
  const t = useTranslations('Header')
  const rawLocale = useLocale()
  const parsedLocale = SupportedLocaleEnum.safeParse(rawLocale)
  const locale = parsedLocale.success ? parsedLocale.data : DEFAULT_LOCALE

  const pathname = usePathname()
  const { data: profile, isPending: isProfilePending } = useVisitorProfile()
  const isRestoring = useIsRestoring()
  const isSessionChecking = isRestoring || (isProfilePending && profile === undefined)
  const { mutateAsync: logoutSession, isPending: isLoggingOut } = useLogoutMutation()
  const { openCommandPalette, openAuthModal } = useUIActions()

  const currentRole = profile?.role ?? 'GUEST'
  const isUnlocked = currentRole === 'USER' || currentRole === 'ADMIN'
  const isInsideProtectedRoute = isProtectedRoutePath(pathname)
  const localizedHomePath = buildLocalizedPath(APP_ROUTES.home, locale)

  const handleLogout = () => {
    if (isInsideProtectedRoute) {
      // Atomic zero-flicker logout from protected routes: revoke cookies on the server
      // without flipping the departing protected page to GUEST, then perform a clean
      // full-page transition to the localized home page (OWASP in-memory cache reset).
      void logoutSession({ skipCacheUpdate: true }).finally(() => {
        window.location.replace(localizedHomePath)
      })
      return
    }
    void logoutSession()
  }

  const handleProtectedLinkClick = (event: MouseEvent<HTMLAnchorElement>, href: AppStaticRoute) => {
    if (isUnlocked || isSessionChecking) {
      return
    }
    event.preventDefault()
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: `header_${href.slice(1)}` })
    openAuthModal(href)
  }

  const handleJoinClick = () => {
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: 'header_join' })
    openAuthModal(null)
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/85 backdrop-blur-md print:hidden">
      <div className="mx-auto flex h-14 max-w-[84rem] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        {/* Left Zone: Monogram + Identity */}
        <div className="flex min-w-0 items-center">
          <Link
            href={APP_ROUTES.home}
            onClick={(e) => {
              if (pathname === APP_ROUTES.home) {
                e.preventDefault()
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }
            }}
            className="group flex min-w-0 items-center gap-1.5 text-foreground transition-opacity hover:opacity-85 sm:gap-2"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border border-border/80 bg-surface-subtle font-mono text-[11px] font-semibold tracking-tight transition-colors group-hover:border-brand-accent/60 group-hover:text-brand-accent">
              {AUTHOR_INITIALS}
            </span>
            <span className="truncate text-xs font-semibold tracking-tight sm:hidden">Stanislav K.</span>
            <span className="hidden truncate text-sm font-semibold tracking-tight sm:inline lg:max-w-[9.5rem] xl:max-w-none">
              Stanislav Krychevskyi
            </span>
          </Link>
        </div>

        {/* Center Zone: Clean Borderless Editorial Navigation (lg+) */}
        <HeaderDesktopNav
          pathname={pathname}
          isUnlocked={isUnlocked}
          isSessionChecking={isSessionChecking}
          onProtectedLinkClick={handleProtectedLinkClick}
        />

        {/* Right Zone: Compact Utility Cluster */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t('searchAria')}
                onMouseEnter={() => prefetchKnowledgeSearchIndex(locale, isUnlocked)}
                onFocus={() => prefetchKnowledgeSearchIndex(locale, isUnlocked)}
                onClick={() => openCommandPalette('')}
                className="group h-8 w-8 px-0 font-normal text-muted-foreground hover:text-foreground xl:w-auto xl:gap-1.5 xl:border xl:border-border/70 xl:bg-surface-subtle/60 xl:px-2.5 xl:hover:border-brand-accent/50"
              >
                <Search className="h-3.5 w-3.5 shrink-0 transition-colors group-hover:text-brand-accent" />
                <kbd className="hidden font-mono text-[10px] text-muted-foreground xl:inline">⌘K</kbd>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t('searchAria')}</TooltipContent>
          </Tooltip>

          <ContactPopover />
          <ThemeToggle />
          <LanguageSwitcher />

          {isUnlocked ? (
            <HeaderSessionPopover
              currentRole={currentRole}
              displayName={profile?.displayName ?? undefined}
              isLoggingOut={isLoggingOut}
              onLogout={handleLogout}
            />
          ) : isSessionChecking ? (
            <span aria-hidden="true" className="hidden h-8 w-16 shrink-0 lg:inline-block" />
          ) : (
            <HeaderJoinButton onOpenAuthModal={handleJoinClick} />
          )}

          <MobileNavSheet
            isUnlocked={isUnlocked}
            currentRole={currentRole}
            displayName={profile?.displayName ?? undefined}
            isLoggingOut={isLoggingOut}
            onOpenAuthModal={(targetPath) => openAuthModal(targetPath ?? APP_ROUTES.knowledgeBase)}
            onLogout={handleLogout}
          />
        </div>
      </div>

      {!isSessionChecking && !isUnlocked && isInsideProtectedRoute ? (
        <div className="border-t border-warning/30 bg-warning/10 px-4 py-1 text-center text-xs text-warning">
          <ShieldAlert className="mr-1 inline h-3.5 w-3.5" />
          {t('guestBanner')}
        </div>
      ) : null}
    </header>
  )
}
