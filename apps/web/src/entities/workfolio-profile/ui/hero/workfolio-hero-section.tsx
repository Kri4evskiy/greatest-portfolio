import type { SupportedLocale } from '@repo/shared-schemas'
import { EditorialSectionHeader, HairlineRow } from '@repo/ui'
import { ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { CopyEmailButton } from '@/shared/ui/copy-email-button'
import { ScrollReveal } from '@/shared/ui/scroll-reveal'
import { AUTHOR_PROFILE, AUTHOR_SKILL_GROUPS, pickLocalized } from '../../author-profile'
import { ImpactMetricsStrip } from '../shared/impact-metrics-strip'
import { HeroActionRow } from './hero-action-row'
import { HeroMonogramCodeOrbit } from './hero-monogram-code-orbit'

export async function WorkfolioHeroSection({ locale }: { locale: SupportedLocale }) {
  const [t, tFooter] = await Promise.all([
    getTranslations({ locale, namespace: 'Hero' }),
    getTranslations({ locale, namespace: 'Footer' }),
  ])

  return (
    <section id="about" className="scroll-mt-20 space-y-16 pt-4 sm:space-y-24 sm:pt-8">
      {/* Single-Column Left-Aligned Editorial Hero + Subtle SK Monogram */}
      <div className="space-y-6">
        <div className="relative isolate">
          <HeroMonogramCodeOrbit />

          <div className="relative z-10 space-y-6">
            {/* Quiet availability status strip */}
            <div className="inline-flex items-start gap-2 text-xs text-muted-foreground sm:items-center">
              <span aria-hidden="true" className="relative mt-1 flex h-2 w-2 shrink-0 sm:mt-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-70" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
              </span>
              <span className="font-mono text-[11px] leading-snug sm:text-xs">
                <span>{t('statusLine')}</span>{' '}
                <span className="whitespace-nowrap">
                  <span aria-hidden="true" className="mr-1.5 text-muted-foreground/60">
                    ·
                  </span>
                  {t('statusLocation')}
                </span>
              </span>
            </div>

            <div className="space-y-4">
              <p className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                {pickLocalized(AUTHOR_PROFILE.fullName, locale)}
              </p>
              <h1 className="text-[clamp(2.25rem,4.8vw,3.75rem)] font-semibold leading-[1.07] tracking-[-0.035em] text-foreground">
                {t('headlinePrefix')}{' '}
                <em className="font-serif font-normal italic text-brand-accent">{t('headlineAccent')}</em>{' '}
                {t('headlineSuffix')}
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">{t('lead')}</p>
            </div>

            {/* Exactly 2 Primary CTAs */}
            <HeroActionRow ctaPrimary={t('ctaPrimary')} ctaSecondary={t('ctaSecondary')} />
          </div>
        </div>

        {/* Self-Selling Impact KPI Strip (border-diet typographic row, 0 card frames) */}
        <ImpactMetricsStrip locale={locale} variant="hero" />

        {/* Quiet Inline Direct Contact Strip */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/50 pt-5 text-xs text-muted-foreground">
          <a
            href={AUTHOR_PROFILE.contacts.telegramUrl}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <span>Telegram</span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </a>
          <a
            href={AUTHOR_PROFILE.contacts.linkedinUrl}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <span>LinkedIn</span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </a>
          <a
            href={AUTHOR_PROFILE.contacts.githubUrl}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <span>GitHub</span>
            <ArrowUpRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </a>
          <CopyEmailButton
            email={AUTHOR_PROFILE.contacts.email}
            copyLabel={tFooter('copyEmail')}
            copiedLabel={tFooter('emailCopied')}
            className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-brand-accent"
          />
        </div>
      </div>

      {/* 01 / CAPABILITIES — Border-Diet Hairline Skills Table */}
      <div className="space-y-6">
        <EditorialSectionHeader
          indexLabel={t('capabilitiesIndex')}
          title={t('capabilitiesTitle')}
          description={t('capabilitiesSubtitle')}
        />

        <div>
          {AUTHOR_SKILL_GROUPS.map((group) => (
            <ScrollReveal
              key={group.id}
              rootMargin="0px 0px -6% 0px"
              className="border-t border-border/60 last:border-b"
            >
              <HairlineRow className="grid gap-1.5 py-4 sm:grid-cols-[12rem_1fr] sm:items-baseline sm:gap-8">
                <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                  {pickLocalized(group.label, locale)}
                </span>
                <span className="text-sm leading-relaxed text-foreground">{group.skills.join(' · ')}</span>
              </HairlineRow>
            </ScrollReveal>
          ))}
        </div>
      </div>
    </section>
  )
}
