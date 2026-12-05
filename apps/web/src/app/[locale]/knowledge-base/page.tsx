import { DEFAULT_LOCALE, SupportedLocaleEnum } from '@repo/shared-schemas'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { KnowledgeDirectoryExplorer } from '@/entities/knowledge-article/ui/directory/knowledge-directory-explorer'
import { KnowledgeAccessCallout } from '@/entities/knowledge-article/ui/knowledge-access-callout'
import { KnowledgeDirectorySkeleton } from '@/entities/knowledge-article/ui/knowledge-skeletons'
import {
  getAllKnowledgeFrontmatters,
  getAllKnowledgeTags,
  getKnowledgeTree,
  type MdxArticleFrontmatter,
} from '@/entities/knowledge-content'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { buildOpenGraphMetadata, buildPageAlternates } from '@/shared/lib/seo'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const t = await getTranslations({ locale: resolvedLocale, namespace: 'KnowledgeBase' })
  const title = `${t('title')} | Workfolio`
  const description = t('description')

  return {
    title,
    description,
    alternates: buildPageAlternates(APP_ROUTES.knowledgeBase, resolvedLocale),
    openGraph: buildOpenGraphMetadata({
      title,
      description,
      pathname: APP_ROUTES.knowledgeBase,
      locale: resolvedLocale,
      type: 'website',
    }),
  }
}

export default async function KnowledgeBaseIndexPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE

  const t = await getTranslations({ locale: resolvedLocale, namespace: 'KnowledgeBase' })
  const tree = getKnowledgeTree(resolvedLocale)
  const tags = getAllKnowledgeTags(resolvedLocale)
  const lightweightArticles: MdxArticleFrontmatter[] = [...getAllKnowledgeFrontmatters(resolvedLocale)]

  return (
    <div className="space-y-8">
      <header className="space-y-2.5 border-b border-border/60 pb-6">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          Topic → Subtopic → Notes · ⌘K · #Tags
        </p>
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">{t('title')}</h1>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{t('description')}</p>
      </header>

      <KnowledgeAccessCallout />

      <Suspense fallback={<KnowledgeDirectorySkeleton />}>
        <KnowledgeDirectoryExplorer tree={tree} articles={lightweightArticles} tags={tags} locale={resolvedLocale} />
      </Suspense>

      <div className="border-t border-border/60 pt-5 text-xs text-muted-foreground">
        <p className="font-mono font-medium text-foreground">{t('howToAddTitle')}</p>
        <p className="mt-1 max-w-3xl leading-relaxed">{t('howToAddBody')}</p>
      </div>
    </div>
  )
}
