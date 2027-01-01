import { DEFAULT_LOCALE, SupportedLocaleEnum } from '@repo/shared-schemas'
import { ArrowLeft, ArrowUpRight, BookOpen, Cpu, FlaskConical, Server } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { getAllLabs, pickLabCopy } from '@/entities/interactive-lab/lab-registry'
import { LabExplorationTracker } from '@/entities/interactive-lab/ui/lab-exploration-tracker'
import { Link } from '@/shared/i18n/navigation'
import { APP_ROUTES, buildLabPath } from '@/shared/routes/app-routes'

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

      <section aria-label={t('eyebrow')} className="grid gap-4 md:grid-cols-2">
        {labs.map((lab, idx) => {
          const isBackend = lab.tier === 'live-backend'
          const isLive = lab.status === 'live'
          return (
            <Link
              key={lab.slug}
              href={buildLabPath(lab.slug)}
              data-testid={`lab-card-${lab.slug}`}
              className={`group flex flex-col justify-between rounded-lg border border-border/70 border-l-2 bg-surface-subtle/45 p-5 transition-colors hover:border-border hover:bg-surface-subtle/75 ${
                isBackend ? 'border-l-brand-accent/80' : 'border-l-info/70'
              }`}
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="font-medium tabular-nums text-brand-accent">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true" className="text-border">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      {isBackend ? (
                        <Server aria-hidden="true" className="h-3 w-3 shrink-0" />
                      ) : (
                        <Cpu aria-hidden="true" className="h-3 w-3 shrink-0" />
                      )}
                      <span>{isBackend ? t('tierLiveBackend') : t('tierClientIsland')}</span>
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider">
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${isLive ? 'bg-success' : 'bg-muted-foreground/50'}`}
                    />
                    <span className={isLive ? 'font-medium text-foreground' : 'text-muted-foreground'}>
                      {isLive ? t('statusLive') : t('statusPreview')}
                    </span>
                  </span>
                </div>

                <h2 className="text-lg font-semibold tracking-tight text-foreground transition-colors group-hover:text-brand-accent">
                  {pickLabCopy(lab.title, resolvedLocale)}
                </h2>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {pickLabCopy(lab.summary, resolvedLocale)}
                </p>

                <p className="pt-1 font-mono text-[11px] leading-relaxed text-muted-foreground">
                  {lab.techStack.map((tech, techIdx) => (
                    <span key={tech}>
                      {techIdx > 0 ? (
                        <span aria-hidden="true" className="mx-1.5 text-border">
                          ·
                        </span>
                      ) : null}
                      <span>{tech}</span>
                    </span>
                  ))}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-border/50 pt-3 font-mono text-xs">
                <span className="inline-flex items-center gap-1.5 tabular-nums text-muted-foreground">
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
