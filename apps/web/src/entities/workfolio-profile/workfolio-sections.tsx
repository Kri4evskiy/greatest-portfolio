import type { SupportedLocale } from '@repo/shared-schemas'
import { EditorialSectionHeader, HairlineList, HairlineRow } from '@repo/ui'
import { ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { Link } from '@/shared/i18n/navigation'
import { CopyEmailButton } from '@/shared/ui/copy-email-button'
import {
  AUTHOR_PROFILE,
  AUTHOR_RECOMMENDATIONS,
  AUTHOR_SKILL_GROUPS,
  COMMERCIAL_EXPERIENCE,
  type CommercialExperienceItem,
  pickLocalized,
} from './author-profile'
import type { CareerTimelineItem, CareerTimelineLabels } from './lib/career-timeline'
import { CareerTimelineLoader } from './ui/career-timeline-loader'
import { CaseStudyArchiveRow, CaseStudyReadButton } from './ui/case-study-controls'
import { EarlierRolesDisclosure } from './ui/earlier-roles-disclosure'
import {
  MoreRecommendationsDisclosure,
  RecommendationQuoteBody,
  TrackedRecommendationLink,
} from './ui/endorsements-islands'
import { ExperienceImpactOutcome } from './ui/experience-impact-outcome'
import { HeroActionRow } from './ui/hero-action-row'
import { ImpactMetricsStrip } from './ui/impact-metrics-strip'

interface CaseStudyConfig {
  id:
    | 'this-project-engine'
    | 'monorepo-adr'
    | 'react19-compiler-d3'
    | 'zero-trust-jwt-sse'
    | 'offline-first-compiler-docker'
  tags: readonly string[]
  articleSlug: string
  articleCategory: string
  isFlagship?: boolean
}

const CASE_STUDY_CONFIGS: readonly CaseStudyConfig[] = [
  {
    id: 'this-project-engine',
    tags: ['Server MDX AST', 'Dual-Theme Shiki', 'Lazy Cmd+K', '3-Tier Multi-Slug', 'Mobile-First'],
    articleSlug: 'knowledge-engine/server-mdx-ast-dual-theme-shiki',
    articleCategory: 'this-project',
    isFlagship: true,
  },
  {
    id: 'monorepo-adr',
    tags: ['pnpm 12', 'Turborepo', 'Zod', 'Biome.js', 'Lefthook'],
    articleSlug: 'adr-catalog/adr-full-stack-catalog',
    articleCategory: 'typescript',
  },
  {
    id: 'react19-compiler-d3',
    tags: ['React 19 Compiler', 'Next.js 16', 'D3.js', 'Zustand', 'SSG'],
    articleSlug: 'react-18-vs-19/rendering-diff-d3',
    articleCategory: 'react',
  },
  {
    id: 'zero-trust-jwt-sse',
    tags: ['NestJS', 'JWT HttpOnly', 'Prisma ORM', 'Microservices', 'RxJS SSE'],
    articleSlug: 'security/nestjs-jwt-httponly-prisma-sse',
    articleCategory: 'nestjs-prisma',
  },
  {
    id: 'offline-first-compiler-docker',
    tags: ['IndexedDB', 'TanStack Query v5', 'React Compiler', 'Docker BuildKit', 'Sentry'],
    articleSlug: 'offline-bundle/indexeddb-bundle-diet-docker',
    articleCategory: 'architecture-devops',
  },
]

export async function WorkfolioHeroSection({ locale, bentoSlot }: { locale: SupportedLocale; bentoSlot: ReactNode }) {
  const [t, tFooter] = await Promise.all([
    getTranslations({ locale, namespace: 'Hero' }),
    getTranslations({ locale, namespace: 'Footer' }),
  ])

  return (
    <section id="about" className="scroll-mt-20 space-y-16 pt-4 sm:space-y-24 sm:pt-8">
      {/* Asymmetric 2-Column Editorial Hero + Live System Bento Card */}
      <div className="grid gap-10 lg:grid-cols-[1.2fr_0.95fr] lg:items-start lg:gap-12">
        {/* Left Column: Statement Hero */}
        <div className="space-y-6">
          {/* Quiet availability status strip */}
          <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span aria-hidden="true" className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            <span className="font-mono text-[11px] sm:text-xs">{t('statusLine')}</span>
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

        {/* Right Column: Live System Bento Card (Composed via FSD Widget Slot) */}
        <div className="lg:pt-1">{bentoSlot}</div>
      </div>

      {/* 01 / CAPABILITIES — Border-Diet Hairline Skills Table */}
      <div className="space-y-6">
        <EditorialSectionHeader
          indexLabel={t('capabilitiesIndex')}
          title={t('capabilitiesTitle')}
          description={t('capabilitiesSubtitle')}
        />

        <HairlineList>
          {AUTHOR_SKILL_GROUPS.map((group) => (
            <HairlineRow
              key={group.id}
              className="grid gap-1.5 py-4 sm:grid-cols-[12rem_1fr] sm:items-baseline sm:gap-8"
            >
              <span className="font-mono text-xs uppercase tracking-[0.1em] text-muted-foreground">
                {pickLocalized(group.label, locale)}
              </span>
              <span className="text-sm leading-relaxed text-foreground">{group.skills.join(' · ')}</span>
            </HairlineRow>
          ))}
        </HairlineList>
      </div>
    </section>
  )
}

export async function WorkfolioProjectsSection({ locale }: { locale: SupportedLocale }) {
  const t = await getTranslations({ locale, namespace: 'Projects' })

  const flagship = CASE_STUDY_CONFIGS.find((item) => item.isFlagship) ?? CASE_STUDY_CONFIGS[0]
  const archiveItems = CASE_STUDY_CONFIGS.filter((item) => item.id !== flagship?.id)

  return (
    <section id="projects" className="scroll-mt-20 space-y-8">
      <EditorialSectionHeader indexLabel={t('indexLabel')} title={t('title')} description={t('subtitle')} />

      {/* 1 Flagship Wide Architecture Showcase */}
      {flagship ? (
        <div className="rounded-2xl border border-border/80 bg-surface-subtle/55 p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
            <span className="font-medium uppercase tracking-[0.12em] text-brand-accent">{t('flagshipBadge')}</span>
            <span className="text-muted-foreground">{t(`items.${flagship.id}.metrics`)}</span>
          </div>

          <h3 className="mt-3 max-w-3xl text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {t(`items.${flagship.id}.title`)}
          </h3>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
            {t(`items.${flagship.id}.subtitle`)}
          </p>

          <div className="mt-5 flex flex-col justify-between gap-4 border-t border-border/60 pt-4 sm:flex-row sm:items-center">
            <p className="font-mono text-[11px] text-muted-foreground">{flagship.tags.join(' · ')}</p>
            <CaseStudyReadButton
              category={flagship.articleCategory}
              slug={flagship.articleSlug}
              readUnlockedLabel={t('readUnlocked')}
              readLockedLabel={t('readLocked')}
              compact
            />
          </div>
        </div>
      ) : null}

      {/* Editorial Work Archive (Hairline List) */}
      <HairlineList>
        {archiveItems.map((item) => (
          <CaseStudyArchiveRow
            key={item.id}
            category={item.articleCategory}
            slug={item.articleSlug}
            title={t(`items.${item.id}.title`)}
            subtitle={t(`items.${item.id}.subtitle`)}
            metrics={t(`items.${item.id}.metrics`)}
            tags={item.tags}
          />
        ))}
      </HairlineList>
    </section>
  )
}

function ExperienceTimelineRow({
  item,
  locale,
  projectsLabel,
  impactLabel,
}: {
  item: CommercialExperienceItem
  locale: SupportedLocale
  projectsLabel: string
  impactLabel: string
}) {
  const highlights = item.highlights[locale] ?? item.highlights.en

  return (
    <div className="grid gap-4 py-7 md:grid-cols-[12rem_1fr] md:gap-8">
      {/* Left Column: Monospace Period & Domain */}
      <div className="space-y-1">
        <div className="font-mono text-xs font-medium text-foreground">{pickLocalized(item.period, locale)}</div>
        <div className="font-mono text-[11px] text-muted-foreground">{pickLocalized(item.domain, locale)}</div>
      </div>

      {/* Right Column: Company, Role, Em-Dash Highlights, Impact Outcome & Stack Line */}
      <div className="space-y-3">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">{item.company}</h3>
          <p className="text-xs font-medium text-brand-accent sm:text-[13px]">
            {pickLocalized(item.engagement, locale)}
          </p>
          {item.projects.length > 0 ? (
            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              {projectsLabel}: {item.projects.join(' · ')}
            </p>
          ) : null}
        </div>

        <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {highlights.map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <span aria-hidden="true" className="select-none text-muted-foreground/55">
                —
              </span>
              <span className="text-foreground/85">{point}</span>
            </li>
          ))}
        </ul>

        {item.impactOutcome ? (
          <ExperienceImpactOutcome label={impactLabel} outcome={pickLocalized(item.impactOutcome, locale)} />
        ) : null}

        <p className="pt-1 font-mono text-[11px] text-muted-foreground">{item.technologies.join(' · ')}</p>
      </div>
    </div>
  )
}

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

      <CareerTimelineLoader items={timelineItems} labels={timelineLabels} />

      <div>
        <div className="divide-y divide-border/60 border-y border-border/60">
          {featuredRoles.map((role) => (
            <ExperienceTimelineRow
              key={role.id}
              item={role}
              locale={locale}
              projectsLabel={t('projectsLabel')}
              impactLabel={t('impactLabel')}
            />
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
              />
            ))}
          </EarlierRolesDisclosure>
        ) : null}
      </div>

      {/* Compact 3-Column Hairline Footnote: Education, Spoken Languages & Certifications Pointer */}
      <div className="grid gap-6 pt-2 sm:grid-cols-3">
        <div className="space-y-1">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('educationHeading')}
          </p>
          <p className="text-sm font-medium text-foreground">
            {pickLocalized(AUTHOR_PROFILE.education.degree, locale)}
          </p>
          <p className="text-xs text-muted-foreground">{pickLocalized(AUTHOR_PROFILE.education.institution, locale)}</p>
        </div>

        <div className="space-y-1">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('languagesHeading')}
          </p>
          <p className="text-sm font-medium text-foreground">{pickLocalized(AUTHOR_PROFILE.spokenLanguages, locale)}</p>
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
    </section>
  )
}

export async function WorkfolioEndorsementsSection({ locale }: { locale: SupportedLocale }) {
  const t = await getTranslations({ locale, namespace: 'Endorsements' })
  const featuredRecommendations = AUTHOR_RECOMMENDATIONS.filter((rec) => rec.featured)
  const additionalRecommendations = AUTHOR_RECOMMENDATIONS.filter((rec) => !rec.featured)

  return (
    <section id="endorsements" className="scroll-mt-20 space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <EditorialSectionHeader indexLabel={t('indexLabel')} title={t('title')} description={t('subtitle')} />
        <TrackedRecommendationLink
          href={AUTHOR_PROFILE.contacts.linkedinRecommendationsUrl}
          label={t('verifyAllOnLinkedIn')}
          source="home_endorsements"
        />
      </div>

      {/* 3 Flagship Endorsements (Executive / CTO + QA Lead + IT PM) */}
      <div className="grid gap-4 lg:grid-cols-3">
        {featuredRecommendations.map((rec) => (
          <article
            key={rec.id}
            className="flex flex-col justify-between gap-4 rounded-xl border border-border/75 bg-surface-subtle/45 p-5"
          >
            <div className="space-y-2.5">
              {locale !== 'en' ? (
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t('originalBadge')}
                </p>
              ) : null}
              <RecommendationQuoteBody quote={rec.quote} readMoreLabel={t('readMore')} readLessLabel={t('readLess')} />
            </div>

            <footer className="space-y-0.5 border-t border-border/55 pt-3">
              <p className="text-sm font-semibold tracking-tight text-foreground">{rec.authorName}</p>
              <p className="text-xs leading-snug text-muted-foreground">{rec.authorRole}</p>
              <p className="pt-0.5 font-mono text-[11px] text-brand-accent">
                {t(`relationships.${rec.relationship}`)}
                <span className="mx-1.5 text-border">·</span>
                <span className="text-muted-foreground">{pickLocalized(rec.dateLabel, locale)}</span>
              </p>
            </footer>
          </article>
        ))}
      </div>

      {/* Remaining 5 Recommendations Collapsed Cleanly */}
      {additionalRecommendations.length > 0 ? (
        <MoreRecommendationsDisclosure
          showLabel={t('showMore', {
            count: additionalRecommendations.length,
            total: AUTHOR_RECOMMENDATIONS.length,
          })}
          hideLabel={t('hideMore')}
        >
          {additionalRecommendations.map((rec) => (
            <article key={rec.id} className="grid gap-4 py-6 md:grid-cols-[15rem_1fr] md:gap-8">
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
        </MoreRecommendationsDisclosure>
      ) : null}
    </section>
  )
}
