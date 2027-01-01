import {
  DEFAULT_LOCALE,
  getTechRadarItems,
  SUPPORTED_LOCALES,
  SupportedLocaleEnum,
  TECH_RADAR_COUNT,
} from '@repo/shared-schemas'
import type { Metadata } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { getLocalizedRoadmapItems } from '@/entities/engineering-roadmap/engineering-roadmap'
import { EngineeringRoadmapBoard } from '@/entities/engineering-roadmap/engineering-roadmap-board'
import { TechRadarTable } from '@/entities/engineering-roadmap/tech-radar-table'
import { LAB_REGISTRY } from '@/entities/interactive-lab/lab-registry'
import { getAllKnowledgeFrontmatters } from '@/entities/knowledge-content'
import {
  CASE_STUDY_COUNT,
  WorkfolioProjectsSection,
} from '@/entities/workfolio-profile/ui/projects/workfolio-projects-section'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'
import { buildOpenGraphMetadata, buildPageAlternates } from '@/shared/lib/seo'
import { ArchitecturePageHeader } from '@/widgets/hero-bento/architecture-page-header'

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

  const architectureClientMessages = pickIntlMessages(messages, ['LiveSystemBento', 'Projects', 'TechRadar', 'Roadmap'])
  const techRadarItems = getTechRadarItems(resolvedLocale)
  const roadmapItems = getLocalizedRoadmapItems(resolvedLocale)
  const plannedRoadmapCount = roadmapItems.filter((item) => item.status === 'planned').length
  const architectureNotesCount = getAllKnowledgeFrontmatters(resolvedLocale).filter(
    (note) => note.category === 'this-project',
  ).length

  const tocItems = [
    {
      number: '01',
      href: '#tech-radar',
      title: t('tocRadarTitle'),
      meta: t('tocRadarMeta', { count: TECH_RADAR_COUNT }),
    },
    {
      number: '02',
      href: '#projects',
      title: t('tocCasesTitle'),
      meta: t('tocCasesMeta', { count: CASE_STUDY_COUNT }),
    },
    {
      number: '03',
      href: '#roadmap',
      title: t('tocBacklogTitle'),
      meta: t('tocBacklogMeta', { planned: plannedRoadmapCount, total: roadmapItems.length }),
    },
  ] as const

  return (
    <NextIntlClientProvider locale={resolvedLocale} messages={architectureClientMessages}>
      <div className="mx-auto max-w-6xl space-y-20 px-4 py-8 sm:space-y-24 sm:px-6 sm:py-10">
        <ArchitecturePageHeader
          backToOverview={t('backToOverview')}
          eyebrow={t('eyebrow')}
          title={t('title', { count: TECH_RADAR_COUNT })}
          subtitle={t('subtitle')}
          onThisPageLabel={t('onThisPage')}
          tocItems={tocItems}
          architectureNotesCount={architectureNotesCount}
          labCount={LAB_REGISTRY.length}
        />

        <TechRadarTable items={techRadarItems} />
        <WorkfolioProjectsSection locale={resolvedLocale} />
        <EngineeringRoadmapBoard items={roadmapItems} />
      </div>
    </NextIntlClientProvider>
  )
}
