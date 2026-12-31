'use client'

import type { TechRadarItem } from '@repo/shared-schemas'
import { Badge, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@repo/ui'
import { useTranslations } from 'next-intl'

interface AdrInspectorDialogProps {
  item: TechRadarItem | null
  onClose: () => void
}

export function AdrInspectorDialog({ item, onClose }: AdrInspectorDialogProps) {
  const t = useTranslations('TechRadar')

  return (
    <Dialog
      open={item !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="max-h-[88dvh] w-[calc(100vw-1.5rem)] overflow-y-auto p-5 sm:max-w-xl sm:p-6">
        {item ? (
          <>
            <DialogHeader className="border-b border-border/60 pb-4">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                <span className="font-medium text-brand-accent">ADR-{String(item.adrNumber).padStart(2, '0')}</span>
                <span>/</span>
                <span>{item.category}</span>
                <span>/</span>
                <Badge variant="secondary" className="px-1.5 py-0 font-mono text-[10px]">
                  {t('dialogScopeBadge', {
                    scope: item.scope,
                    level: item.level,
                  })}
                </Badge>
              </div>
              <DialogTitle className="mt-2 text-xl tracking-tight">{item.name}</DialogTitle>
              <DialogDescription>{item.summary}</DialogDescription>
            </DialogHeader>

            <div className="divide-y divide-border/60 text-sm">
              <div className="space-y-1.5 py-4">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-brand-accent">
                  {t('whyHeading')}
                </p>
                <p className="leading-relaxed text-foreground/85">{item.adrWhy}</p>
              </div>

              <div className="space-y-1.5 py-4">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  {t('whereHeading')}
                </p>
                <p className="leading-relaxed text-foreground/85">{item.adrWhere}</p>
              </div>

              <div className="space-y-1.5 pt-4">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                  {t('howHeading')}
                </p>
                <p className="leading-relaxed text-foreground/85">{item.adrHow}</p>
              </div>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
