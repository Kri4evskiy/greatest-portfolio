import type { SupportedLocale } from '@repo/shared-schemas'
import { EditorialSectionHeader } from '@repo/ui'
import { ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/shared/i18n/navigation'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { ScrollReveal } from '@/shared/ui/scroll-reveal'
import { AUTHOR_PROFILE, COMMERCIAL_EXPERIENCE, pickLocalized } from '../../author-profile'
import type { CareerTimelineItem, CareerTimelineLabels } from '../../lib/career-timeline'
import { CareerTimelineLoader } from './career-timeline-loader'
import { EarlierRolesDisclosure } from './earlier-roles-disclosure'
import { ExperienceTimelineRow } from './experience-timeline-row'

export async function WorkfolioExperienceSection({ locale }: { locale: SupportedLocale }) {
  const t = await getTranslations({ locale, namespace: 'Experience' })

  const featuredRoles = COMMERCIAL_EXPERIENCE.filter((role) => role.featured)
  const earlierRoles = COMMERCIAL_EXPERIENCE.filter((role) => !role.featured)
  const domainCount = new Set(COMMERCIAL_EXPERIENCE.map((role) => role.domainGroup)).size

  const timelineItems: CareerTimelineItem[] = COMMERCIAL_EXPERIENCE.map((role) => ({
    id: role.id,
    company: role.company,
    domainGroup: role.domainGroup,
    domainLabel: pickLocalized(role.domain, locale),
    engagement: pickLocalized(role.engagement, locale),
    periodLabel: pickLocalized(role.period, locale),
    startMonth: role.startMonth,
    endMonth: role.endMonth,
    featured: role.featured,
    summary: role.impactOutcome
      ? pickLocalized(role.impactOutcome, locale)
      : (role.highlights[locale][0] ?? role.highlights.en[0] ?? ''),
    projects: role.projects,
    topTechnologies: role.technologies.slice(0, 5),
  }))

  const timelineLabels: CareerTimelineLabels = {
    eyebrow: t('timeline.eyebrow'),
    summary: t('timeline.summary', { roles: COMMERCIAL_EXPERIENCE.length, domains: domainCount }),
    hint: t('timeline.hint'),
    ariaLabel: t('timeline.ariaLabel'),
    durationYearsUnit: t('timeline.durationYearsUnit'),
    durationMonthsUnit: t('timeline.durationMonthsUnit'),
    domains: {
      'saas-automation': t('timeline.domains.saas-automation'),
      'crypto-rwa': t('timeline.domains.crypto-rwa'),
      ecommerce: t('timeline.domains.ecommerce'),
      'b2b-product': t('timeline.domains.b2b-product'),
    },
  }

  return (
    <section id="experience" className="scroll-mt-20 space-y-8">
      <EditorialSectionHeader indexLabel={t('indexLabel')} title={t('title')} description={t('subtitle')} />

      <ScrollReveal>
        <CareerTimelineLoader items={timelineItems} labels={timelineLabels} />
      </ScrollReveal>

      <div>
        <div className="divide-y divide-border/60 border-y border-border/60">
          {featuredRoles.map((role) => (
            <div key={role.id}>
              <ScrollReveal>
                <ExperienceTimelineRow
                  item={role}
                  locale={locale}
                  projectsLabel={t('projectsLabel')}
                  impactLabel={t('impactLabel')}
                  variant="home"
                />
              </ScrollReveal>
            </div>
          ))}
        </div>

        {earlierRoles.length > 0 ? (
          <EarlierRolesDisclosure
            showLabel={t('showEarlierRoles', { count: earlierRoles.length })}
            hideLabel={t('hideEarlierRoles')}
          >
            {earlierRoles.map((role) => (
              <ExperienceTimelineRow
                key={role.id}
                item={role}
                locale={locale}
                projectsLabel={t('projectsLabel')}
                impactLabel={t('impactLabel')}
                variant="home"
              />
            ))}
          </EarlierRolesDisclosure>
        ) : null}
      </div>

      {/* Compact 3-Column Hairline Footnote: Education, Spoken Languages & Certifications Pointer */}
      <ScrollReveal>
        <div className="grid gap-6 pt-2 sm:grid-cols-3">
          <div className="space-y-1">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {t('educationHeading')}
            </p>
            <p className="text-sm font-medium text-foreground">
              {pickLocalized(AUTHOR_PROFILE.education.degree, locale)}
            </p>
            <p className="text-xs text-muted-foreground">
              {pickLocalized(AUTHOR_PROFILE.education.institution, locale)}
            </p>
          </div>

          <div className="space-y-1">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {t('languagesHeading')}
            </p>
            <p className="text-sm font-medium text-foreground">
              {pickLocalized(AUTHOR_PROFILE.spokenLanguages, locale)}
            </p>
            <p className="text-xs text-muted-foreground">{t('aiWorkflowsNote')}</p>
          </div>

          <div className="space-y-1">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {t('certificationsHeading')}
            </p>
            <p className="text-sm font-medium text-foreground">{t('certificationsSummary')}</p>
            <Link
              href={`${APP_ROUTES.cv}#certifications`}
              className="group inline-flex items-center gap-1 font-mono text-xs text-muted-foreground transition-colors hover:text-brand-accent"
            >
              <span>{t('certificationsCta')}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-70 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </Link>
          </div>
        </div>
      </ScrollReveal>
    </section>
  )
}
