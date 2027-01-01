import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from '@repo/shared-schemas'
import type { MetadataRoute } from 'next'
import { buildLanguageAlternatesMap, buildLocalizedUrl } from '@/shared/lib/seo'
import { APP_ROUTES } from '@/shared/routes/app-routes'

export const dynamic = 'force-static'

const LAST_MODIFIED = new Date('2026-12-29T00:00:00.000Z')

/**
 * Only emit strictly public routes (`/`, `/architecture`, `/cv`, and `/privacy`) across all locales so search engines
 * never encounter 307 Edge Auth redirects on `/knowledge-base/**` or `/system-status`.
 */
const PUBLIC_SITEMAP_ROUTES: ReadonlyArray<{
  pathname: string
  changeFrequency: 'weekly' | 'monthly'
  priority: number
}> = [
  {
    pathname: APP_ROUTES.home,
    changeFrequency: 'weekly',
    priority: 1.0,
  },
  {
    pathname: APP_ROUTES.architecture,
    changeFrequency: 'weekly',
    priority: 0.9,
  },
  {
    pathname: APP_ROUTES.cv,
    changeFrequency: 'monthly',
    priority: 0.9,
  },
  {
    pathname: APP_ROUTES.privacy,
    changeFrequency: 'monthly',
    priority: 0.4,
  },
]

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = []

  for (const route of PUBLIC_SITEMAP_ROUTES) {
    const languages = buildLanguageAlternatesMap(route.pathname)

    for (const locale of SUPPORTED_LOCALES) {
      entries.push({
        url: buildLocalizedUrl(route.pathname, locale),
        lastModified: LAST_MODIFIED,
        changeFrequency: route.changeFrequency,
        priority: locale === DEFAULT_LOCALE ? route.priority : Number((route.priority * 0.95).toFixed(2)),
        alternates: {
          languages,
        },
      })
    }
  }

  return entries
}
