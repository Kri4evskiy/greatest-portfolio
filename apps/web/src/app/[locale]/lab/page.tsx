import { DEFAULT_LOCALE, SupportedLocaleEnum } from '@repo/shared-schemas'
import { Badge } from '@repo/ui'
import { ArrowLeft, ArrowUpRight, BookOpen, Cpu, FlaskConical, Server } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { getAllLabs, pickLabCopy } from '@/entities/interactive-lab/lab-registry'
import { LabExplorationTracker } from '@/entities/interactive-lab/ui/lab-exploration-tracker'
import { APP_ROUTES, buildLabPath } from '@/shared/i18n/app-routes'
import { Link } from '@/shared/i18n/navigation'

interface EngineeringLabHubPageProps {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: EngineeringLabHubPageProps): Promise<Metadata> {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const t = await getTranslations({ locale: resolvedLocale, namespace: 'EngineeringLab' })

  return {
    title: t('metaTitle'),
    description: t('metaDescription'),
    robots: {
      index: false,
      follow: false,
    },
  }
}

export default async function EngineeringLabHubPage({ params }: EngineeringLabHubPageProps) {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const t = await getTranslations({ locale: resolvedLocale, namespace: 'EngineeringLab' })
  const labs = getAllLabs()

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <LabExplorationTracker />
      <header className="space-y-6">
        <div>
          <Link
            href={APP_ROUTES.home}
            className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{t('backToProfile')}</span>
          </Link>
        </div>

        <div className="space-y-2.5">
          <p className="inline-flex items-center gap-2 font-mono text-xs font-medium text-brand-accent">
            <FlaskConical aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{t('eyebrow')}</span>
          </p>
          <h1 className="max-w-3xl text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
            {t('title')}
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{t('description')}</p>
        </div>
      </header>

      <section aria-label={t('eyebrow')} className="grid gap-5 md:grid-cols-2">
        {labs.map((lab) => {
          const isBackend = lab.tier === 'live-backend'
          return (
            <Link
              key={lab.slug}
              href={buildLabPath(lab.slug)}
              data-testid={`lab-card-${lab.slug}`}
              className="group flex flex-col justify-between rounded-xl border border-border/80 bg-card p-5 transition-colors hover:border-brand-accent/60 sm:p-6"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline" className="gap-1 font-mono text-[10px]">
                      {isBackend ? (
                        <Server aria-hidden="true" className="h-3 w-3 text-brand-accent" />
                      ) : (
                        <Cpu aria-hidden="true" className="h-3 w-3 text-brand-accent" />
                      )}
                      {isBackend ? t('tierLiveBackend') : t('tierClientIsland')}
                    </Badge>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    {lab.status === 'live' ? t('statusLive') : t('statusPreview')}
                  </span>
                </div>

                <h2 className="text-lg font-semibold tracking-tight text-foreground transition-colors group-hover:text-brand-accent">
                  {pickLabCopy(lab.title, resolvedLocale)}
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {pickLabCopy(lab.summary, resolvedLocale)}
                </p>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {lab.techStack.map((tech) => (
                    <Badge
                      key={tech}
                      variant="muted"
                      size="sm"
                      className="bg-surface-subtle px-2 font-mono font-normal"
                    >
                      {tech}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-border/60 pt-3.5 font-mono text-xs">
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <BookOpen aria-hidden="true" className="h-3.5 w-3.5" />
                  {lab.relatedArticlePaths.length > 0
                    ? t('relatedArticlesCount', { count: lab.relatedArticlePaths.length })
                    : t('standaloneLabLabel')}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-foreground transition-colors group-hover:text-brand-accent">
                  <span>{t('openLabCta')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          )
        })}
      </section>
    </div>
  )
}
