'use client'

import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@repo/ui'
import { ChevronRight, Lock, Menu, Send } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { AUTHOR_CONTACTS } from '@/entities/workfolio-profile/author-contacts'
import { Link, usePathname } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { isRouteActive } from '@/shared/routes/app-routes'
import { GithubIcon, LinkedinIcon } from '@/shared/ui/brand-icons'
import { CopyEmailButton } from '@/shared/ui/copy-email-button'
import { MOBILE_NAV_ROUTES } from './header-nav-config'
import { MobileSessionSection } from './header-session-menu'

interface MobileNavSheetProps {
  readonly isUnlocked: boolean
  readonly currentRole: string
  readonly displayName?: string | undefined
  readonly isLoggingOut: boolean
  readonly onOpenAuthModal: (targetPath?: string) => void
  readonly onLogout: () => void
}

function MobileDirectContacts() {
  const t = useTranslations('Header')

  return (
    <div className="space-y-2.5 border-t border-border/60 pt-3.5">
      <div className="rounded-lg border border-border/60 bg-surface-subtle/60 px-3 py-2">
        <CopyEmailButton
          email={AUTHOR_CONTACTS.email}
          copyLabel={t('contact.copyEmail')}
          copiedLabel={t('contact.emailCopied')}
          onCopied={() =>
            trackEvent(CLIENT_ANALYTICS_EVENTS.externalContactClicked, {
              channel: 'copy_email',
              source: 'mobile_nav_sheet',
            })
          }
          className="flex w-full items-center justify-between gap-2 text-xs text-foreground transition-colors hover:text-brand-accent"
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <a
          href={AUTHOR_CONTACTS.telegramUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() =>
            trackEvent(CLIENT_ANALYTICS_EVENTS.externalContactClicked, {
              channel: 'telegram',
              source: 'mobile_nav_sheet',
            })
          }
          className="inline-flex items-center gap-1 transition-colors hover:text-brand-accent"
        >
          <Send className="h-3 w-3" />
          <span>Telegram</span>
        </a>
        <a
          href={AUTHOR_CONTACTS.linkedinUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() =>
            trackEvent(CLIENT_ANALYTICS_EVENTS.externalContactClicked, {
              channel: 'linkedin',
              source: 'mobile_nav_sheet',
            })
          }
          className="inline-flex items-center gap-1 transition-colors hover:text-brand-accent"
        >
          <LinkedinIcon className="h-3 w-3" />
          <span>LinkedIn</span>
        </a>
        <a
          href={AUTHOR_CONTACTS.githubUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() =>
            trackEvent(CLIENT_ANALYTICS_EVENTS.externalContactClicked, {
              channel: 'github',
              source: 'mobile_nav_sheet',
            })
          }
          className="inline-flex items-center gap-1 transition-colors hover:text-brand-accent"
        >
          <GithubIcon className="h-3 w-3" />
          <span>GitHub</span>
        </a>
      </div>
    </div>
  )
}

export function MobileNavSheet({
  isUnlocked,
  currentRole,
  displayName,
  isLoggingOut,
  onOpenAuthModal,
  onLogout,
}: MobileNavSheetProps) {
  const t = useTranslations('Header')
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  const publicRoutes = MOBILE_NAV_ROUTES.filter((item) => !item.protectedRoute)
  const workspaceRoutes = MOBILE_NAV_ROUTES.filter((item) => item.protectedRoute)

  const renderRouteLink = (item: (typeof MOBILE_NAV_ROUTES)[number]) => {
    const active = isRouteActive(pathname, item.href, item.matchPrefix)
    const isLocked = Boolean(item.protectedRoute && !isUnlocked)

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={(event) => {
          setOpen(false)
          if (isLocked) {
            event.preventDefault()
            onOpenAuthModal(item.href)
          }
        }}
        aria-current={active ? 'page' : undefined}
        className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors ${
          active
            ? 'bg-brand-accent/10 font-semibold text-foreground'
            : 'text-muted-foreground hover:bg-surface-subtle/80 hover:text-foreground'
        }`}
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          {active ? <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-accent" /> : null}
          <span className="truncate">{t(item.labelKey)}</span>
          {item.liveDot ? (
            <span aria-hidden="true" className="relative flex h-1.5 w-1.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
            </span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {isLocked ? <Lock aria-hidden="true" className="h-3 w-3 text-muted-foreground/65" /> : null}
          <ChevronRight
            aria-hidden="true"
            className={`h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
              active ? 'text-brand-accent' : 'text-muted-foreground/55 group-hover:text-foreground'
            }`}
          />
        </span>
      </Link>
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t('menu.openAria')}
          className="border border-brand-accent/45 bg-brand-accent/10 text-brand-accent transition-colors hover:border-brand-accent hover:bg-brand-accent/18 hover:text-brand-accent lg:hidden"
        >
          <Menu className="h-5 w-5" strokeWidth={2} />
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[90dvh] max-w-sm overflow-y-auto scrollbar-gutter-stable p-5">
        <DialogHeader className="border-b border-border/60 pb-2.5 text-left">
          <DialogTitle className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-accent">
            {t('menu.title')}
          </DialogTitle>
          <DialogDescription className="sr-only">{t('menu.openAria')}</DialogDescription>
        </DialogHeader>

        {/* Grouped routes: Public Portfolio first, Protected Workspace directly above auth CTA */}
        <nav aria-label={t('menu.title')} className="space-y-4">
          <div className="space-y-0.5">
            <p className="px-2.5 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {t('menu.publicSection')}
            </p>
            {publicRoutes.map(renderRouteLink)}
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center justify-between px-2.5 pb-1">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {t('menu.workspaceSection')}
              </p>
              {!isUnlocked ? <Lock aria-hidden="true" className="h-3 w-3 text-muted-foreground/60" /> : null}
            </div>
            {workspaceRoutes.map(renderRouteLink)}
          </div>
        </nav>

        {/* Session bar — directly paired with the Workspace group above */}
        <div className="pt-1">
          <MobileSessionSection
            isUnlocked={isUnlocked}
            currentRole={currentRole}
            displayName={displayName}
            isLoggingOut={isLoggingOut}
            onOpenAuthModal={onOpenAuthModal}
            onLogout={onLogout}
            onDismissSheet={() => setOpen(false)}
          />
        </div>

        {/* Direct contacts block */}
        <MobileDirectContacts />
      </DialogContent>
    </Dialog>
  )
}
