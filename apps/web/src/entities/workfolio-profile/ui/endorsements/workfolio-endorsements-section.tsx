import type { SupportedLocale } from '@repo/shared-schemas'
import { EditorialSectionHeader } from '@repo/ui'
import { getTranslations } from 'next-intl/server'
import { ScrollReveal } from '@/shared/ui/scroll-reveal'
import { AUTHOR_PROFILE, AUTHOR_RECOMMENDATIONS, pickLocalized } from '../../author-profile'
import { EndorsementsCarousel, type RecommendationCarouselItem } from './endorsements-carousel'
import { TrackedRecommendationLink } from './endorsements-islands'

export async function WorkfolioEndorsementsSection({ locale }: { locale: SupportedLocale }) {
  const t = await getTranslations({ locale, namespace: 'Endorsements' })

  const carouselItems: RecommendationCarouselItem[] = AUTHOR_RECOMMENDATIONS.map((rec) => ({
    id: rec.id,
    authorName: rec.authorName,
    authorRole: rec.authorRole,
    relationshipLabel: t(`relationships.${rec.relationship}`),
    dateLabel: pickLocalized(rec.dateLabel, locale),
    avatarPath: rec.avatarPath,
    quote: rec.quote,
  }))

  return (
    <section id="endorsements" className="scroll-mt-20 space-y-8">
      <EditorialSectionHeader
        indexLabel={t('indexLabel')}
        title={t('title')}
        description={t('subtitle')}
        action={
          <TrackedRecommendationLink
            href={AUTHOR_PROFILE.contacts.linkedinRecommendationsUrl}
            label={t('verifyAllOnLinkedIn')}
            source="home_endorsements"
          />
        }
      />

      <ScrollReveal>
        <EndorsementsCarousel
          items={carouselItems}
          showOriginalBadge={locale !== 'en'}
          linkedinAllUrl={AUTHOR_PROFILE.contacts.linkedinRecommendationsUrl}
          labels={{
            carouselAria: t('carouselAria'),
            prevSlide: t('prevSlide'),
            nextSlide: t('nextSlide'),
            goToSlideLabels: AUTHOR_RECOMMENDATIONS.map((_, index) => t('goToSlide', { index: index + 1 })),
            dragHint: t('dragHint'),
            originalBadge: t('originalBadge'),
            readMore: t('readMore'),
            verifyAllOnLinkedIn: t('verifyAllOnLinkedIn'),
            closeDialog: t('closeDialog'),
          }}
        />
      </ScrollReveal>
    </section>
  )
}
