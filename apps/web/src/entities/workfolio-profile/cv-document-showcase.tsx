import { type SupportedLocale, TECH_RADAR_COUNT } from '@repo/shared-schemas'
import { HairlineList, HairlineRow } from '@repo/ui'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/shared/i18n/navigation'
import { CopyEmailButton } from '@/shared/ui/copy-email-button'
import {
  AUTHOR_CERTIFICATIONS,
  AUTHOR_IMPACT_METRICS,
  AUTHOR_PROFILE,
  AUTHOR_RECOMMENDATIONS,
  AUTHOR_SKILL_GROUPS,
  COMMERCIAL_EXPERIENCE,
  pickLocalized,
} from './author-profile'
import type { CvFileMetadata } from './cv-file'
import { CvDiscoverabilityLinks, CvDownloadActions, CvViewTabs } from './cv-view-tabs'
import {
  CertificationActionControl,
  RecommendationQuoteBody,
  TrackedCertificationsAllLink,
  TrackedRecommendationLink,
} from './workfolio-client-islands'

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

  const featuredRecommendations = AUTHOR_RECOMMENDATIONS.filter((rec) => rec.featured)

  const structuredResumeNode = (
    <article className="space-y-10 border-t border-border/70 pt-8">
      {/* Summary */}
      <section className="grid gap-3 md:grid-cols-[11rem_1fr] md:gap-8">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {t('summaryHeading')}
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-foreground/90 sm:text-[15px]">{tHero('description')}</p>
      </section>

      {/* Impact Highlights — Border-Diet 4-Column Metric Strip */}
      <section className="grid gap-3 border-t border-border/60 pt-8 md:grid-cols-[11rem_1fr] md:gap-8">
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {t('impactHeading')}
        </h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          {AUTHOR_IMPACT_METRICS.map((metric) => (
            <div key={metric.id} className="space-y-0.5">
              <dt className="sr-only">{pickLocalized(metric.label, locale)}</dt>
              <dd className="font-mono text-xl font-semibold tracking-tight text-foreground">{metric.value}</dd>
              <p className="text-xs font-medium leading-snug text-foreground/85">
                {pickLocalized(metric.label, locale)}
              </p>
              <p className="text-[11px] leading-snug text-muted-foreground">{pickLocalized(metric.context, locale)}</p>
            </div>
          ))}
        </dl>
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

                  {role.impactOutcome ? (
                    <p className="border-l-2 border-brand-accent/60 pl-3 text-xs leading-relaxed text-foreground/90 sm:text-[13px]">
                      <span className="mr-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-brand-accent">
                        {t('impactLabel')}:
                      </span>
                      <span>{pickLocalized(role.impactOutcome, locale)}</span>
                    </p>
                  ) : null}

                  <p className="pt-1 font-mono text-[11px] text-muted-foreground">{role.technologies.join(' · ')}</p>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Licenses & Certifications — Verifiable Credentials + Optimized Local WebP Previews */}
      <section id="certifications" className="scroll-mt-20 space-y-5 border-t border-border/60 pt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('certificationsHeading')}
          </h2>
          <TrackedCertificationsAllLink
            href={AUTHOR_PROFILE.contacts.linkedinCertificationsUrl}
            label={t('verifyAllCertifications')}
            source="cv_certifications"
          />
        </div>

        <HairlineList>
          {AUTHOR_CERTIFICATIONS.map((cert) => (
            <HairlineRow
              key={cert.id}
              className="flex flex-col justify-between gap-2 py-4 sm:flex-row sm:items-center sm:gap-6"
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium text-foreground">{cert.title}</p>
                <p className="font-mono text-[11px] text-muted-foreground">
                  <span>{cert.issuer}</span>
                  <span className="mx-1.5 text-border">·</span>
                  <span>{pickLocalized(cert.dateLabel, locale)}</span>
                  <span className="mx-1.5 text-border">·</span>
                  <span>
                    {t('credentialIdLabel')}: {cert.credentialId}
                  </span>
                </p>
              </div>

              <CertificationActionControl
                certificationId={cert.id}
                issuer={cert.issuer}
                title={cert.title}
                credentialId={cert.credentialId}
                dateLabel={pickLocalized(cert.dateLabel, locale)}
                source="cv_certifications"
                verifyUrl={cert.verifyUrl}
                previewImagePath={cert.previewImagePath}
                verifyLabel={t('verifyCredentialBtn')}
                previewLabel={t('previewCertificateBtn')}
                linkedinAllUrl={AUTHOR_PROFILE.contacts.linkedinCertificationsUrl}
                linkedinAllLabel={t('verifyAllCertifications')}
                credentialIdLabel={t('credentialIdLabel')}
              />
            </HairlineRow>
          ))}
        </HairlineList>
      </section>

      {/* Flagship Endorsements Digest (Original English Quotes) */}
      <section className="space-y-5 border-t border-border/60 pt-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('endorsementsHeading')}
          </h2>
          <TrackedRecommendationLink
            href={AUTHOR_PROFILE.contacts.linkedinRecommendationsUrl}
            label={t('verifyAllRecommendations')}
            source="cv_endorsements"
          />
        </div>

        <div className="divide-y divide-border/60 border-y border-border/60">
          {featuredRecommendations.map((rec) => (
            <article key={rec.id} className="grid gap-3 py-5 md:grid-cols-[14rem_1fr] md:gap-8">
              <header className="space-y-0.5">
                <p className="text-sm font-semibold tracking-tight text-foreground">{rec.authorName}</p>
                <p className="text-xs leading-snug text-muted-foreground">{rec.authorRole}</p>
                <p className="pt-0.5 font-mono text-[11px] text-muted-foreground">
                  {t(`relationships.${rec.relationship}`)} · {pickLocalized(rec.dateLabel, locale)}
                </p>
                {locale !== 'en' ? (
                  <p className="pt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/80">
                    {t('originalBadge')}
                  </p>
                ) : null}
              </header>

              <RecommendationQuoteBody quote={rec.quote} readMoreLabel={t('readMore')} readLessLabel={t('readLess')} />
            </article>
          ))}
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

        <CvDiscoverabilityLinks
          notesLabel={t('discoverabilityNotes')}
          statusLabel={t('discoverabilityStatus')}
          radarLabel={t('discoverabilityRadar', { count: TECH_RADAR_COUNT })}
        />
      </aside>

      {/* Mode Switcher: Visual PDF Document vs Full Structured Web Resume */}
      <CvViewTabs cvMeta={cvMeta} structuredSlot={structuredResumeNode} />
    </div>
  )
}
