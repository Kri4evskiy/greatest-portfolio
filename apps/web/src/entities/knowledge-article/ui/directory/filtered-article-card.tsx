'use client'

import {
  formatKnowledgeSegmentLabel,
  getKnowledgeCategoryLabel,
  getKnowledgeFormatLabel,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { Badge } from '@repo/ui'
import { ArrowUpRight, Clock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { MdxArticleFrontmatter } from '@/entities/knowledge-content'
import { Link } from '@/shared/i18n/navigation'
import { buildKnowledgeBasePath } from '@/shared/routes/app-routes'

interface FilteredArticleCardProps {
  article: MdxArticleFrontmatter
  locale: SupportedLocale
}

export function FilteredArticleCard({ article, locale }: FilteredArticleCardProps) {
  const t = useTranslations('KnowledgeBase')
  const subPath = article.pathSegments
    .slice(1, -1)
    .map((seg) => formatKnowledgeSegmentLabel(seg, locale))
    .join(' / ')
  const articleHref = buildKnowledgeBasePath(article.routePath)

  return (
    <Link href={articleHref} className="group block h-full">
      <article className="flex h-full flex-col justify-between rounded-xl border border-border/75 bg-surface-subtle/45 p-4 transition-colors group-hover:border-brand-accent/45 group-hover:bg-surface-subtle/75 sm:p-5">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 font-mono text-[11px]">
              <span className="truncate text-muted-foreground">
                {getKnowledgeCategoryLabel(article.category, locale)}
                {subPath ? ` · ${subPath}` : ''}
              </span>
              <span aria-hidden="true" className="text-border">
                ·
              </span>
              <span className="font-medium text-brand-accent">{getKnowledgeFormatLabel(article.format, locale)}</span>
            </div>
            <span className="flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums text-muted-foreground">
              <Clock className="h-3 w-3" />
              {article.readingTime}
            </span>
          </div>

          <h3 className="mt-2.5 text-base font-semibold leading-snug tracking-tight text-foreground transition-colors group-hover:text-brand-accent sm:text-lg">
            {article.title}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{article.summary}</p>
        </div>

        <div className="mt-4">
          {article.tags.length > 0 ? (
            <div className="mb-3 flex flex-wrap gap-1">
              {article.tags.map((tag) => (
                <Badge key={`${article.routePath}-${tag}`} variant="muted" size="sm" className="font-mono font-normal">
                  #{tag}
                </Badge>
              ))}
            </div>
          ) : null}

          <div className="flex items-center justify-between border-t border-border/60 pt-3 font-mono text-xs text-brand-accent">
            <span>{t('openArticleCta')}</span>
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </div>
        </div>
      </article>
    </Link>
  )
}
