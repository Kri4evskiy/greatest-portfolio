import { DEFAULT_LOCALE, SUPPORTED_LOCALES, SupportedLocaleEnum } from '@repo/shared-schemas'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { getLabsForArticle, pickLabCopy } from '@/entities/interactive-lab/lab-registry'
import { KnowledgeArticleView, type LinkedLabPreview } from '@/entities/knowledge-article/ui/knowledge-article-view'
import { KnowledgeFolderView } from '@/entities/knowledge-article/ui/knowledge-folder-view'
import {
  buildKnowledgeBreadcrumbs,
  getAdjacentAndRelatedArticles,
  getAllStaticKnowledgeSlugArrays,
  getArticleByPathSegments,
  getFolderByPathSegments,
} from '@/entities/knowledge-content'
import { AUTHOR_PROFILE, pickLocalized } from '@/entities/workfolio-profile/author-profile'
import { MdxInteractiveWidget } from '@/features/kb-sandboxes/ui/mdx-client-widgets'
import {
  buildBreadcrumbListJsonLd,
  buildOpenGraphMetadata,
  buildPageAlternates,
  buildTechArticleJsonLd,
} from '@/shared/lib/seo'
import { APP_ROUTES, buildKnowledgeBasePath, buildLabPath } from '@/shared/routes/app-routes'

interface CatchAllKnowledgePageProps {
  params: Promise<{
    locale: string
    slug: string[]
  }>
}

export const dynamicParams = false

export function generateStaticParams() {
  return SUPPORTED_LOCALES.flatMap((locale) =>
    getAllStaticKnowledgeSlugArrays(locale).map((slug) => ({
      locale,
      slug,
    })),
  )
}

export async function generateMetadata({ params }: CatchAllKnowledgePageProps): Promise<Metadata> {
  const { locale, slug } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const t = await getTranslations({ locale: resolvedLocale, namespace: 'KnowledgeBase' })
  const pathname = buildKnowledgeBasePath(slug.join('/'))

  const article = getArticleByPathSegments(slug, resolvedLocale)
  if (article) {
    const title = `${article.title} | ${t('metaTitleSuffix')}`
    return {
      title,
      description: article.summary,
      alternates: buildPageAlternates(pathname, resolvedLocale),
      openGraph: buildOpenGraphMetadata({
        title,
        description: article.summary,
        pathname,
        locale: resolvedLocale,
        type: 'article',
        publishedTime: article.publishedAt,
        tags: article.tags,
      }),
    }
  }

  const folder = getFolderByPathSegments(slug, resolvedLocale)
  if (folder) {
    const title = `${folder.label} | ${t('metaTitleSuffix')}`
    const description = t('metaFolderDescription', { label: folder.label, count: folder.articleCount })
    return {
      title,
      description,
      alternates: buildPageAlternates(pathname, resolvedLocale),
      openGraph: buildOpenGraphMetadata({
        title,
        description,
        pathname,
        locale: resolvedLocale,
        type: 'website',
      }),
    }
  }

  return {
    title: t('metaNotFoundTitle'),
    robots: {
      index: false,
      follow: false,
    },
  }
}

export default async function KnowledgeCatchAllPage({ params }: CatchAllKnowledgePageProps) {
  const { locale, slug } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const t = await getTranslations({ locale: resolvedLocale, namespace: 'KnowledgeBase' })

  // 1. Level 3+: Clean, Distraction-Free Leaf Article View (Breadcrumbs + Format + #Tags + Prev/Next)
  const article = getArticleByPathSegments(slug, resolvedLocale)
  if (article) {
    const breadcrumbs = buildKnowledgeBreadcrumbs(slug, resolvedLocale, article.sidebarLabel)
    const parentHref = buildKnowledgeBasePath(slug.slice(0, -1).join('/'))
    const { prev, next, related } = getAdjacentAndRelatedArticles(article.routePath, resolvedLocale)
    const linkedLabs: LinkedLabPreview[] = getLabsForArticle(article.routePath).map((lab) => ({
      slug: lab.slug,
      href: buildLabPath(lab.slug, article.routePath),
      title: pickLabCopy(lab.title, resolvedLocale),
      summary: pickLabCopy(lab.summary, resolvedLocale),
    }))
    const articleJsonLd = buildTechArticleJsonLd({
      locale: resolvedLocale,
      pathname: buildKnowledgeBasePath(article.routePath),
      title: article.title,
      description: article.summary,
      publishedAt: article.publishedAt,
      authorName: pickLocalized(AUTHOR_PROFILE.fullName, resolvedLocale),
      tags: article.tags,
    })
    const breadcrumbJsonLd = buildBreadcrumbListJsonLd(resolvedLocale, [
      { label: t('breadcrumbsRoot'), pathname: APP_ROUTES.knowledgeBase },
      ...breadcrumbs.map((crumb) => ({ label: crumb.label, pathname: crumb.href })),
    ])

    return (
      <KnowledgeArticleView
        article={article}
        locale={resolvedLocale}
        breadcrumbs={breadcrumbs}
        prev={prev}
        next={next}
        related={related}
        parentHref={parentHref}
        linkedLabs={linkedLabs}
        articleJsonLd={articleJsonLd}
        breadcrumbJsonLd={breadcrumbJsonLd}
        renderWidget={({ name, widgetProps, childrenPayload }) => (
          <MdxInteractiveWidget name={name} widgetProps={widgetProps} childrenPayload={childrenPayload} />
        )}
      />
    )
  }

  // 2. Level 1 (Topic Hub, e.g. /knowledge-base/react) or Level 2+ (Subtopic View, e.g. /knowledge-base/react/compiler)
  const folder = getFolderByPathSegments(slug, resolvedLocale)
  if (!folder) {
    notFound()
  }

  const rootSegment = slug[0]
  const rootTopic = rootSegment ? getFolderByPathSegments([rootSegment], resolvedLocale) : null
  const isRootTopic = slug.length === 1
  const activeSubtopicSegment = slug.length >= 2 ? (slug[1] ?? null) : null
  const breadcrumbs = buildKnowledgeBreadcrumbs(slug, resolvedLocale, folder.label)

  return (
    <KnowledgeFolderView
      folder={folder}
      rootTopic={rootTopic}
      isRootTopic={isRootTopic}
      activeSubtopicSegment={activeSubtopicSegment}
      breadcrumbs={breadcrumbs}
      locale={resolvedLocale}
    />
  )
}
