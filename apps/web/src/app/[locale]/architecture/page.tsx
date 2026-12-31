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
import { getAllKnowledgeFrontmatters } from '@/entities/knowledge-content'
import { WorkfolioProjectsSection } from '@/entities/workfolio-profile/ui/projects/workfolio-projects-section'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { Link } from '@/shared/i18n/navigation'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'
import { buildOpenGraphMetadata, buildPageAlternates } from '@/shared/lib/seo'
import { LiveSystemBentoCard } from '@/widgets/hero-bento/live-system-bento-card'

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

  // Compute dynamic counts on the server so inactive locale dictionaries and MDX AST never enter client JS
  const architectureNotesCount = getAllKnowledgeFrontmatters(resolvedLocale).filter(
    (note) => note.category === 'this-project',
  ).length
  const labCount = LAB_REGISTRY.length

  return (
    <NextIntlClientProvider locale={resolvedLocale} messages={architectureClientMessages}>
      <div className="mx-auto max-w-6xl space-y-20 px-4 py-8 sm:space-y-24 sm:px-6 sm:py-12">
        {/* Editorial Page Header + Live System Bento Card */}
        <header className="grid gap-8 border-b border-border/60 pb-10 lg:grid-cols-[1.1fr_0.95fr] lg:items-stretch lg:gap-10">
          <div className="flex flex-col justify-between gap-6">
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

            <div className="space-y-3 border-t border-border/50 pt-4">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-muted-foreground">
                <span className="text-foreground/85">{t('statAdrs', { count: TECH_RADAR_COUNT })}</span>
                <span aria-hidden="true" className="text-border">
                  ·
                </span>
                <span className="text-foreground/85">{t('statNotes', { count: architectureNotesCount })}</span>
                <span aria-hidden="true" className="text-border">
                  ·
                </span>
                <span className="text-foreground/85">{t('statLabs', { count: labCount })}</span>
              </div>

              <nav
                aria-label={t('eyebrow')}
                className="flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-xs text-muted-foreground"
              >
                <a
                  href="#projects"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                >
                  <span className="text-brand-accent">01</span>
                  <span>{t('jumpCaseStudies')}</span>
                </a>
                <a
                  href="#tech-radar"
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                >
                  <span className="text-brand-accent">02</span>
                  <span>{t('jumpTechRadar')}</span>
                </a>
                <a href="#roadmap" className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground">
                  <span className="text-brand-accent">03</span>
                  <span>{t('jumpRoadmap')}</span>
                </a>
              </nav>
            </div>
          </div>

          <LiveSystemBentoCard architectureNotesCount={architectureNotesCount} labCount={labCount} />
        </header>

        <WorkfolioProjectsSection locale={resolvedLocale} />
        <TechRadarTable items={techRadarItems} />
        <EngineeringRoadmapBoard items={roadmapItems} />
      </div>
    </NextIntlClientProvider>
  )
}
