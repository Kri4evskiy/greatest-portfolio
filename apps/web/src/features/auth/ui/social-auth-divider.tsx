'use client'

import { Button } from '@repo/ui'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { GithubIcon, GoogleIcon, TelegramIcon } from '@/shared/ui/brand-icons'

export interface SocialAuthDividerProps {
  /** Extension slot reserved for capability-gated Social OAuth buttons (Google / GitHub / Telegram). */
  readonly socialAuthSlot?: ReactNode
}

export function SocialAuthDivider({ socialAuthSlot }: SocialAuthDividerProps) {
  const t = useTranslations('AuthModal')

  return (
    <div data-testid="auth-social-section" className="space-y-2.5 pt-1">
      <div className="relative flex items-center justify-center">
        <span aria-hidden="true" className="w-full border-t border-border/70" />
        <span className="inline-flex shrink-0 items-center gap-1.5 bg-surface-elevated px-2.5 text-[11px] text-muted-foreground">
          <span>{t('orContinueWith')}</span>
          {!socialAuthSlot ? (
            <span className="rounded-xs border border-border/70 px-1 py-px font-mono text-[9px] uppercase tracking-wider text-muted-foreground/80">
              {t('socialSoon')}
            </span>
          ) : null}
        </span>
        <span aria-hidden="true" className="w-full border-t border-border/70" />
      </div>

      {socialAuthSlot ?? (
        <div className="grid grid-cols-3 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled
            aria-disabled="true"
            className="h-9 cursor-not-allowed gap-1.5 text-xs opacity-60"
          >
            <GoogleIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Google</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled
            aria-disabled="true"
            className="h-9 cursor-not-allowed gap-1.5 text-xs opacity-60"
          >
            <GithubIcon className="h-3.5 w-3.5 shrink-0" />
            <span>GitHub</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled
            aria-disabled="true"
            className="h-9 cursor-not-allowed gap-1.5 text-xs opacity-60"
          >
            <TelegramIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Telegram</span>
          </Button>
        </div>
      )}
    </div>
  )
}
