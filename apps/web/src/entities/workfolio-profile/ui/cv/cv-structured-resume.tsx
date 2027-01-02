import type { SupportedLocale } from '@repo/shared-schemas'
import { HairlineList, HairlineRow } from '@repo/ui'
import Image from 'next/image'
import { getTranslations } from 'next-intl/server'
import { ScrollReveal } from '@/shared/ui/scroll-reveal'
import {
  AUTHOR_CERTIFICATIONS,
  AUTHOR_PROFILE,
  AUTHOR_RECOMMENDATIONS,
  AUTHOR_SKILL_GROUPS,
  COMMERCIAL_EXPERIENCE,
  pickLocalized,
} from '../../author-profile'
import { RecommendationQuoteBody, TrackedRecommendationLink } from '../endorsements/endorsements-islands'
import { ExperienceTimelineRow } from '../experience/experience-timeline-row'
import { ImpactMetricsStrip } from '../shared/impact-metrics-strip'
import { CertificationActionControl, TrackedCertificationsAllLink } from './certification-actions'
import { CvResumeSection } from './cv-resume-section'

/**
 * Server Component rendering the full semantic ATS web resume on `/[locale]/cv`:
 * Keeps `author-profile.ts` strictly server-side (`0 KB` client JS) while exposing
 * complete structured HTML for crawlers and print media.
 */
export async function CvStructuredResume({ locale }: { locale: SupportedLocale }) {
  const t = await getTranslations({ locale, namespace: 'CvPage' })
  const featuredRecommendations = AUTHOR_RECOMMENDATIONS.filter((rec) => rec.featured)

  return (
    <article className="space-y-10 pt-2">
      <CvResumeSection heading={t('summaryHeading')} first>
        <p className="max-w-3xl text-sm leading-relaxed text-foreground/90 sm:text-[15px]">{t('summaryText')}</p>
      </CvResumeSection>

      <CvResumeSection heading={t('impactHeading')}>
        <ImpactMetricsStrip locale={locale} variant="cv" />
      </CvResumeSection>

      <ScrollReveal>
        <CvResumeSection heading={t('hardSkillsHeading')}>
          <HairlineList>
            {AUTHOR_SKILL_GROUPS.map((group) => (
              <HairlineRow key={group.id} className="grid gap-1 sm:grid-cols-[10rem_1fr] sm:items-baseline sm:gap-6">
                <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
                  {pickLocalized(group.label, locale)}
                </span>
                <span className="text-sm leading-relaxed text-foreground">{group.skills.join(' · ')}</span>
              </HairlineRow>
            ))}
          </HairlineList>
        </CvResumeSection>
      </ScrollReveal>

      <CvResumeSection heading={t('experienceHeading')} layout="stack">
        <div className="divide-y divide-border/60 border-y border-border/60">
          {COMMERCIAL_EXPERIENCE.map((role) => (
            <div key={role.id}>
              <ScrollReveal>
                <ExperienceTimelineRow item={role} locale={locale} impactLabel={t('impactLabel')} variant="cv" />
              </ScrollReveal>
            </div>
          ))}
        </div>
      </CvResumeSection>

      <CvResumeSection
        id="certifications"
        heading={t('certificationsHeading')}
        layout="stack"
        action={
          <TrackedCertificationsAllLink
            href={AUTHOR_PROFILE.contacts.linkedinCertificationsUrl}
            label={t('verifyAllCertifications')}
            source="cv_certifications"
          />
        }
      >
        <ScrollReveal>
          <HairlineList>
            {AUTHOR_CERTIFICATIONS.map((cert) => (
              <HairlineRow
                key={cert.id}
                className="flex flex-col justify-between gap-2 py-4 print:break-inside-avoid sm:flex-row sm:items-center sm:gap-6"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium text-foreground">{cert.title}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    <span className="font-medium text-brand-accent">{cert.issuer}</span>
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
        </ScrollReveal>
      </CvResumeSection>

      <CvResumeSection
        heading={t('endorsementsHeading')}
        layout="stack"
        action={
          <TrackedRecommendationLink
            href={AUTHOR_PROFILE.contacts.linkedinRecommendationsUrl}
            label={t('verifyAllRecommendations')}
            source="cv_endorsements"
          />
        }
      >
        <ScrollReveal>
          <div className="divide-y divide-border/60 border-y border-border/60">
            {featuredRecommendations.map((rec) => (
              <article
                key={rec.id}
                className="grid gap-3 py-5 print:break-inside-avoid md:grid-cols-[14rem_1fr] md:gap-8"
              >
                <header className="flex items-start gap-3">
                  {rec.avatarPath ? (
                    <Image
                      src={rec.avatarPath}
                      alt={rec.authorName}
                      width={36}
                      height={36}
                      unoptimized
                      className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-border/70"
                    />
                  ) : null}
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold tracking-tight text-foreground">{rec.authorName}</p>
                    <p className="text-xs leading-snug text-muted-foreground">{rec.authorRole}</p>
                    <p className="pt-0.5 font-mono text-[11px]">
                      <span className="text-brand-accent">{t(`relationships.${rec.relationship}`)}</span>
                      <span className="mx-1.5 text-border">·</span>
                      <span className="text-muted-foreground">{pickLocalized(rec.dateLabel, locale)}</span>
                    </p>
                    {locale !== 'en' ? (
                      <p className="pt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground/80">
                        {t('originalBadge')}
                      </p>
                    ) : null}
                  </div>
                </header>

                <RecommendationQuoteBody
                  quote={rec.quote}
                  readMoreLabel={t('readMore')}
                  readLessLabel={t('readLess')}
                />
              </article>
            ))}
          </div>
        </ScrollReveal>
      </CvResumeSection>

      {/* Education, Courses & Spoken Languages */}
      <ScrollReveal>
        <section className="grid gap-6 pt-2 print:break-inside-avoid sm:grid-cols-3">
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
      </ScrollReveal>
    </article>
  )
}
