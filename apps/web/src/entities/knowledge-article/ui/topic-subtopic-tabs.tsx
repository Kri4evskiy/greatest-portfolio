import { FolderTree, Layers, Sparkles } from 'lucide-react'
import type { KnowledgeTreeFolderNode } from '@/entities/knowledge-content'
import { Link } from '@/shared/i18n/navigation'

interface TopicSubtopicTabsProps {
  rootTopic: KnowledgeTreeFolderNode
  activeSubtopicSegment: string | null
  topicBadgeLabel: string
  allSubtopicsLabel: string
}

export function TopicSubtopicTabs({
  rootTopic,
  activeSubtopicSegment,
  topicBadgeLabel,
  allSubtopicsLabel,
}: TopicSubtopicTabsProps) {
  const subtopics = rootTopic.children.filter((child): child is KnowledgeTreeFolderNode => child.type === 'folder')

  if (subtopics.length === 0) {
    return null
  }

  const rootHref = `/knowledge-base/${rootTopic.pathKey}`
  const isAllActive = activeSubtopicSegment === null
  const isThisProject = rootTopic.segment === 'this-project'

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-accent">
          {topicBadgeLabel}
        </p>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {subtopics.length} · {rootTopic.articleCount} MDX
        </span>
      </div>

      <Link href={rootHref} className="group inline-flex items-center gap-2 text-foreground">
        {isThisProject ? (
          <Sparkles className="h-5 w-5 shrink-0 text-brand-accent" />
        ) : (
          <FolderTree className="h-5 w-5 shrink-0 text-brand-accent" />
        )}
        {isAllActive ? (
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-foreground transition-colors group-hover:text-brand-accent sm:text-3xl">
            {rootTopic.label}
          </h1>
        ) : (
          <span className="text-xl font-semibold tracking-[-0.025em] text-foreground transition-colors group-hover:text-brand-accent sm:text-2xl">
            {rootTopic.label}
          </span>
        )}
      </Link>

      {/* Horizontal Subtopic Underline Tabs */}
      <nav
        aria-label={`${rootTopic.label} subtopics`}
        className="mt-4 flex items-center gap-1 overflow-x-auto overflow-y-hidden border-b border-border/60"
      >
        <Link
          href={rootHref}
          className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
            isAllActive
              ? 'border-brand-accent text-foreground'
              : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
          }`}
        >
          <Layers className={`h-3.5 w-3.5 shrink-0 ${isAllActive ? 'text-brand-accent' : ''}`} />
          <span>{allSubtopicsLabel}</span>
          <span
            className={`font-mono text-[11px] tabular-nums ${
              isAllActive ? 'text-brand-accent' : 'text-muted-foreground/80'
            }`}
          >
            {rootTopic.articleCount}
          </span>
        </Link>

        {subtopics.map((sub) => {
          const isSubActive = activeSubtopicSegment === sub.segment
          const subHref = `/knowledge-base/${sub.pathKey}`
          return (
            <Link
              key={sub.pathKey}
              href={subHref}
              className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                isSubActive
                  ? 'border-brand-accent text-foreground'
                  : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground'
              }`}
            >
              <span>{sub.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isSubActive ? 'text-brand-accent' : 'text-muted-foreground/80'
                }`}
              >
                {sub.articleCount}
              </span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
