'use client'

import { DEFAULT_LOCALE, SupportedLocaleEnum } from '@repo/shared-schemas'
import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@repo/ui'
import { useIsRestoring } from '@tanstack/react-query'
import { ChevronDown, Lock, LogOut, Search, Settings, ShieldAlert } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { useLogoutMutation, useVisitorProfile } from '@/features/auth/queries/use-visitor-profile'
import { prefetchKnowledgeSearchIndex } from '@/features/search/search-index-client'
import { APP_ROUTES, type AppStaticRoute, isProtectedRoutePath, isRouteActive } from '@/shared/i18n/app-routes'
import { Link, usePathname } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useUIActions } from '@/shared/store/use-ui-store'
import { ContactPopover } from './contact-popover'
import { LanguageSwitcher } from './language-switcher'
import { MobileNavSheet } from './mobile-nav-sheet'
import { ThemeToggle } from './theme-toggle'

const AUTHOR_INITIALS = 'SK'

interface PrimaryNavItem {
  href: AppStaticRoute
  label: string
  compactLabel?: string
  matchPrefix?: boolean
  protectedRoute?: boolean
  liveDot?: boolean
}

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
  const [overviewOpen, setOverviewOpen] = useState(false)

  const currentRole = profile?.role ?? 'GUEST'
  const isUnlocked = currentRole === 'USER' || currentRole === 'ADMIN'
  const isHomeActive = isRouteActive(pathname, APP_ROUTES.home)
  const isArchitectureActive = isRouteActive(pathname, APP_ROUTES.architecture)
  const isOverviewActive = isHomeActive || isArchitectureActive
  const isInsideProtectedRoute = isProtectedRoutePath(pathname)

  const overviewRoutes: ReadonlyArray<{
    href: AppStaticRoute
    title: string
    hint: string
    active: boolean
  }> = [
    {
      href: APP_ROUTES.home,
      title: t('routes.overviewProfileTitle'),
      hint: t('routes.overviewProfileHint'),
      active: isHomeActive,
    },
    {
      href: APP_ROUTES.architecture,
      title: t('routes.overviewArchitectureTitle'),
      hint: t('routes.overviewArchitectureHint'),
      active: isArchitectureActive,
    },
  ]

  const primaryNavItems: readonly PrimaryNavItem[] = [
    {
      href: APP_ROUTES.knowledgeBase,
      label: t('routes.knowledgeBase'),
      compactLabel: t('routes.knowledgeBaseCompact'),
      matchPrefix: true,
      protectedRoute: true,
    },
    {
      href: APP_ROUTES.cv,
      label: t('routes.cv'),
    },
    {
      href: APP_ROUTES.systemStatus,
      label: t('routes.liveStatus'),
      matchPrefix: true,
      protectedRoute: true,
      liveDot: true,
    },
  ]

  const localizedHomePath = locale === 'uk' ? '/ua' : locale === 'ru' ? '/ru' : APP_ROUTES.home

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

  const handleProtectedLinkClick = (event: React.MouseEvent<HTMLAnchorElement>, href: AppStaticRoute) => {
    if (isUnlocked || isSessionChecking) {
      return
    }
    event.preventDefault()
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: `header_${href.slice(1)}` })
    openAuthModal(href)
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/85 backdrop-blur-md">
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
        <nav aria-label="Primary" className="hidden h-full items-center gap-1 lg:flex xl:gap-2">
          {/* Overview Dropdown: Real Next.js Routes (Profile `/` + Architecture & ADRs `/architecture`) */}
          <Popover open={overviewOpen} onOpenChange={setOverviewOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-expanded={overviewOpen}
                className={`relative flex h-full items-center gap-1 px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-accent/40 xl:px-3 xl:text-[13px] ${
                  isOverviewActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <span>{t('routes.overview')}</span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-3 w-3 opacity-65 transition-transform duration-150 ${overviewOpen ? 'rotate-180' : ''}`}
                />
                {isOverviewActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-brand-accent"
                  />
                ) : null}
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={6} className="w-72 p-2">
              <p className="px-2 pb-1.5 pt-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {t('routes.overviewMenuTitle')}
              </p>
              <div className="space-y-1">
                {overviewRoutes.map((route) => (
                  <Link
                    key={route.href}
                    href={route.href}
                    aria-current={route.active ? 'page' : undefined}
                    onClick={() => setOverviewOpen(false)}
                    className={`group flex items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors ${
                      route.active
                        ? 'bg-surface-subtle text-foreground'
                        : 'text-foreground/90 hover:bg-surface-subtle/80 hover:text-foreground'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
                        route.active ? 'bg-brand-accent' : 'bg-border group-hover:bg-brand-accent/70'
                      }`}
                    />
                    <span className="min-w-0 space-y-0.5">
                      <span className="block text-xs font-medium leading-snug">{route.title}</span>
                      <span className="block text-[11px] leading-snug text-muted-foreground">{route.hint}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          {/* Primary Route Links */}
          {primaryNavItems.map((item) => {
            const isActive = isRouteActive(pathname, item.href, item.matchPrefix)
            const showSubtleLock = Boolean(item.protectedRoute && !isUnlocked && !isSessionChecking)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                onClick={item.protectedRoute ? (event) => handleProtectedLinkClick(event, item.href) : undefined}
                className={`relative flex h-full items-center gap-1.5 px-2.5 text-xs font-medium whitespace-nowrap transition-colors xl:px-3 xl:text-[13px] ${
                  isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {item.liveDot ? (
                  <span aria-hidden="true" className="relative flex h-1.5 w-1.5 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-70" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
                  </span>
                ) : null}
                {item.compactLabel ? (
                  <>
                    <span className="xl:hidden">{item.compactLabel}</span>
                    <span className="hidden xl:inline">{item.label}</span>
                  </>
                ) : (
                  <span>{item.label}</span>
                )}
                {showSubtleLock ? <Lock aria-hidden="true" className="h-2.5 w-2.5 shrink-0 opacity-55" /> : null}
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-brand-accent"
                  />
                ) : null}
              </Link>
            )
          })}

          {/* Disabled Lab slot to calibrate header proportions ahead of Priority #2 */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-disabled="true"
                onClick={(e) => e.preventDefault()}
                className="flex h-full cursor-not-allowed select-none items-center gap-1.5 px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground/55 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/40 xl:px-3 xl:text-[13px]"
              >
                <span>{t('routes.lab')}</span>
                <span className="rounded-xs border border-border/70 px-1 py-px font-mono text-[9px] uppercase tracking-wider text-muted-foreground/75">
                  {t('routes.labSoonBadge')}
                </span>
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t('routes.labSoonTooltip')}</TooltipContent>
          </Tooltip>
        </nav>

        {/* Right Zone: Compact Utility Cluster */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={t('searchAria')}
                onMouseEnter={() => prefetchKnowledgeSearchIndex(locale)}
                onFocus={() => prefetchKnowledgeSearchIndex(locale)}
                onClick={() => openCommandPalette('')}
                className="h-8 w-8 px-0 font-normal text-muted-foreground hover:text-foreground xl:w-auto xl:gap-1.5 xl:border xl:border-border/70 xl:bg-surface-subtle/60 xl:px-2.5"
              >
                <Search className="h-3.5 w-3.5 shrink-0" />
                <kbd className="hidden font-mono text-[10px] text-muted-foreground xl:inline">⌘K</kbd>
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t('searchAria')}</TooltipContent>
          </Tooltip>

          <ContactPopover />
          <ThemeToggle />
          <LanguageSwitcher />

          {/* Active Session Pill (USER / ADMIN) */}
          {isUnlocked ? (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={t('menu.sessionLabel')}
                  className="hidden h-8 items-center gap-1.5 border border-border/70 bg-surface-subtle/60 px-2 font-mono text-[11px] font-medium text-foreground hover:bg-accent lg:inline-flex"
                >
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 rounded-full ${currentRole === 'ADMIN' ? 'bg-warning' : 'bg-success'}`}
                  />
                  <span>{currentRole}</span>
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" sideOffset={8} className="w-56 p-3">
                <div className="space-y-2.5">
                  <div className="space-y-0.5 border-b border-border/60 pb-2">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      {t('menu.sessionLabel')}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-foreground">
                        {profile?.displayName ?? 'Guest'}
                      </span>
                      <Badge
                        variant={currentRole === 'ADMIN' ? 'warning' : 'success'}
                        className="px-1.5 py-0 font-mono text-[10px]"
                      >
                        {currentRole}
                      </Badge>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="flex h-8 w-full cursor-not-allowed items-center justify-between gap-2 rounded-md px-2 text-xs text-muted-foreground/60"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Settings className="h-3.5 w-3.5" />
                        <span>{t('menu.settings')}</span>
                      </span>
                      <span className="rounded-xs border border-border/70 px-1 py-px font-mono text-[9px] uppercase tracking-wider text-muted-foreground/75">
                        {t('menu.settingsSoon')}
                      </span>
                    </button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isLoggingOut}
                      onClick={handleLogout}
                      className="h-8 w-full justify-start gap-2 px-2 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>{t('menu.signOut')}</span>
                    </Button>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          ) : null}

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
