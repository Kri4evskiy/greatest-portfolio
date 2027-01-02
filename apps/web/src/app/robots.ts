import { LOCALE_METADATA, SUPPORTED_LOCALES } from '@repo/shared-schemas'
import type { MetadataRoute } from 'next'
import { resolvePublicSiteUrl } from '@/shared/config/env'
import { PROTECTED_ROUTE_PREFIXES } from '@/shared/routes/app-routes'

export const dynamic = 'force-static'

function buildProtectedRouteDisallowRules(): string[] {
  const rules: string[] = []

  for (const locale of SUPPORTED_LOCALES) {
    const prefix = LOCALE_METADATA[locale].urlPrefix
    for (const protectedRoute of PROTECTED_ROUTE_PREFIXES) {
      rules.push(`${prefix}${protectedRoute}`)
      rules.push(`${prefix}${protectedRoute}/`)
    }
  }

  return rules
}

export default function robots(): MetadataRoute.Robots {
  const siteUrl = resolvePublicSiteUrl()

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/api/capabilities'],
        disallow: ['/api/', '/search-index/', ...buildProtectedRouteDisallowRules()],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  }
}
