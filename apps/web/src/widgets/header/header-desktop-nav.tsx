'use client'

import { Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui'
import { ChevronDown, Lock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { MouseEvent } from 'react'
import { useState } from 'react'
import { APP_ROUTES, type AppStaticRoute, isRouteActive } from '@/shared/i18n/app-routes'
import { Link } from '@/shared/i18n/navigation'
import { HEADER_OVERVIEW_ROUTES, HEADER_PRIMARY_ROUTES } from './header-nav-config'

interface HeaderDesktopNavProps {
  readonly pathname: string
  readonly isUnlocked: boolean
  readonly isSessionChecking: boolean
  readonly onProtectedLinkClick: (event: MouseEvent<HTMLAnchorElement>, href: AppStaticRoute) => void
}

export function HeaderDesktopNav({
  pathname,
  isUnlocked,
  isSessionChecking,
  onProtectedLinkClick,
}: HeaderDesktopNavProps) {
  const t = useTranslations('Header')
  const [overviewOpen, setOverviewOpen] = useState(false)

  const isHomeActive = isRouteActive(pathname, APP_ROUTES.home)
  const isArchitectureActive = isRouteActive(pathname, APP_ROUTES.architecture)
  const isOverviewActive = isHomeActive || isArchitectureActive

  return (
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
              <span aria-hidden="true" className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-brand-accent" />
            ) : null}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" sideOffset={6} className="w-72 p-2">
          <p className="px-2 pb-1.5 pt-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('routes.overviewMenuTitle')}
          </p>
          <div className="space-y-1">
            {HEADER_OVERVIEW_ROUTES.map((route) => {
              const active = isRouteActive(pathname, route.href)
              return (
                <Link
                  key={route.href}
                  href={route.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setOverviewOpen(false)}
                  className={`group flex items-start gap-2.5 rounded-lg px-2.5 py-2 transition-colors ${
                    active
                      ? 'bg-surface-subtle text-foreground'
                      : 'text-foreground/90 hover:bg-surface-subtle/80 hover:text-foreground'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
                      active ? 'bg-brand-accent' : 'bg-border group-hover:bg-brand-accent/70'
                    }`}
                  />
                  <span className="min-w-0 space-y-0.5">
                    <span className="block text-xs font-medium leading-snug">{t(route.titleKey)}</span>
                    <span className="block text-[11px] leading-snug text-muted-foreground">{t(route.hintKey)}</span>
                  </span>
                </Link>
              )
            })}
          </div>
        </PopoverContent>
      </Popover>

      {/* Primary Route Links */}
      {HEADER_PRIMARY_ROUTES.map((item) => {
        const isActive = isRouteActive(pathname, item.href, item.matchPrefix)
        const showSubtleLock = Boolean(item.protectedRoute && !isUnlocked && !isSessionChecking)
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            onClick={item.protectedRoute ? (event) => onProtectedLinkClick(event, item.href) : undefined}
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
            {item.compactLabelKey ? (
              <>
                <span className="xl:hidden">{t(item.compactLabelKey)}</span>
                <span className="hidden xl:inline">{t(item.labelKey)}</span>
              </>
            ) : (
              <span>{t(item.labelKey)}</span>
            )}
            {showSubtleLock ? <Lock aria-hidden="true" className="h-2.5 w-2.5 shrink-0 opacity-55" /> : null}
            {isActive ? (
              <span aria-hidden="true" className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-brand-accent" />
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
  )
}
