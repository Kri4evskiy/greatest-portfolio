import type { SupportedLocale } from '@repo/shared-schemas'
import { HairlineList, HairlineRow } from '@repo/ui'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { Link } from '@/shared/i18n/navigation'
import { CopyEmailButton } from '@/shared/ui/copy-email-button'
import { AUTHOR_PROFILE, AUTHOR_SKILL_GROUPS, COMMERCIAL_EXPERIENCE, pickLocalized } from './author-profile'
import type { CvFileMetadata } from './cv-file'
import { CvDownloadActions, CvViewTabs } from './cv-view-tabs'

interface CvDocumentShowcaseProps {
  cvMeta: CvFileMetadata
  locale: SupportedLocale
}

/**
 * Server Component showcase for `/[locale]/cv`:
 * Projects only the active locale from `author-profile.ts` on the server so the
 * trilingual profile dictionary never leaks into client JS and crawlers always
 * receive the complete structured ATS resume HTML at SSR time.
 */
export async function CvDocumentShowcase({ cvMeta, locale }: CvDocumentShowcaseProps) {
  const [t, tHero, tFooter] = await Promise.all([
    getTranslations({ locale, namespace: 'CvPage' }),
    getTranslations({ locale, namespace: 'Hero' }),
    getTranslations({ locale, namespace: 'Footer' }),
  ])

  const structuredResumeNode = (
    <article className="space-y-10 border-t border-border/70 pt-8">
      {/* Summary */}
      <section className="grid gap-3 md:grid-cols-[11rem_1fr] md:gap-8">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {t('summaryHeading')}
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-foreground/90 sm:text-[15px]">{tHero('description')}</p>
      </section>

      {/* Hard Skills — Hairline Table */}
      <section className="grid gap-3 border-t border-border/60 pt-8 md:grid-cols-[11rem_1fr] md:gap-8">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {t('hardSkillsHeading')}
        </h2>
        <HairlineList>
          {AUTHOR_SKILL_GROUPS.map((group) => (
            <HairlineRow key={group.id} className="grid gap-1 sm:grid-cols-[10rem_1fr] sm:items-baseline sm:gap-6">
              <span className="font-mono text-xs text-muted-foreground">{pickLocalized(group.label, locale)}</span>
              <span className="text-sm leading-relaxed text-foreground">{group.skills.join(' · ')}</span>
            </HairlineRow>
          ))}
        </HairlineList>
      </section>

      {/* All 6 Commercial Roles Expanded — 2-Column Editorial Timeline */}
      <section className="space-y-6 border-t border-border/60 pt-8">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {t('experienceHeading')}
        </h2>

        <div className="divide-y divide-border/60 border-y border-border/60">
          {COMMERCIAL_EXPERIENCE.map((role) => {
            const points = role.highlights[locale] ?? role.highlights.en
            return (
              <div key={role.id} className="grid gap-4 py-6 md:grid-cols-[11rem_1fr] md:gap-8">
                <div className="space-y-1">
                  <div className="font-mono text-xs font-medium text-foreground">
                    {pickLocalized(role.period, locale)}
                  </div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {pickLocalized(role.domain, locale)}
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <h3 className="text-base font-semibold tracking-tight text-foreground">{role.company}</h3>
                    <p className="text-xs font-medium text-brand-accent">{pickLocalized(role.engagement, locale)}</p>
                    {role.projects.length > 0 ? (
                      <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{role.projects.join(' / ')}</p>
                    ) : null}
                  </div>

                  <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    {points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5">
                        <span aria-hidden="true" className="select-none text-muted-foreground/60">
                          —
                        </span>
                        <span className="text-foreground/85">{pt}</span>
                      </li>
                    ))}
                  </ul>

                  <p className="pt-1 font-mono text-[11px] text-muted-foreground">{role.technologies.join(' · ')}</p>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Education, Courses & Spoken Languages */}
      <section className="grid gap-6 pt-2 sm:grid-cols-3">
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('educationHeading')}
          </div>
          <div className="text-sm font-medium text-foreground">
            {pickLocalized(AUTHOR_PROFILE.education.degree, locale)}
          </div>
          <div className="text-xs text-muted-foreground">
            {pickLocalized(AUTHOR_PROFILE.education.institution, locale)}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('coursesHeading')}
          </div>
          <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
            {AUTHOR_PROFILE.courses.map((course) => (
              <li key={course}>— {course}</li>
            ))}
          </ul>
        </div>

        <div className="space-y-1.5">
          <div className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('languagesHeading')}
          </div>
          <div className="text-xs font-medium leading-relaxed text-foreground">
            {pickLocalized(AUTHOR_PROFILE.spokenLanguages, locale)}
          </div>
        </div>
      </section>
    </article>
  )

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      {/* Top Editorial Header */}
      <header className="space-y-6 border-b border-border/60 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('backToWorkfolio')}</span>
          </Link>

          <span className="font-mono text-[11px] text-muted-foreground">
            {cvMeta.exists
              ? `PDF · ${cvMeta.sizeKb} KB · ${t('updatedLabel')} ${cvMeta.updatedAt}`
              : t('missingPdfBadge')}
          </span>
        </div>

        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="space-y-1.5">
            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
              {pickLocalized(AUTHOR_PROFILE.fullName, locale)}
            </h1>
            <p className="font-mono text-xs text-muted-foreground sm:text-sm">
              <span className="text-brand-accent">{pickLocalized(AUTHOR_PROFILE.roleTitle, locale)}</span>
              <span className="mx-2 text-border">/</span>
              <span>{pickLocalized(AUTHOR_PROFILE.location, locale)}</span>
            </p>
          </div>

          <CvDownloadActions cvMeta={cvMeta} />
        </div>

        {/* Clean Inline Contacts Strip */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
          <a
            href={AUTHOR_PROFILE.contacts.telegramUrl}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <span>Telegram ({AUTHOR_PROFILE.contacts.telegramHandle})</span>
            <ArrowUpRight className="h-3 w-3 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </a>
          <a
            href={AUTHOR_PROFILE.contacts.linkedinUrl}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <span>LinkedIn</span>
            <ArrowUpRight className="h-3 w-3 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </a>
          <a
            href={AUTHOR_PROFILE.contacts.githubUrl}
            target="_blank"
            rel="noreferrer"
            className="group inline-flex items-center gap-1 transition-colors hover:text-foreground"
          >
            <span>GitHub</span>
            <ArrowUpRight className="h-3 w-3 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </a>
          <CopyEmailButton
            email={AUTHOR_PROFILE.contacts.email}
            copyLabel={tFooter('copyEmail')}
            copiedLabel={tFooter('emailCopied')}
            className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-brand-accent"
          />
        </div>
      </header>

      {/* Feature Discoverability Strip for Direct Recruiter Visits */}
      <aside className="flex flex-col justify-between gap-4 rounded-xl border border-border/70 bg-surface-subtle/60 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center">
        <div className="space-y-0.5">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-brand-accent">
            {t('discoverabilityLabel')}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-[13px]">{t('discoverabilityDesc')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium">
          <Link
            href={`${APP_ROUTES.knowledgeBase}/this-project`}
            className="group inline-flex items-center gap-1 text-foreground transition-colors hover:text-brand-accent"
          >
            <span>{t('discoverabilityNotes')}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
          </Link>
          <Link
            href={APP_ROUTES.systemStatus}
            className="group inline-flex items-center gap-1 text-foreground transition-colors hover:text-brand-accent"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
            <span>{t('discoverabilityStatus')}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
          </Link>
          <Link
            href="/#tech-radar"
            className="group inline-flex items-center gap-1 text-foreground transition-colors hover:text-brand-accent"
          >
            <span>{t('discoverabilityRadar')}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
          </Link>
        </div>
      </aside>

      {/* Mode Switcher: Visual PDF Document vs Full Structured Web Resume */}
      <CvViewTabs cvMeta={cvMeta} structuredSlot={structuredResumeNode} />
    </div>
  )
}
