'use client'

import { Button } from '@repo/ui'
import { Terminal } from 'lucide-react'
import { useTranslations } from 'next-intl'

export interface LocalDevDemoBoxProps {
  readonly disabled: boolean
  readonly onFillCredentials: (email: string, password: string) => void
}

export function LocalDevDemoBox({ disabled, onFillCredentials }: LocalDevDemoBoxProps) {
  const t = useTranslations('AuthModal')

  return (
    <div
      data-testid="auth-local-demo-box"
      className="rounded-lg border border-dashed border-border/75 bg-surface-subtle/50 p-3 text-[11px] text-muted-foreground"
    >
      <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-foreground">
        <Terminal className="h-3 w-3 text-brand-accent" />
        <span>{t('localDev.title')}</span>
      </div>
      <p className="mb-2 leading-relaxed">{t('localDev.hint')}</p>
      <div className="flex flex-wrap gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onFillCredentials('demo@workfolio.dev', 'WorkfolioDemo2026!')}
          className="h-7 text-[11px]"
        >
          {t('localDev.fillUser')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => onFillCredentials('admin@workfolio.dev', 'WorkfolioAdmin2026!')}
          className="h-7 text-[11px]"
        >
          {t('localDev.fillAdmin')}
        </Button>
      </div>
      <p className="mt-2 font-mono text-[10px] leading-relaxed text-muted-foreground/90">{t('localDev.mailNote')}</p>
    </div>
  )
}
