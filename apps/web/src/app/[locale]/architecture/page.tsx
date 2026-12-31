import {
  DEFAULT_LOCALE,
  getTechRadarItems,
  SUPPORTED_LOCALES,
  SupportedLocaleEnum,
  TECH_RADAR_COUNT,
} from '@repo/shared-schemas'
import { ArrowDown, ArrowLeft } from 'lucide-react'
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
  const plannedRoadmapCount = roadmapItems.filter((item) => item.status === 'planned').length

  // Compute dynamic counts on the server so inactive locale dictionaries and MDX AST never enter client JS
  const architectureNotesCount = getAllKnowledgeFrontmatters(resolvedLocale).filter(
    (note) => note.category === 'this-project',
  ).length
  const labCount = LAB_REGISTRY.length

  return (
    <NextIntlClientProvider locale={resolvedLocale} messages={architectureClientMessages}>
      <div className="mx-auto max-w-6xl space-y-20 px-4 py-8 sm:space-y-24 sm:px-6 sm:py-12">
        {/* Editorial Page Header + Live System Bento Card */}
        <header className="grid gap-8 border-b border-border/60 pb-10 lg:grid-cols-[1.1fr_0.95fr] lg:items-start lg:gap-10">
          <div className="space-y-6">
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

            <nav aria-label={t('onThisPage')} className="space-y-2">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {t('onThisPage')}
              </p>
              <div className="divide-y divide-border/50 border-y border-border/60">
                <a
                  href="#tech-radar"
                  className="group flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-brand-accent"
                >
                  <span className="flex min-w-0 items-baseline gap-2.5">
                    <span className="font-mono text-[11px] font-medium text-brand-accent">01</span>
                    <span className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-brand-accent">
                      {t('tocRadarTitle')}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-muted-foreground">
                    <span>{t('tocRadarMeta', { count: TECH_RADAR_COUNT })}</span>
                    <ArrowDown
                      aria-hidden="true"
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-y-0.5 group-hover:text-brand-accent"
                    />
                  </span>
                </a>

                <a
                  href="#projects"
                  className="group flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-brand-accent"
                >
                  <span className="flex min-w-0 items-baseline gap-2.5">
                    <span className="font-mono text-[11px] font-medium text-brand-accent">02</span>
                    <span className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-brand-accent">
                      {t('tocCasesTitle')}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-muted-foreground">
                    <span>{t('tocCasesMeta', { count: CASE_STUDY_COUNT })}</span>
                    <ArrowDown
                      aria-hidden="true"
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-y-0.5 group-hover:text-brand-accent"
                    />
                  </span>
                </a>

                <a
                  href="#roadmap"
                  className="group flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-brand-accent"
                >
                  <span className="flex min-w-0 items-baseline gap-2.5">
                    <span className="font-mono text-[11px] font-medium text-brand-accent">03</span>
                    <span className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-brand-accent">
                      {t('tocBacklogTitle')}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-muted-foreground">
                    <span>{t('tocBacklogMeta', { planned: plannedRoadmapCount, total: roadmapItems.length })}</span>
                    <ArrowDown
                      aria-hidden="true"
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-y-0.5 group-hover:text-brand-accent"
                    />
                  </span>
                </a>
              </div>
            </nav>
          </div>

          <LiveSystemBentoCard architectureNotesCount={architectureNotesCount} labCount={labCount} />
        </header>

        <TechRadarTable items={techRadarItems} />
        <WorkfolioProjectsSection locale={resolvedLocale} />
        <EngineeringRoadmapBoard items={roadmapItems} />
      </div>
    </NextIntlClientProvider>
  )
}
