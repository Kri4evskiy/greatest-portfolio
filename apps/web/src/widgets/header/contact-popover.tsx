'use client'

import { Button, Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui'
import { ArrowUpRight, FileDown, Mail, Send } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { AUTHOR_CONTACTS } from '@/entities/workfolio-profile/author-contacts'
import { Link } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { GithubIcon, LinkedinIcon } from '@/shared/ui/brand-icons'
import { CopyEmailButton } from '@/shared/ui/copy-email-button'

export function ContactPopover() {
  const t = useTranslations('Header')
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [tooltipOpen, setTooltipOpen] = useState(false)

  const handlePopoverOpenChange = (open: boolean) => {
    setPopoverOpen(open)
    if (open) {
      setTooltipOpen(false)
    }
  }

  const handleTooltipOpenChange = (open: boolean) => {
    setTooltipOpen(popoverOpen ? false : open)
  }

  return (
    <Popover open={popoverOpen} onOpenChange={handlePopoverOpenChange}>
      <Tooltip open={tooltipOpen} onOpenChange={handleTooltipOpenChange}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={t('contact.aria')}
              className="h-8 w-8 gap-1.5 px-0 text-xs font-medium text-muted-foreground hover:text-foreground xl:w-auto xl:px-2.5"
            >
              <Mail className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline">{t('contact.trigger')}</span>
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{t('contact.aria')}</TooltipContent>
      </Tooltip>

      <PopoverContent align="end" sideOffset={8} className="w-72 p-3.5" aria-label={t('contact.aria')}>
        <div className="space-y-3">
          {/* Status header */}
          <div className="space-y-0.5 border-b border-border/60 pb-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-foreground">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
              </span>
              <span>{t('contact.status')}</span>
            </div>
            <p className="pl-4 font-mono text-[11px] text-muted-foreground">{t('contact.location')}</p>
          </div>

          {/* 1-click Copy Email + direct mailto */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-subtle/80 px-2.5 py-2">
            <CopyEmailButton
              email={AUTHOR_CONTACTS.email}
              copyLabel={t('contact.copyEmail')}
              copiedLabel={t('contact.emailCopied')}
              onCopied={() =>
                trackEvent(CLIENT_ANALYTICS_EVENTS.externalContactClicked, {
                  channel: 'copy_email',
                  source: 'header_contact_popover',
                })
              }
              className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left text-xs text-foreground transition-colors hover:text-brand-accent"
            />
            <a
              href={`mailto:${AUTHOR_CONTACTS.email}`}
              aria-label={`Email ${AUTHOR_CONTACTS.email}`}
              onClick={() =>
                trackEvent(CLIENT_ANALYTICS_EVENTS.externalContactClicked, {
                  channel: 'email',
                  source: 'header_contact_popover',
                })
              }
              className="shrink-0 rounded-sm p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <Mail className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Direct social links */}
          <div className="divide-y divide-border/50 text-xs">
            <a
              href={AUTHOR_CONTACTS.telegramUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                trackEvent(CLIENT_ANALYTICS_EVENTS.externalContactClicked, {
                  channel: 'telegram',
                  source: 'header_contact_popover',
                })
                setPopoverOpen(false)
              }}
              className="group flex items-center justify-between py-2 text-foreground transition-colors hover:text-brand-accent"
            >
              <span className="flex items-center gap-2">
                <Send className="h-3.5 w-3.5 text-muted-foreground group-hover:text-brand-accent" />
                <span>Telegram</span>
                <span className="font-mono text-[10px] text-muted-foreground">· {t('contact.fastReply')}</span>
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </a>

            <a
              href={AUTHOR_CONTACTS.linkedinUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                trackEvent(CLIENT_ANALYTICS_EVENTS.externalContactClicked, {
                  channel: 'linkedin',
                  source: 'header_contact_popover',
                })
                setPopoverOpen(false)
              }}
              className="group flex items-center justify-between py-2 text-foreground transition-colors hover:text-brand-accent"
            >
              <span className="flex items-center gap-2">
                <LinkedinIcon className="h-3.5 w-3.5 text-muted-foreground group-hover:text-brand-accent" />
                <span>LinkedIn</span>
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </a>

            <a
              href={AUTHOR_CONTACTS.githubUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => {
                trackEvent(CLIENT_ANALYTICS_EVENTS.externalContactClicked, {
                  channel: 'github',
                  source: 'header_contact_popover',
                })
                setPopoverOpen(false)
              }}
              className="group flex items-center justify-between py-2 text-foreground transition-colors hover:text-brand-accent"
            >
              <span className="flex items-center gap-2">
                <GithubIcon className="h-3.5 w-3.5 text-muted-foreground group-hover:text-brand-accent" />
                <span>GitHub</span>
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </a>
          </div>

          {/* CV shortcut */}
          <div className="border-t border-border/60 pt-2">
            <Link
              href={APP_ROUTES.cv}
              onClick={() => setPopoverOpen(false)}
              className="group flex items-center justify-between rounded-md px-2 py-1.5 font-mono text-xs font-medium text-foreground transition-colors hover:bg-surface-subtle"
            >
              <span className="flex items-center gap-2">
                <FileDown className="h-3.5 w-3.5 text-brand-accent" />
                <span>{t('contact.viewCv')}</span>
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
