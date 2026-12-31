import {
  DEFAULT_LOCALE,
  getTechRadarItems,
  SUPPORTED_LOCALES,
  SupportedLocaleEnum,
  TECH_RADAR_COUNT,
} from '@repo/shared-schemas'
import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { getLocalizedRoadmapItems } from '@/entities/engineering-roadmap/engineering-roadmap'
import { EngineeringRoadmapBoard } from '@/entities/engineering-roadmap/engineering-roadmap-board'
import { TechRadarTable } from '@/entities/engineering-roadmap/tech-radar-table'
import { LAB_REGISTRY } from '@/entities/interactive-lab/lab-registry'
import { DEFAULT_TRENDING_SLUGS, getAllKnowledgeFrontmatters } from '@/entities/knowledge-content'
import { WorkfolioProjectsSection } from '@/entities/workfolio-profile/ui/projects/workfolio-projects-section'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { Link } from '@/shared/i18n/navigation'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'
import { buildOpenGraphMetadata, buildPageAlternates } from '@/shared/lib/seo'
import { type BentoArticleProjection, LiveSystemBentoCard } from '@/widgets/hero-bento/live-system-bento-card'

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const t = await getTranslations({ locale: resolvedLocale, namespace: 'ArchitecturePage' })
  const title = t('metaTitle', { count: TECH_RADAR_COUNT })
  const description = t('metaDescription', { count: TECH_RADAR_COUNT })

  return {
    title,
    description,
    alternates: buildPageAlternates(APP_ROUTES.architecture, resolvedLocale),
    openGraph: buildOpenGraphMetadata({
      title,
      description,
      pathname: APP_ROUTES.architecture,
      locale: resolvedLocale,
      type: 'website',
    }),
  }
}

export default async function ArchitecturePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE

  const [t, messages] = await Promise.all([
    getTranslations({ locale: resolvedLocale, namespace: 'ArchitecturePage' }),
    getMessages({ locale: resolvedLocale }),
  ])

  const architectureClientMessages = pickIntlMessages(messages, ['Projects', 'TechRadar', 'Roadmap', 'Hero'])
  const techRadarItems = getTechRadarItems(resolvedLocale)
  const roadmapItems = getLocalizedRoadmapItems(resolvedLocale)

  // Project only lightweight metadata on the server so inactive locale dictionaries and MDX AST never enter client JS
  const frontmatters = getAllKnowledgeFrontmatters(resolvedLocale)
  const architectureNotesCount = frontmatters.filter((note) => note.category === 'this-project').length
  const labCount = LAB_REGISTRY.length
  const articleMap: Record<string, BentoArticleProjection> = {}
  for (const note of frontmatters) {
    articleMap[note.slug] = {
      slug: note.slug,
      routePath: note.routePath,
      title: note.sidebarLabel || note.title,
    }
  }

  const defaultTrending: BentoArticleProjection[] = []
  for (const slug of DEFAULT_TRENDING_SLUGS) {
    const found = articleMap[slug]
    if (found) {
      defaultTrending.push(found)
    }
  }
  if (defaultTrending.length < 3) {
    for (const note of frontmatters) {
      if (note.category === 'this-project' && !defaultTrending.some((item) => item.slug === note.slug)) {
        const mapped = articleMap[note.slug]
        if (mapped) {
          defaultTrending.push(mapped)
        }
      }
      if (defaultTrending.length === 3) break
    }
  }

  return (
    <NextIntlClientProvider locale={resolvedLocale} messages={architectureClientMessages}>
      <div className="mx-auto max-w-6xl space-y-20 px-4 py-8 sm:space-y-24 sm:px-6 sm:py-12">
        {/* Editorial Page Header + Live System Bento Card */}
        <header className="grid gap-8 border-b border-border/60 pb-10 lg:grid-cols-[1.1fr_0.95fr] lg:items-start lg:gap-10">
          <div className="space-y-4">
            <Link
              href={APP_ROUTES.home}
              className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{t('backToOverview')}</span>
            </Link>

            <div className="space-y-2.5">
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-accent">
                {t('eyebrow')}
              </p>
              <h1 className="max-w-2xl text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
                {t('title', { count: TECH_RADAR_COUNT })}
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{t('subtitle')}</p>
            </div>
          </div>

          <LiveSystemBentoCard
            articleMap={articleMap}
            defaultTrending={defaultTrending}
            architectureNotesCount={architectureNotesCount}
            labCount={labCount}
          />
        </header>

        <WorkfolioProjectsSection locale={resolvedLocale} />
        <TechRadarTable items={techRadarItems} />
        <EngineeringRoadmapBoard items={roadmapItems} />
      </div>
    </NextIntlClientProvider>
  )
}
