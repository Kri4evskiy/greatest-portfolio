import { DEFAULT_LOCALE, SUPPORTED_LOCALES, SupportedLocaleEnum } from '@repo/shared-schemas'
import { ArrowLeft } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { AUTHOR_PROFILE } from '@/entities/workfolio-profile/author-profile'
import { Link } from '@/shared/i18n/navigation'
import { buildOpenGraphMetadata, buildPageAlternates } from '@/shared/lib/seo'
import { APP_ROUTES } from '@/shared/routes/app-routes'

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const t = await getTranslations({ locale: resolvedLocale, namespace: 'PrivacyPage' })
  const title = t('metaTitle')
  const description = t('metaDescription')

  return {
    title,
    description,
    alternates: buildPageAlternates(APP_ROUTES.privacy, resolvedLocale),
    openGraph: buildOpenGraphMetadata({
      title,
      description,
      pathname: APP_ROUTES.privacy,
      locale: resolvedLocale,
      type: 'website',
    }),
  }
}

export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const t = await getTranslations({ locale: resolvedLocale, namespace: 'PrivacyPage' })

  const cookieRows = [
    { name: 'kb_access_token', purpose: t('cookie1Purpose'), ttl: t('cookie1Ttl') },
    { name: 'kb_refresh_token', purpose: t('cookie2Purpose'), ttl: t('cookie2Ttl') },
    { name: 'kb_has_refresh', purpose: t('cookie3Purpose'), ttl: t('cookie3Ttl') },
    { name: 'auth_oauth_state', purpose: t('cookie4Purpose'), ttl: t('cookie4Ttl') },
    { name: 'kb_ai_guest_id', purpose: t('cookie5Purpose'), ttl: t('cookie5Ttl') },
  ] as const

  const processorRows = [
    { service: 'Vercel', role: t('procVercel'), guard: t('procVercelGuard') },
    { service: 'Render', role: t('procRender'), guard: t('procRenderGuard') },
    { service: 'Neon.tech', role: t('procNeon'), guard: t('procNeonGuard') },
    { service: 'Upstash Redis', role: t('procUpstash'), guard: t('procUpstashGuard') },
    { service: 'Brevo', role: t('procBrevo'), guard: t('procBrevoGuard') },
    { service: 'Google OAuth 2.0', role: t('procGoogle'), guard: t('procGoogleGuard') },
    { service: 'GitHub OAuth 2.0', role: t('procGithub'), guard: t('procGithubGuard') },
    { service: 'Cloudflare Turnstile', role: t('procTurnstile'), guard: t('procTurnstileGuard') },
    { service: 'AI Inference Providers', role: t('procAiProviders'), guard: t('procAiProvidersGuard') },
    { service: 'Sentry EU', role: t('procSentry'), guard: t('procSentryGuard') },
    { service: 'PostHog EU', role: t('procPosthog'), guard: t('procPosthogGuard') },
  ] as const

  return (
    <article className="mx-auto max-w-3xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-6 border-b border-border/60 pb-8">
        <Link
          href={APP_ROUTES.home}
          className="flex w-fit items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t('backToOverview')}</span>
        </Link>

        <div className="space-y-2.5">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-accent">
            {t('eyebrow')}
          </p>
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">{t('title')}</h1>
          <p className="font-mono text-xs text-muted-foreground">{t('lastUpdated')}</p>
          <p className="text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{t('subtitle')}</p>
        </div>
      </header>

      <section className="space-y-2.5">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{t('s1Title')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('s1Body')}</p>
      </section>

      <section className="space-y-3 border-t border-border/60 pt-8">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{t('s2Title')}</h2>
        <ul className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <li>
            <strong className="font-medium text-foreground">{t('s2Item1Label')}:</strong> {t('s2Item1Text')}
          </li>
          <li>
            <strong className="font-medium text-foreground">{t('s2Item2Label')}:</strong> {t('s2Item2Text')}
          </li>
          <li>
            <strong className="font-medium text-foreground">{t('s2Item3Label')}:</strong> {t('s2Item3Text')}
          </li>
        </ul>
      </section>

      <section className="space-y-4 border-t border-border/60 pt-8">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{t('s3Title')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('s3Body')}</p>
        <div className="overflow-x-auto rounded-lg border border-border/60">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border/60 bg-surface-subtle/60 text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">{t('cookieColName')}</th>
                <th className="px-3.5 py-2.5 font-medium">{t('cookieColPurpose')}</th>
                <th className="px-3.5 py-2.5 font-medium">{t('cookieColTtl')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {cookieRows.map((row) => (
                <tr key={row.name}>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] font-medium text-foreground">{row.name}</td>
                  <td className="px-3.5 py-2.5 text-muted-foreground">{row.purpose}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[11px] text-muted-foreground">{row.ttl}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-4 border-t border-border/60 pt-8">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{t('s4Title')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('s4Body')}</p>
        <div className="overflow-x-auto rounded-lg border border-border/60">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border/60 bg-surface-subtle/60 text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5 font-medium">{t('procColService')}</th>
                <th className="px-3.5 py-2.5 font-medium">{t('procColRole')}</th>
                <th className="px-3.5 py-2.5 font-medium">{t('procColGuard')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {processorRows.map((row) => (
                <tr key={row.service}>
                  <td className="px-3.5 py-2.5 font-medium text-foreground">{row.service}</td>
                  <td className="px-3.5 py-2.5 text-muted-foreground">{row.role}</td>
                  <td className="px-3.5 py-2.5 text-muted-foreground">{row.guard}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="space-y-2.5 border-t border-border/60 pt-8">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{t('s5Title')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('s5Body')}</p>
      </section>

      <section className="space-y-2.5 border-t border-border/60 pt-8">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{t('s6Title')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t('s6Body')}{' '}
          <a
            href={`mailto:${AUTHOR_PROFILE.contacts.email}`}
            className="font-mono text-xs font-medium text-foreground underline underline-offset-4 transition-colors hover:text-brand-accent"
          >
            {AUTHOR_PROFILE.contacts.email}
          </a>
        </p>
      </section>
    </article>
  )
}
