import { getKnowledgeCategoryLabel, getKnowledgeFormatLabel, type SupportedLocale } from '@repo/shared-schemas'
import { Badge, Callout } from '@repo/ui'
import { ArrowUpRight, Calendar, Clock, FlaskConical, Globe, Zap } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import type { KnowledgeBreadcrumbItem, MdxArticleDocument, MdxArticleFrontmatter } from '@/entities/knowledge-content'
import { Link } from '@/shared/i18n/navigation'
import { ArticleFooterNav } from './article-footer-nav'
import { ArticleMetricsBar } from './article-metrics-bar'
import { DesktopArticleToc, MobileArticleToc } from './article-toc'
import { BreadcrumbsNav } from './knowledge-breadcrumbs'
import { ArticleBodySkeleton } from './knowledge-skeletons'
import { MdxArticleRenderer, type MdxWidgetRenderer, renderInlineMarkdown } from './mdx-article-renderer'

export interface LinkedLabPreview {
  readonly slug: string
  readonly href: string
  readonly title: string
  readonly summary: string
}

export interface KnowledgeArticleViewProps {
  article: MdxArticleDocument
  locale: SupportedLocale
  breadcrumbs: readonly KnowledgeBreadcrumbItem[]
  prev: MdxArticleFrontmatter | null
  next: MdxArticleFrontmatter | null
  related: readonly MdxArticleFrontmatter[]
  parentHref: string
  linkedLabs: readonly LinkedLabPreview[]
  articleJsonLd: string
  breadcrumbJsonLd: string
  renderWidget: MdxWidgetRenderer
}

export async function KnowledgeArticleView({
  article,
  locale,
  breadcrumbs,
  prev,
  next,
  related,
  parentHref,
  linkedLabs,
  articleJsonLd,
  breadcrumbJsonLd,
  renderWidget,
}: KnowledgeArticleViewProps) {
  const t = await getTranslations({ locale, namespace: 'KnowledgeBase' })

  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: Server-serialized JSON-LD escaped against < script injection */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: articleJsonLd }} />
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: Server-serialized BreadcrumbList JSON-LD escaped against < script injection */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd }} />
      <article
        data-testid="kb-article-content"
        className="min-w-0 flex-1 rounded-xl border border-border/75 bg-surface-subtle/35 p-5 sm:p-8"
      >
        <BreadcrumbsNav rootLabel={t('breadcrumbsRoot')} items={breadcrumbs} />

        {article.isFallback ? (
          <Callout variant="info" icon={<Globe className="h-4 w-4" />} className="mb-4 text-xs">
            {t('fallbackNotice', { fallbackLocale: article.locale.toUpperCase() })}
          </Callout>
        ) : null}

        <header className="space-y-3 border-b border-border/60 pb-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="font-mono text-[11px]">
              {getKnowledgeCategoryLabel(article.category, locale)}
            </Badge>
            <Badge variant="outline" className="border-brand-accent/35 font-mono text-[11px] text-brand-accent">
              {getKnowledgeFormatLabel(article.format, locale)}
            </Badge>
            <span className="flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              {article.readingTime}
            </span>
            <span className="flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              {article.publishedAt}
            </span>
          </div>

          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl">{article.title}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">{article.summary}</p>

          {article.tags.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {article.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/knowledge-base?tag=${encodeURIComponent(tag)}`}
                  className="rounded-md border border-border/75 bg-background/75 px-2 py-0.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-brand-accent/45 hover:bg-brand-accent/10 hover:text-brand-accent"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          ) : null}
        </header>

        {/* Quick Recall (TL;DR) Cheat-Sheet Box */}
        {article.tldr.length > 0 ? (
          <div className="my-5 rounded-xl border border-border/70 border-l-2 border-l-brand-accent bg-background/65 p-4">
            <div className="mb-2 flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-brand-accent">
              <Zap className="h-4 w-4 text-brand-accent" />
              <span>{t('tldrTitle')}</span>
            </div>
            <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-foreground/90 sm:text-sm">
              {article.tldr.map((point) => (
                <li key={point}>{renderInlineMarkdown(point, point.slice(0, 24))}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {/* Bidirectional KB -> Lab Automatic Banner */}
        {linkedLabs.length > 0 ? (
          <div
            data-testid="kb-linked-labs"
            className="my-5 divide-y divide-border/60 rounded-xl border border-brand-accent/35 bg-surface-subtle/60 px-4 py-1"
          >
            {linkedLabs.map((lab) => (
              <Link
                key={lab.slug}
                href={lab.href}
                className="group flex items-center justify-between gap-3 py-3 transition-colors"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-brand-accent/30 bg-background/80 text-brand-accent">
                    <FlaskConical aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-accent">
                      {t('relatedLabEyebrow')}
                    </p>
                    <p className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-brand-accent">
                      {lab.title}
                    </p>
                    <p className="line-clamp-1 text-xs text-muted-foreground">{lab.summary}</p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-medium text-brand-accent">
                  <span>{t('openInteractiveLabCta')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        ) : null}

        {/* Mobile & Tablet Inline Collapsible Table of Contents (< xl) */}
        <MobileArticleToc items={article.toc} />

        <ArticleMetricsBar slug={article.slug} category={article.category} />

        <Suspense fallback={<ArticleBodySkeleton />}>
          <MdxArticleRenderer hast={article.hast} codeBlocks={article.codeBlocks} renderWidget={renderWidget} />
        </Suspense>

        <ArticleFooterNav
          prev={prev}
          next={next}
          related={related}
          locale={locale}
          prevLabel={t('prevArticleLabel')}
          nextLabel={t('nextArticleLabel')}
          relatedHeading={t('relatedNotesHeading')}
          backHref={parentHref}
          backLabel={t('backToAll')}
        />
      </article>

      {/* Desktop Sticky Right-Rail Table of Contents (xl+) */}
      <DesktopArticleToc items={article.toc} />
    </div>
  )
}
