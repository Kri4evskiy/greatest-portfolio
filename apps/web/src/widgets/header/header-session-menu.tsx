'use client'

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
import { KeyRound, LogOut, Settings } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { APP_ROUTES } from '@/shared/routes/app-routes'

interface SessionIdentityProps {
  readonly currentRole: string
  readonly displayName?: string | undefined
}

function SessionRoleBadge({ currentRole }: { readonly currentRole: string }) {
  return (
    <Badge variant={currentRole === 'ADMIN' ? 'warning' : 'success'} className="px-1.5 py-0 font-mono text-[10px]">
      {currentRole}
    </Badge>
  )
}

function SettingsSoonRow({ className }: { readonly className: string }) {
  const t = useTranslations('Header')
  return (
    <Button
      type="button"
      variant="ghost"
      size="inline"
      disabled
      aria-disabled="true"
      className={`font-normal hover:bg-transparent disabled:opacity-100 ${className}`}
    >
      <span className="inline-flex items-center gap-2">
        <Settings className="h-3.5 w-3.5" />
        <span>{t('menu.settings')}</span>
      </span>
      <Badge
        variant="outline"
        size="sm"
        className="rounded-xs px-1 py-px font-mono text-[9px] font-normal uppercase tracking-wider text-muted-foreground/75"
      >
        {t('menu.settingsSoon')}
      </Badge>
    </Button>
  )
}

interface HeaderJoinButtonProps {
  readonly onOpenAuthModal: () => void
}

export function HeaderJoinButton({ onOpenAuthModal }: HeaderJoinButtonProps) {
  const t = useTranslations('Header')

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('menu.joinAria')}
          onClick={onOpenAuthModal}
          className="hidden h-8 items-center gap-1.5 border border-brand-accent/45 bg-brand-accent/10 px-2.5 font-mono text-[11px] font-medium text-foreground transition-colors hover:border-brand-accent hover:bg-brand-accent/18 hover:text-foreground lg:inline-flex"
        >
          <KeyRound aria-hidden="true" className="h-3 w-3 shrink-0 text-brand-accent" />
          <span>{t('menu.join')}</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{t('menu.joinAria')}</TooltipContent>
    </Tooltip>
  )
}

interface HeaderSessionPopoverProps extends SessionIdentityProps {
  readonly isLoggingOut: boolean
  readonly onLogout: () => void
}

export function HeaderSessionPopover({ currentRole, displayName, isLoggingOut, onLogout }: HeaderSessionPopoverProps) {
  const t = useTranslations('Header')

  return (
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
              <span className="truncate text-xs font-semibold text-foreground">{displayName ?? 'Guest'}</span>
              <SessionRoleBadge currentRole={currentRole} />
            </div>
          </div>
          <div className="space-y-1">
            <SettingsSoonRow className="flex h-8 w-full cursor-not-allowed items-center justify-between gap-2 rounded-md px-2 text-xs text-muted-foreground/60" />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isLoggingOut}
              onClick={onLogout}
              className="h-8 w-full justify-start gap-2 px-2 text-xs font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>{t('menu.signOut')}</span>
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

interface MobileSessionSectionProps extends SessionIdentityProps {
  readonly isUnlocked: boolean
  readonly isLoggingOut: boolean
  readonly onOpenAuthModal: (targetPath?: string) => void
  readonly onLogout: () => void
  readonly onDismissSheet: () => void
}

export function MobileSessionSection({
  isUnlocked,
  currentRole,
  displayName,
  isLoggingOut,
  onOpenAuthModal,
  onLogout,
  onDismissSheet,
}: MobileSessionSectionProps) {
  const t = useTranslations('Header')

  if (!isUnlocked) {
    return (
      <Button
        type="button"
        variant="accent"
        size="sm"
        onClick={() => {
          onDismissSheet()
          onOpenAuthModal(APP_ROUTES.knowledgeBase)
        }}
        className="w-full justify-center gap-2 font-mono text-xs"
      >
        <KeyRound className="h-3.5 w-3.5" />
        <span>{t('menu.unlockAccess')}</span>
      </Button>
    )
  }

  return (
    <div className="space-y-2 rounded-lg bg-surface-subtle px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {t('menu.sessionLabel')}
          </p>
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-medium text-foreground">{displayName ?? 'Guest'}</span>
            <SessionRoleBadge currentRole={currentRole} />
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isLoggingOut}
          onClick={() => {
            onDismissSheet()
            onLogout()
          }}
          className="h-7 gap-1 px-2 text-xs font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{t('menu.signOut')}</span>
        </Button>
      </div>
      <SettingsSoonRow className="flex w-full cursor-not-allowed items-center justify-between rounded-none border-t border-border/50 pt-2 text-xs text-muted-foreground/60" />
    </div>
  )
}
