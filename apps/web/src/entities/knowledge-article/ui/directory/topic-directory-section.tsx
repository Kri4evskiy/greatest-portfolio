'use client'

import { Button } from '@repo/ui'
import { ArrowUpRight, ChevronDown, ChevronUp } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { KnowledgeTreeFolderNode } from '@/entities/knowledge-content'
import { Link } from '@/shared/i18n/navigation'
import { buildKnowledgeBasePath } from '@/shared/routes/app-routes'
import { SubtopicPreviewCard } from './subtopic-preview-card'

const MAX_VISIBLE_SUBTOPICS = 6

interface TopicDirectorySectionProps {
  topic: KnowledgeTreeFolderNode
  isExpanded: boolean
  onToggleExpand: () => void
}

export function TopicDirectorySection({ topic, isExpanded, onToggleExpand }: TopicDirectorySectionProps) {
  const t = useTranslations('KnowledgeBase')
  const subtopics = topic.children.filter((child): child is KnowledgeTreeFolderNode => child.type === 'folder')
  const topicHref = buildKnowledgeBasePath(topic.pathKey)
  const isThisProject = topic.segment === 'this-project'
  const hiddenSubtopicsCount = Math.max(0, subtopics.length - MAX_VISIBLE_SUBTOPICS)
  const visibleSubtopics = isExpanded ? subtopics : subtopics.slice(0, MAX_VISIBLE_SUBTOPICS)

  return (
    <section
      className={
        isThisProject
          ? 'rounded-2xl border border-brand-accent/30 bg-surface-subtle/60 p-5 sm:p-6'
          : 'border-t border-border/60 pt-6'
      }
    >
      {/* Level 1: Topic Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
        <Link
          href={topicHref}
          className="group inline-flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground transition-colors hover:text-brand-accent"
        >
          <span>{topic.label}</span>
          <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
        </Link>

        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          {t('subtopicsCountBadge', { subtopics: subtopics.length, articles: topic.articleCount })}
        </span>
      </div>

      {/* Level 2: Clean Subtopic Cards inside the Topic */}
      {subtopics.length > 0 ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleSubtopics.map((sub) => (
              <SubtopicPreviewCard key={sub.pathKey} subtopic={sub} insideHighlighted={isThisProject} />
            ))}
          </div>

          {hiddenSubtopicsCount > 0 ? (
            <div className="mt-4 flex justify-center">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-expanded={isExpanded}
                onClick={onToggleExpand}
                className="h-auto gap-1.5 px-3 py-1.5 font-mono text-xs text-muted-foreground hover:text-foreground"
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5 text-brand-accent" />
                    <span>{t('showLessSubtopics')}</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5 text-brand-accent" />
                    <span>{t('showMoreSubtopics', { count: hiddenSubtopicsCount })}</span>
                  </>
                )}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  )
}
