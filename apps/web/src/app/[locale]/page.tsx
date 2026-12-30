import { DEFAULT_LOCALE, SupportedLocaleEnum, TECH_RADAR_COUNT } from '@repo/shared-schemas'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { AUTHOR_PROFILE, AUTHOR_SKILL_GROUPS, pickLocalized } from '@/entities/workfolio-profile/author-profile'
import { WorkfolioEndorsementsSection } from '@/entities/workfolio-profile/ui/endorsements/workfolio-endorsements-section'
import { WorkfolioExperienceSection } from '@/entities/workfolio-profile/ui/experience/workfolio-experience-section'
import { WorkfolioHeroSection } from '@/entities/workfolio-profile/ui/hero/workfolio-hero-section'
import { WorkfolioClosingCta } from '@/entities/workfolio-profile/ui/shared/workfolio-closing-cta'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'
import { buildProfilePageJsonLd } from '@/shared/lib/seo'

export default async function WorkfolioHomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const [tMeta, tHero, messages] = await Promise.all([
    getTranslations({ locale: resolvedLocale, namespace: 'Metadata' }),
    getTranslations({ locale: resolvedLocale, namespace: 'Hero' }),
    getMessages({ locale: resolvedLocale }),
  ])
  const homeClientMessages = pickIntlMessages(messages, ['Hero'])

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
          <WorkfolioHeroSection locale={resolvedLocale} />
          <WorkfolioExperienceSection locale={resolvedLocale} />
          <WorkfolioEndorsementsSection locale={resolvedLocale} />
          <WorkfolioClosingCta
            eyebrow={tHero('closing.eyebrow')}
            title={tHero('closing.title')}
            description={tHero('closing.description', { count: TECH_RADAR_COUNT })}
            unlockCta={tHero('closing.unlockCta')}
            openKbCta={tHero('closing.openKbCta')}
            architectureCta={tHero('closing.architectureCta', { count: TECH_RADAR_COUNT })}
            cvCta={tHero('closing.cvCta')}
          />
        </div>
      </NextIntlClientProvider>
    </>
  )
}
