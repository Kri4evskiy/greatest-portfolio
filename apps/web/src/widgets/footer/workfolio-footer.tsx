import type { SupportedLocale } from '@repo/shared-schemas'
import { ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { AUTHOR_PROFILE, pickLocalized } from '@/entities/workfolio-profile/author-profile'
import { FooterSseStatus } from '@/features/telemetry-stream/footer-sse-status'
import { Link } from '@/shared/i18n/navigation'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { CopyEmailButton } from '@/shared/ui/copy-email-button'
import { PaletteSwatches } from './palette-swatches'

export async function WorkfolioFooter({ locale }: { locale: SupportedLocale }) {
  const t = await getTranslations({ locale, namespace: 'Footer' })

  return (
    <footer className="mt-20 border-t border-border/60 bg-surface-subtle/60 print:hidden sm:mt-28">
      <div className="mx-auto max-w-336 space-y-6 px-4 pt-10 pb-20 sm:px-6 sm:pb-24">
        {/* Top Row: Editorial Identity & Clean Contact Strip */}
        <div className="flex flex-col justify-between gap-5 border-b border-border/60 pb-6 md:flex-row md:items-end">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span className="text-sm font-semibold tracking-tight text-foreground">
                {pickLocalized(AUTHOR_PROFILE.fullName, locale)}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                {pickLocalized(AUTHOR_PROFILE.roleTitle, locale)}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {pickLocalized(AUTHOR_PROFILE.location, locale)} · {t('contactPrompt')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs md:justify-end">
            <Link
              href={APP_ROUTES.architecture}
              className="group inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-brand-accent"
            >
              <span>Architecture</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </Link>
            <Link
              href={APP_ROUTES.cv}
              className="group inline-flex items-center gap-1 font-medium text-foreground transition-colors hover:text-brand-accent"
            >
              <span>CV (PDF)</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </Link>
            <a
              href={AUTHOR_PROFILE.contacts.telegramUrl}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>Telegram</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
            <a
              href={AUTHOR_PROFILE.contacts.linkedinUrl}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>LinkedIn</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
            <a
              href={AUTHOR_PROFILE.contacts.githubUrl}
              target="_blank"
              rel="noreferrer"
              className="group inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>GitHub</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </a>
            <CopyEmailButton
              email={AUTHOR_PROFILE.contacts.email}
              copyLabel={t('copyEmail')}
              copiedLabel={t('emailCopied')}
              className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-brand-accent"
            />
          </div>
        </div>

        {/* Bottom Row: 2-Row Balanced Colophon (Left: Repo/Fonts + Palette/Privacy · Right: Stack + Live SSE) */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-2 text-[11px] text-muted-foreground">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <a
                href={AUTHOR_PROFILE.contacts.repoUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono font-medium text-foreground underline-offset-4 transition-colors hover:text-brand-accent hover:underline"
              >
                Kri4evskiy/greatest-portfolio
              </a>
              <span aria-hidden="true" className="hidden text-border sm:inline">
                ·
              </span>
              <span className="font-mono">{t('colophonTypography')}</span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <PaletteSwatches label={t('colophonPaletteLabel')} />
              <span aria-hidden="true" className="text-border">
                ·
              </span>
              <Link
                href={APP_ROUTES.privacy}
                className="underline decoration-border underline-offset-4 transition-colors hover:text-brand-accent hover:decoration-brand-accent"
              >
                {t('privacyPolicy')}
              </Link>
            </div>
          </div>

          <div className="flex flex-col gap-2 lg:items-end">
            <span className="font-mono text-[11px] text-muted-foreground lg:text-right">{t('colophonStack')}</span>
            <FooterSseStatus waitingLabel={t('waitingPulse')} inspectLabel={t('inspectLiveApi')} />
          </div>
        </div>
      </div>
    </footer>
  )
}
