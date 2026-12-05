import { DEFAULT_LOCALE, getTechRadarItems, SupportedLocaleEnum } from '@repo/shared-schemas'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { getLocalizedRoadmapItems } from '@/entities/engineering-roadmap/engineering-roadmap'
import { EngineeringRoadmapBoard } from '@/entities/engineering-roadmap/engineering-roadmap-board'
import { TechRadarTable } from '@/entities/engineering-roadmap/tech-radar-table'
import { getAllKnowledgeFrontmatters } from '@/entities/knowledge-content'
import { AUTHOR_PROFILE, AUTHOR_SKILL_GROUPS, pickLocalized } from '@/entities/workfolio-profile/author-profile'
import {
  WorkfolioExperienceSection,
  WorkfolioHeroSection,
  WorkfolioProjectsSection,
} from '@/entities/workfolio-profile/workfolio-sections'
import { isPublicKnowledgeBasePath } from '@/shared/i18n/app-routes'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'
import { buildProfilePageJsonLd } from '@/shared/lib/seo'
import { type BentoArticleProjection, LiveSystemBentoCard } from '@/widgets/hero-bento/live-system-bento-card'
import { PageSectionNavigator } from '@/widgets/section-nav/page-section-navigator'

const DEFAULT_TRENDING_SLUGS: readonly string[] = [
  'this-project--knowledge-engine--server-mdx-ast-dual-theme-shiki',
  'this-project--backend-architecture--redis-rate-limiting-cache-and-session-revocation',
  'this-project--observability--sentry-posthog-telegram-production-monitoring',
]

export default async function WorkfolioHomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const [tMeta, tHeader, messages] = await Promise.all([
    getTranslations({ locale: resolvedLocale, namespace: 'Metadata' }),
    getTranslations({ locale: resolvedLocale, namespace: 'Header' }),
    getMessages({ locale: resolvedLocale }),
  ])
  const homeClientMessages = pickIntlMessages(messages, ['Hero', 'TechRadar', 'Roadmap'])

  // Project only lightweight metadata on the server so inactive locale dictionaries and MDX AST never enter client JS
  const techRadarItems = getTechRadarItems(resolvedLocale)
  const roadmapItems = getLocalizedRoadmapItems(resolvedLocale)
  const frontmatters = getAllKnowledgeFrontmatters(resolvedLocale)

  const articleMap: Record<string, BentoArticleProjection> = {}
  for (const note of frontmatters) {
    articleMap[note.slug] = {
      slug: note.slug,
      routePath: note.routePath,
      title: note.sidebarLabel || note.title,
      isPublic: isPublicKnowledgeBasePath(`/knowledge-base/${note.routePath}`),
    }
  }

  const defaultTrending: BentoArticleProjection[] = []
  for (const slug of DEFAULT_TRENDING_SLUGS) {
    const found = articleMap[slug]
    if (found) {
      defaultTrending.push(found)
    }
  }
  if (defaultTrending.length < 3) {
    for (const note of frontmatters) {
      if (note.category === 'this-project' && !defaultTrending.some((item) => item.slug === note.slug)) {
        const mapped = articleMap[note.slug]
        if (mapped) {
          defaultTrending.push(mapped)
        }
      }
      if (defaultTrending.length === 3) break
    }
  }

  const profileJsonLd = buildProfilePageJsonLd({
    locale: resolvedLocale,
    pathname: '/',
    fullName: pickLocalized(AUTHOR_PROFILE.fullName, resolvedLocale),
    roleTitle: pickLocalized(AUTHOR_PROFILE.roleTitle, resolvedLocale),
    description: tMeta('description'),
    sameAs: [
      AUTHOR_PROFILE.contacts.githubUrl,
      AUTHOR_PROFILE.contacts.linkedinUrl,
      AUTHOR_PROFILE.contacts.telegramUrl,
    ],
    knowsAbout: AUTHOR_SKILL_GROUPS.flatMap((group) => group.skills),
  })

  return (
    <>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: Server-serialized JSON-LD escaped against < script injection */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: profileJsonLd }} />
      <NextIntlClientProvider locale={resolvedLocale} messages={homeClientMessages}>
        <div className="mx-auto max-w-6xl space-y-20 px-4 py-8 sm:space-y-28 sm:px-6 sm:py-12 xl:pr-24 min-[1440px]:pr-6">
          <WorkfolioHeroSection
            locale={resolvedLocale}
            bentoSlot={
              <LiveSystemBentoCard
                locale={resolvedLocale}
                articleMap={articleMap}
                defaultTrending={defaultTrending}
                labSoonLabel={tHeader('routes.labSoonBadge')}
              />
            }
          />
          <WorkfolioProjectsSection locale={resolvedLocale} />
          <WorkfolioExperienceSection locale={resolvedLocale} />
          <TechRadarTable items={techRadarItems} />
          <EngineeringRoadmapBoard items={roadmapItems} />
        </div>
      </NextIntlClientProvider>
      <PageSectionNavigator />
    </>
  )
}
