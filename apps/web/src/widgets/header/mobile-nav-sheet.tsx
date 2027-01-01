'use client'

import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@repo/ui'
import { ArrowUpRight, Lock, Menu, Send } from 'lucide-react'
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
    <div className="space-y-2.5 border-t border-border/60 pt-3">
      <div className="rounded-lg bg-surface-subtle/80 px-3 py-2">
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
          className="flex w-full items-center justify-between gap-2 text-xs text-foreground"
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
          className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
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
          className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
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
          className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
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

      <DialogContent className="max-h-[90dvh] max-w-sm overflow-y-auto scrollbar-gutter-stable p-5">
        <DialogHeader className="border-b border-border/60 pb-3 text-left">
          <DialogTitle className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('menu.title')}
          </DialogTitle>
          <DialogDescription className="sr-only">{t('menu.openAria')}</DialogDescription>
        </DialogHeader>

        {/* Main routes (shared config with desktop nav) */}
        <nav aria-label={t('menu.title')} className="divide-y divide-border/50">
          {MOBILE_NAV_ROUTES.map((item) => {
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
                className={`flex items-center justify-between py-3 text-sm transition-colors ${
                  active ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  {active ? <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand-accent" /> : null}
                  <span>{t(item.labelKey)}</span>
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
        </nav>

        {/* Session bar */}
        <div className="border-t border-border/60 pt-3">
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
