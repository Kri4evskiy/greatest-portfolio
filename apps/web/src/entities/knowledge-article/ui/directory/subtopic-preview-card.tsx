'use client'

import { useTranslations } from 'next-intl'
import type { KnowledgeTreeArticleNode, KnowledgeTreeFolderNode } from '@/entities/knowledge-content'
import { Link } from '@/shared/i18n/navigation'
import { buildKnowledgeBasePath } from '@/shared/routes/app-routes'

const MAX_PREVIEW_NOTES_PER_SUBTOPIC = 3

interface SubtopicPreviewCardProps {
  subtopic: KnowledgeTreeFolderNode
  insideHighlighted?: boolean
}

export function SubtopicPreviewCard({ subtopic, insideHighlighted = false }: SubtopicPreviewCardProps) {
  const t = useTranslations('KnowledgeBase')
  const directNotes = subtopic.children.filter((child): child is KnowledgeTreeArticleNode => child.type === 'article')
  const previewNotes = directNotes.slice(0, MAX_PREVIEW_NOTES_PER_SUBTOPIC)
  const remainingNotesCount = Math.max(0, subtopic.articleCount - previewNotes.length)
  const subHref = buildKnowledgeBasePath(subtopic.pathKey)

  return (
    <Link href={subHref} className="group block h-full">
      <div
        className={`flex h-full flex-col justify-between rounded-xl border border-border/75 p-4 transition-colors group-hover:border-brand-accent/45 ${
          insideHighlighted
            ? 'bg-background/85 group-hover:bg-background'
            : 'bg-surface-subtle/45 group-hover:bg-surface-subtle/75'
        }`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground group-hover:text-brand-accent">
            <span className="truncate">{subtopic.label}</span>
          </span>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
            {subtopic.articleCount}
          </span>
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
}
