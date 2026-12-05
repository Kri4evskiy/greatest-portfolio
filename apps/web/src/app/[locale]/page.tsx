import { DEFAULT_LOCALE, SupportedLocaleEnum } from '@repo/shared-schemas'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { getAllKnowledgeFrontmatters } from '@/entities/knowledge-content'
import { AUTHOR_PROFILE, AUTHOR_SKILL_GROUPS, pickLocalized } from '@/entities/workfolio-profile/author-profile'
import { WorkfolioClosingCta } from '@/entities/workfolio-profile/workfolio-client-islands'
import { WorkfolioExperienceSection, WorkfolioHeroSection } from '@/entities/workfolio-profile/workfolio-sections'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'
import { buildProfilePageJsonLd } from '@/shared/lib/seo'
import { type BentoArticleProjection, LiveSystemBentoCard } from '@/widgets/hero-bento/live-system-bento-card'

const DEFAULT_TRENDING_SLUGS: readonly string[] = [
  'this-project--knowledge-engine--server-mdx-ast-dual-theme-shiki',
  'this-project--backend-architecture--redis-rate-limiting-cache-and-session-revocation',
  'this-project--observability--sentry-posthog-telegram-production-monitoring',
]

export default async function WorkfolioHomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const [tMeta, tHeader, tHero, messages] = await Promise.all([
    getTranslations({ locale: resolvedLocale, namespace: 'Metadata' }),
    getTranslations({ locale: resolvedLocale, namespace: 'Header' }),
    getTranslations({ locale: resolvedLocale, namespace: 'Hero' }),
    getMessages({ locale: resolvedLocale }),
  ])
  const homeClientMessages = pickIntlMessages(messages, ['Hero'])

  // Project only lightweight metadata on the server so inactive locale dictionaries and MDX AST never enter client JS
  const frontmatters = getAllKnowledgeFrontmatters(resolvedLocale)

  const articleMap: Record<string, BentoArticleProjection> = {}
  for (const note of frontmatters) {
    articleMap[note.slug] = {
      slug: note.slug,
      routePath: note.routePath,
      title: note.sidebarLabel || note.title,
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
        <div className="mx-auto max-w-6xl space-y-20 px-4 py-8 sm:space-y-24 sm:px-6 sm:py-12">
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
          <WorkfolioExperienceSection locale={resolvedLocale} />
          <WorkfolioClosingCta
            eyebrow={tHero('closing.eyebrow')}
            title={tHero('closing.title')}
            description={tHero('closing.description')}
            unlockCta={tHero('closing.unlockCta')}
            openKbCta={tHero('closing.openKbCta')}
            architectureCta={tHero('closing.architectureCta')}
            cvCta={tHero('closing.cvCta')}
          />
        </div>
      </NextIntlClientProvider>
    </>
  )
}
