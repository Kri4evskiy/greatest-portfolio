import { getKnowledgeFormatLabel, type SupportedLocale } from '@repo/shared-schemas'
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui'
import { ArrowRight, ChevronRight, Clock, FolderOpen, Sparkles } from 'lucide-react'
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
      <Card className="flex h-full flex-col justify-between transition-all group-hover:border-primary/50 group-hover:shadow-md">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-1.5 @xs:flex-row @xs:items-center @xs:justify-between">
            <Badge variant="outline" className="w-fit font-mono text-[10px] text-primary">
              {getKnowledgeFormatLabel(item.format, locale)}
            </Badge>
            <span className="flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
              <Clock className="h-3 w-3" />
              {item.readingTime}
            </span>
          </div>
          <CardTitle className="mt-1.5 text-base leading-snug transition-colors group-hover:text-primary @sm:text-lg">
            {item.title}
          </CardTitle>
          <CardDescription className="text-xs leading-relaxed">{item.summary}</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {item.tags.length > 0 ? (
            <div className="mb-3 flex flex-wrap gap-1">
              {item.tags.slice(0, 4).map((tag) => (
                <Badge key={`${item.routePath}-${tag}`} variant="muted" size="sm" className="font-mono font-normal">
                  #{tag}
                </Badge>
              ))}
            </div>
          ) : null}

          <div className="flex items-center justify-between border-t border-border/60 pt-3 font-mono text-xs text-primary">
            <span className="flex items-center gap-1">
              <Sparkles className="h-3.5 w-3.5" />
              {openLabel}
            </span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
          </div>
        </CardContent>
      </Card>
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
    <div className="space-y-5">
      {/* Topic + Subtopic Tabs Header on Hub Pages */}
      {rootTopic ? (
        <TopicSubtopicTabs
          rootTopic={rootTopic}
          activeSubtopicSegment={activeSubtopicSegment}
          topicBadgeLabel={t('topicBadge')}
          allSubtopicsLabel={t('allSubtopicsTab')}
        />
      ) : null}

      <div className="space-y-6 rounded-xl border border-border bg-card p-5 shadow-xs sm:p-7">
        <BreadcrumbsNav rootLabel={t('breadcrumbsRoot')} items={breadcrumbs} />

        {/* When viewing a specific Subtopic (Level 2+), show clear Subtopic header */}
        {!isRootTopic ? (
          <header className="space-y-2 border-b border-border/70 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="font-mono text-[10px] uppercase tracking-wider">
                  {t('subtopicBadge')}
                </Badge>
                <FolderOpen className="h-5 w-5 text-primary" />
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{folder.label}</h1>
              </div>
              <Badge variant="secondary" className="font-mono text-xs">
                {t('itemsCountBadge', { count: folder.articleCount })}
              </Badge>
            </div>
          </header>
        ) : null}

        {/* Level 1 Topic View: Group articles cleanly under each Subtopic */}
        {isRootTopic && subFolders.length > 0 ? (
          <div className="space-y-7">
            {subFolders.map((sub) => {
              const subArticles = collectFolderArticles(sub)
              return (
                <section key={sub.pathKey} className="space-y-3">
                  <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2">
                    <Link
                      href={`/knowledge-base/${sub.pathKey}`}
                      className="group inline-flex items-center gap-2 text-base font-semibold text-foreground transition-colors hover:text-primary"
                    >
                      <FolderOpen className="h-4 w-4 text-primary" />
                      <span>{sub.label}</span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                    </Link>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {t('itemsCountBadge', { count: sub.articleCount })}
                    </Badge>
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
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t('subtopicsHeading')}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {subFolders.map((sub) => (
                <Link key={sub.pathKey} href={`/knowledge-base/${sub.pathKey}`} className="group block">
                  <div className="flex items-center justify-between rounded-xl border border-border bg-muted/20 p-4 transition-all group-hover:border-primary/50 group-hover:bg-accent/40">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <FolderOpen className="h-4 w-4 shrink-0 text-primary" />
                      <span className="truncate text-sm font-semibold text-foreground group-hover:text-primary">
                        {sub.label}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {sub.articleCount}
                      </Badge>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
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
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted-foreground">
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
    </div>
  )
}
