'use client'

import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@repo/ui'
import { ArrowUpRight, KeyRound, Lock, LogOut, Menu, Send } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { AUTHOR_CONTACTS } from '@/entities/workfolio-profile/author-contacts'
import { useSectionNavigation, type WorkfolioSectionId } from '@/shared/hooks/use-section-navigation'
import { APP_ROUTES, isRouteActive } from '@/shared/i18n/app-routes'
import { Link, usePathname } from '@/shared/i18n/navigation'
import { GithubIcon, LinkedinIcon } from '@/shared/ui/brand-icons'
import { CopyEmailButton } from '@/shared/ui/copy-email-button'

interface MobileNavSheetProps {
  isUnlocked: boolean
  currentRole: string
  displayName?: string | undefined
  isLoggingOut: boolean
  onOpenGuestPass: (targetPath?: string) => void
  onLogout: () => void
}

const OVERVIEW_SECTIONS: ReadonlyArray<{
  id: WorkfolioSectionId
  labelKey: 'about' | 'projects' | 'experience' | 'techRadar' | 'roadmap'
}> = [
  { id: 'about', labelKey: 'about' },
  { id: 'projects', labelKey: 'projects' },
  { id: 'experience', labelKey: 'experience' },
  { id: 'tech-radar', labelKey: 'techRadar' },
  { id: 'roadmap', labelKey: 'roadmap' },
]

export function MobileNavSheet({
  isUnlocked,
  currentRole,
  displayName,
  isLoggingOut,
  onOpenGuestPass,
  onLogout,
}: MobileNavSheetProps) {
  const t = useTranslations('Header')
  const pathname = usePathname()
  const { scrollToSection } = useSectionNavigation()
  const [open, setOpen] = useState(false)

  const navItems = [
    {
      href: APP_ROUTES.home,
      label: t('routes.overview'),
      active: isRouteActive(pathname, APP_ROUTES.home),
      protectedRoute: false,
    },
    {
      href: APP_ROUTES.knowledgeBase,
      label: t('routes.knowledgeBase'),
      active: isRouteActive(pathname, APP_ROUTES.knowledgeBase, true),
      protectedRoute: true,
    },
    {
      href: APP_ROUTES.cv,
      label: t('routes.cv'),
      active: isRouteActive(pathname, APP_ROUTES.cv),
      protectedRoute: false,
    },
    {
      href: APP_ROUTES.systemStatus,
      label: t('routes.liveStatus'),
      active: isRouteActive(pathname, APP_ROUTES.systemStatus, true),
      liveDot: true,
      protectedRoute: true,
    },
  ]

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t('menu.openAria')}
          className="text-muted-foreground hover:text-foreground lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] max-w-sm overflow-y-auto p-5">
        <DialogHeader className="border-b border-border/60 pb-3 text-left">
          <DialogTitle className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('menu.title')}
          </DialogTitle>
          <DialogDescription className="sr-only">{t('menu.openAria')}</DialogDescription>
        </DialogHeader>

        {/* Main routes */}
        <nav aria-label={t('menu.title')} className="divide-y divide-border/50">
          {navItems.map((item) => {
            const isLocked = item.protectedRoute && !isUnlocked
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={(event) => {
                  setOpen(false)
                  if (isLocked) {
                    event.preventDefault()
                    onOpenGuestPass(item.href)
                  }
                }}
                aria-current={item.active ? 'page' : undefined}
                className={`flex items-center justify-between py-3 text-sm transition-colors ${
                  item.active ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {item.active ? (
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand-accent" />
                  ) : null}
                  <span>{item.label}</span>
                  {item.liveDot ? (
                    <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-70" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
                    </span>
                  ) : null}
                  {isLocked ? <Lock aria-hidden="true" className="h-3 w-3 opacity-60" /> : null}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-50" />
              </Link>
            )
          })}

          {/* Disabled Lab preview row for consistent navigation structure */}
          <div
            aria-disabled="true"
            className="flex cursor-not-allowed items-center justify-between py-3 text-sm text-muted-foreground/55"
          >
            <span className="inline-flex items-center gap-2">
              <span>{t('routes.lab')}</span>
              <span className="rounded-xs border border-border/70 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                {t('routes.labSoonBadge')}
              </span>
            </span>
          </div>
        </nav>

        {/* Overview quick section jumps */}
        <div className="space-y-2 border-t border-border/60 pt-3">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('routes.overviewMenuTitle')}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {OVERVIEW_SECTIONS.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => {
                  setOpen(false)
                  scrollToSection(section.id)
                }}
                className="rounded-md border border-border/70 bg-surface-subtle/70 px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-brand-accent/50 hover:text-foreground"
              >
                {t(`nav.${section.labelKey}`)}
              </button>
            ))}
          </div>
        </div>

        {/* Session bar */}
        <div className="border-t border-border/60 pt-3">
          {isUnlocked ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle px-3 py-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {t('menu.sessionLabel')}
                </p>
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-medium text-foreground">{displayName ?? 'Guest'}</span>
                  <Badge
                    variant={currentRole === 'ADMIN' ? 'warning' : 'success'}
                    className="px-1.5 py-0 font-mono text-[10px]"
                  >
                    {currentRole}
                  </Badge>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isLoggingOut}
                onClick={() => {
                  setOpen(false)
                  onLogout()
                }}
                className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{t('menu.signOut')}</span>
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="accent"
              size="sm"
              onClick={() => {
                setOpen(false)
                onOpenGuestPass(APP_ROUTES.knowledgeBase)
              }}
              className="w-full justify-center gap-2 font-mono text-xs"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{t('menu.unlockAccess')}</span>
            </Button>
          )}
        </div>

        {/* Direct contacts block */}
        <div className="space-y-2.5 border-t border-border/60 pt-3">
          <div className="rounded-lg bg-surface-subtle/80 px-3 py-2">
            <CopyEmailButton
              email={AUTHOR_CONTACTS.email}
              copyLabel={t('contact.copyEmail')}
              copiedLabel={t('contact.emailCopied')}
              className="flex w-full items-center justify-between gap-2 text-xs text-foreground"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <a
              href={AUTHOR_CONTACTS.telegramUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            >
              <Send className="h-3 w-3" />
              <span>Telegram</span>
            </a>
            <a
              href={AUTHOR_CONTACTS.linkedinUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            >
              <LinkedinIcon className="h-3 w-3" />
              <span>LinkedIn</span>
            </a>
            <a
              href={AUTHOR_CONTACTS.githubUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
            >
              <GithubIcon className="h-3 w-3" />
              <span>GitHub</span>
            </a>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
