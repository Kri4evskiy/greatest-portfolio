'use client'

import { Button } from '@repo/ui'
import { ArrowUpRight } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link } from '@/shared/i18n/navigation'
import { buildKnowledgeBasePath } from '@/shared/routes/app-routes'
import type { ArchNode } from '../lib/xyflow-presets'

export function SelectedNodeBar({ node, onClose }: { node: ArchNode; onClose: () => void }) {
  const t = useTranslations('EngineeringLab.xyflow')
  return (
    <div
      data-testid="xyflow-selected-node"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-card px-4 py-2.5 text-xs"
    >
      <div className="min-w-0 space-y-0.5">
        <p className="font-semibold text-foreground">{node.data.label}</p>
        <p className="font-mono text-[11px] text-muted-foreground">{node.data.role}</p>
      </div>
      <div className="flex items-center gap-2">
        {node.data.articlePath ? (
          <Link
            href={buildKnowledgeBasePath(node.data.articlePath)}
            className="inline-flex items-center gap-1 rounded-md border border-brand-accent/40 bg-surface-subtle px-2.5 py-1 font-mono text-[11px] font-medium text-brand-accent transition-colors hover:bg-brand-accent/10"
          >
            <span>{t('openLinkedArticle')}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        ) : null}
        <Button type="button" variant="ghost" size="sm" onClick={onClose} className="h-7 px-2 font-mono text-[11px]">
          {t('dismiss')}
        </Button>
      </div>
    </div>
  )
}
