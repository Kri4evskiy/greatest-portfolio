import { DEFAULT_LOCALE, getKnowledgeCategoryLabel, SupportedLocaleEnum } from '@repo/shared-schemas'
import { Badge } from '@repo/ui'
import { ArrowLeft, ArrowUpRight, BookOpen, Clock, Cpu, Server } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { getLabBySlug, normalizeLabBackArticlePath, pickLabCopy } from '@/entities/interactive-lab/lab-registry'
import { LabGuideAccordion } from '@/entities/interactive-lab/ui/lab-guide-accordion'
import { getArticleByPathSegments, type MdxArticleFrontmatter } from '@/entities/knowledge-content'
import { LabWorkspaceLoader } from '@/features/interactive-labs/ui/lab-workspace-loader'
import { APP_ROUTES, buildKnowledgeBasePath } from '@/shared/i18n/app-routes'
import { Link } from '@/shared/i18n/navigation'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'

interface EngineeringLabDetailPageProps {
  params: Promise<{ locale: string; slug: string }>
  searchParams: Promise<{ from?: string | string[] }>
}

export async function generateMetadata({ params }: EngineeringLabDetailPageProps): Promise<Metadata> {
  const { locale, slug } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const lab = getLabBySlug(slug)

  if (!lab) {
    return {
      title: 'Not Found | Engineering Lab',
      robots: { index: false, follow: false },
    }
  }

  return {
    title: `${pickLabCopy(lab.title, resolvedLocale)} | Engineering Lab`,
    description: pickLabCopy(lab.summary, resolvedLocale),
    robots: {
      index: false,
      follow: false,
    },
  }
}

export default async function EngineeringLabDetailPage({ params, searchParams }: EngineeringLabDetailPageProps) {
  const [{ locale, slug }, query] = await Promise.all([params, searchParams])
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const lab = getLabBySlug(slug)

  if (!lab) {
    notFound()
  }

  const [t, messages] = await Promise.all([
    getTranslations({ locale: resolvedLocale, namespace: 'EngineeringLab' }),
    getMessages({ locale: resolvedLocale }),
  ])
  const labClientMessages = pickIntlMessages(messages, ['EngineeringLab'])
  const backRoutePath = normalizeLabBackArticlePath(query.from)
  const backArticle = backRoutePath ? getArticleByPathSegments(backRoutePath.split('/'), resolvedLocale) : null

  const relatedArticles: MdxArticleFrontmatter[] = []
  for (const routePath of lab.relatedArticlePaths) {
    const found = getArticleByPathSegments(routePath.split('/'), resolvedLocale)
    if (found) {
      relatedArticles.push(found)
    }
  }

  const isBackend = lab.tier === 'live-backend'
  const hasCapabilities = Boolean(lab.backendCapabilities && lab.backendCapabilities.length > 0)
  // Render the right-hand rail only when authentic linked Knowledge Base articles exist
  const hasSidebar = relatedArticles.length > 0

  return (
    <div className="mx-auto max-w-[84rem] space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Compact Top Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div className="flex flex-wrap items-center gap-3">
          {backArticle ? (
            <Link
              href={buildKnowledgeBasePath(backArticle.routePath)}
              data-testid="lab-back-to-article"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-foreground transition-colors hover:text-brand-accent"
            >
              <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{t('backToArticle')}</span>
            </Link>
          ) : null}

          <Link
            href={APP_ROUTES.lab}
            className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            {!backArticle ? <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" /> : <span>/</span>}
            <span>{t('backToAllLabs')}</span>
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1 font-mono text-[10px]">
            {isBackend ? (
              <Server aria-hidden="true" className="h-3 w-3 text-brand-accent" />
            ) : (
              <Cpu aria-hidden="true" className="h-3 w-3 text-brand-accent" />
            )}
            {isBackend ? t('tierLiveBackend') : t('tierClientIsland')}
          </Badge>
          <Badge variant="secondary" className="font-mono text-[10px]">
            {t('waveBadge', { wave: lab.wave })}
          </Badge>
          {!hasSidebar && hasCapabilities && lab.backendCapabilities
            ? lab.backendCapabilities.map((cap) => (
                <Badge key={cap} variant="outline" className="font-mono text-[10px]">
                  {cap}
                </Badge>
              ))
            : null}
        </div>
      </div>

      {/* Main Split Layout: Full-Canvas Workspace + Optional Linked Knowledge Base Rail */}
      <div className={hasSidebar ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start' : 'space-y-6'}>
        <section className="space-y-4">
          <header className="space-y-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {pickLabCopy(lab.title, resolvedLocale)}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {pickLabCopy(lab.summary, resolvedLocale)}
            </p>
          </header>

          {/* Interactive Canvas Mount Slot (route-level code splitting via next/dynamic) */}
          <NextIntlClientProvider locale={resolvedLocale} messages={labClientMessages}>
            <LabWorkspaceLoader slug={lab.slug} techStack={lab.techStack} />
          </NextIntlClientProvider>

          {/* Zero-JS Engineering Guide Accordion (consistent across all labs) */}
          <LabGuideAccordion
            guide={lab.guide}
            locale={resolvedLocale}
            labels={{
              accordionTitle: t('guideAccordionTitle'),
              accordionSubtitle: t('guideAccordionSubtitle'),
              howItWorksTitle: t('guideHowItWorksTitle'),
              whatToTryTitle: t('guideWhatToTryTitle'),
              scopeBoundariesTitle: t('guideScopeBoundariesTitle'),
              keyTakeawayTitle: t('guideKeyTakeawayTitle'),
            }}
          />
        </section>

        {/* Bidirectional Lab -> KB Sidebar (rendered only when authentic linked notes or capabilities exist) */}
        {hasSidebar ? (
          <aside className="space-y-5 rounded-xl border border-border/80 bg-card p-5">
            {relatedArticles.length > 0 ? (
              <>
                <div className="space-y-1">
                  <h2 className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-foreground">
                    <BookOpen aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
                    <span>{t('relatedArticlesHeading')}</span>
                  </h2>
                  <p className="text-xs leading-relaxed text-muted-foreground">{t('relatedArticlesHint')}</p>
                </div>

                <ul className="divide-y divide-border/60">
                  {relatedArticles.map((article) => (
                    <li key={article.routePath} className="py-3 first:pt-0 last:pb-0">
                      <Link href={buildKnowledgeBasePath(article.routePath)} className="group block space-y-1">
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-muted-foreground">
                          <span>{getKnowledgeCategoryLabel(article.category, resolvedLocale)}</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock aria-hidden="true" className="h-3 w-3" />
                            {article.readingTime}
                          </span>
                        </div>
                        <p className="flex items-start justify-between gap-2 text-xs font-medium leading-snug text-foreground transition-colors group-hover:text-brand-accent">
                          <span>{article.title}</span>
                          <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100" />
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}

            {hasCapabilities && lab.backendCapabilities ? (
              <div className={relatedArticles.length > 0 ? 'space-y-2 border-t border-border/60 pt-4' : 'space-y-2'}>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {t('capabilitiesHeading')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {lab.backendCapabilities.map((cap) => (
                    <Badge key={cap} variant="outline" className="font-mono text-[10px]">
                      {cap}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  )
}
