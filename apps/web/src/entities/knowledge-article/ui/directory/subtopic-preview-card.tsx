'use client'

import { Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui'
import { Lock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { KnowledgeTreeArticleNode, KnowledgeTreeFolderNode } from '@/entities/knowledge-content'
import { buildKnowledgeBasePath } from '@/shared/i18n/app-routes'
import { Link } from '@/shared/i18n/navigation'

const MAX_PREVIEW_NOTES_PER_SUBTOPIC = 3

interface SubtopicPreviewCardProps {
  subtopic: KnowledgeTreeFolderNode
  isLocked: boolean
  onRequestUnlock: (targetHref: string) => void
}

export function SubtopicPreviewCard({ subtopic, isLocked, onRequestUnlock }: SubtopicPreviewCardProps) {
  const t = useTranslations('KnowledgeBase')
  const directNotes = subtopic.children.filter((child): child is KnowledgeTreeArticleNode => child.type === 'article')
  const previewNotes = directNotes.slice(0, MAX_PREVIEW_NOTES_PER_SUBTOPIC)
  const remainingNotesCount = Math.max(0, subtopic.articleCount - previewNotes.length)
  const subHref = buildKnowledgeBasePath(subtopic.pathKey)

  const card = (
    <Link
      href={subHref}
      onClick={(event) => {
        if (isLocked) {
          event.preventDefault()
          onRequestUnlock(subHref)
        }
      }}
      className="group block h-full"
    >
      <div
        className={`flex h-full flex-col justify-between rounded-xl border p-4 transition-colors ${
          isLocked
            ? 'border-border/55 bg-background/50 opacity-80 group-hover:border-warning/50 group-hover:bg-warning/5 group-hover:opacity-100'
            : 'border-border/70 bg-background/80 group-hover:border-brand-accent/45 group-hover:bg-surface-subtle/75'
        }`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={`flex min-w-0 items-center gap-1.5 text-sm font-medium ${
              isLocked
                ? 'text-muted-foreground group-hover:text-foreground'
                : 'text-foreground group-hover:text-brand-accent'
            }`}
          >
            {isLocked ? <Lock className="h-3.5 w-3.5 shrink-0 text-warning/80" /> : null}
            <span className="truncate">{subtopic.label}</span>
          </span>
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{subtopic.articleCount}</span>
        </div>

        {previewNotes.length > 0 || remainingNotesCount > 0 ? (
          <ul className="mt-3 space-y-1 border-t border-border/50 pt-2.5 text-xs text-muted-foreground">
            {previewNotes.map((leaf) => (
              <li key={leaf.pathKey} className="flex items-center gap-2 truncate">
                <span aria-hidden="true" className="text-muted-foreground/50">
                  —
                </span>
                <span className="truncate">{leaf.article.sidebarLabel}</span>
              </li>
            ))}
            {remainingNotesCount > 0 ? (
              <li className="pl-4 font-mono text-[11px] text-brand-accent">
                {t('moreNotesInSubtopic', { count: remainingNotesCount })}
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>
    </Link>
  )

  if (isLocked) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{card}</TooltipTrigger>
        <TooltipContent side="top">{t('lockedSectionTooltip')}</TooltipContent>
      </Tooltip>
    )
  }

  return card
}
