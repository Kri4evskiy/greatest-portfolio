import { getKnowledgeFormatLabel, type SupportedLocale } from '@repo/shared-schemas'
import { Badge } from '@repo/ui'
import { ArrowUpRight, ChevronRight, Clock, FolderOpen } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import type {
  KnowledgeBreadcrumbItem,
  KnowledgeTreeArticleNode,
  KnowledgeTreeFolderNode,
  MdxArticleFrontmatter,
} from '@/entities/knowledge-content'
import { Link } from '@/shared/i18n/navigation'
import { BreadcrumbsNav } from './knowledge-breadcrumbs'
import { TopicSubtopicTabs } from './topic-subtopic-tabs'

export interface KnowledgeFolderViewProps {
  folder: KnowledgeTreeFolderNode
  rootTopic: KnowledgeTreeFolderNode | null
  isRootTopic: boolean
  activeSubtopicSegment: string | null
  breadcrumbs: readonly KnowledgeBreadcrumbItem[]
  locale: SupportedLocale
}

function collectFolderArticles(node: KnowledgeTreeFolderNode): MdxArticleFrontmatter[] {
  const out: MdxArticleFrontmatter[] = []
  for (const child of node.children) {
    if (child.type === 'article') {
      out.push(child.article)
    } else {
      out.push(...collectFolderArticles(child))
    }
  }
  return out
}

function ArticlePreviewCard({
  item,
  locale,
  openLabel,
}: {
  item: MdxArticleFrontmatter
  locale: SupportedLocale
  openLabel: string
}) {
  return (
    <Link href={`/knowledge-base/${item.routePath}`} className="group block h-full">
      <article className="flex h-full flex-col justify-between rounded-xl border border-border/75 bg-surface-subtle/45 p-4 transition-colors group-hover:border-brand-accent/45 group-hover:bg-surface-subtle/75 sm:p-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] font-medium text-brand-accent">
              {getKnowledgeFormatLabel(item.format, locale)}
            </span>
            <span className="flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums text-muted-foreground">
              <Clock className="h-3 w-3" />
              {item.readingTime}
            </span>
          </div>

          <h3 className="mt-2.5 text-base font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-brand-accent sm:text-lg">
            {item.title}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{item.summary}</p>
        </div>

        <div className="mt-4">
          {item.tags.length > 0 ? (
            <div className="mb-3 flex flex-wrap gap-1">
              {item.tags.slice(0, 4).map((tag) => (
                <Badge key={`${item.routePath}-${tag}`} variant="muted" size="sm" className="font-mono font-normal">
                  #{tag}
                </Badge>
              ))}
            </div>
          ) : null}

          <div className="flex items-center justify-between border-t border-border/60 pt-3 font-mono text-xs text-brand-accent">
            <span>{openLabel}</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </div>
        </div>
      </article>
    </Link>
  )
}

export async function KnowledgeFolderView({
  folder,
  rootTopic,
  isRootTopic,
  activeSubtopicSegment,
  breadcrumbs,
  locale,
}: KnowledgeFolderViewProps) {
  const t = await getTranslations({ locale, namespace: 'KnowledgeBase' })
  const subFolders = folder.children.filter((c): c is KnowledgeTreeFolderNode => c.type === 'folder')
  const directArticles = folder.children.filter((c): c is KnowledgeTreeArticleNode => c.type === 'article')

  return (
    <div className="space-y-6">
      <BreadcrumbsNav rootLabel={t('breadcrumbsRoot')} items={breadcrumbs} />

      {/* Topic + Subtopic Underline Tabs Header on Hub Pages */}
      {rootTopic ? (
        <TopicSubtopicTabs
          rootTopic={rootTopic}
          activeSubtopicSegment={activeSubtopicSegment}
          topicBadgeLabel={t('topicBadge')}
          allSubtopicsLabel={t('allSubtopicsTab')}
        />
      ) : null}

      {/* When viewing a specific Subtopic (Level 2+), show clean open Subtopic header */}
      {!isRootTopic ? (
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4.5 w-4.5 shrink-0 text-brand-accent" />
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{folder.label}</h1>
          </div>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {t('itemsCountBadge', { count: folder.articleCount })}
          </span>
        </header>
      ) : null}

      {/* Level 1 Topic View: Group articles cleanly under each Subtopic */}
      {isRootTopic && subFolders.length > 0 ? (
        <div className="space-y-8">
          {subFolders.map((sub) => {
            const subArticles = collectFolderArticles(sub)
            return (
              <section key={sub.pathKey} className="space-y-4">
                <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                  <Link
                    href={`/knowledge-base/${sub.pathKey}`}
                    className="group inline-flex items-center gap-2 text-base font-semibold text-foreground transition-colors hover:text-brand-accent"
                  >
                    <FolderOpen className="h-4 w-4 shrink-0 text-brand-accent" />
                    <span>{sub.label}</span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-brand-accent" />
                  </Link>
                  <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                    {t('itemsCountBadge', { count: sub.articleCount })}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {subArticles.map((item) => (
                    <ArticlePreviewCard
                      key={item.routePath}
                      item={item}
                      locale={locale}
                      openLabel={t('openArticleCta')}
                    />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      ) : null}

      {/* Nested Subfolders inside a deeper level */}
      {!isRootTopic && subFolders.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('subtopicsHeading')}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {subFolders.map((sub) => (
              <Link key={sub.pathKey} href={`/knowledge-base/${sub.pathKey}`} className="group block">
                <div className="flex items-center justify-between rounded-xl border border-border/75 bg-surface-subtle/45 p-4 transition-colors group-hover:border-brand-accent/45 group-hover:bg-surface-subtle/75">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FolderOpen className="h-4 w-4 shrink-0 text-brand-accent" />
                    <span className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-brand-accent">
                      {sub.label}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{sub.articleCount}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Direct articles inside the selected Subtopic */}
      {directArticles.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('articlesInSectionHeading')}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {directArticles.map(({ article: item }) => (
              <ArticlePreviewCard key={item.routePath} item={item} locale={locale} openLabel={t('openArticleCta')} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}
