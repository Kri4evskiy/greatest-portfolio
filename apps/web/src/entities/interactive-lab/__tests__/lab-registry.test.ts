// @vitest-environment node
import { SUPPORTED_LOCALES } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import { getArticleByPathSegments } from '@/entities/knowledge-content'
import { APP_ROUTES, buildLabPath, isProtectedRoutePath, normalizeAuthRedirectPath } from '@/shared/routes/app-routes'
import { getAllLabs, getLabBySlug, getLabsForArticle, LAB_REGISTRY, normalizeLabBackArticlePath } from '../lab-registry'

describe('LAB_REGISTRY & KB <-> Lab integrity', () => {
  it('contains unique slugs and resolves every relatedArticlePath to a real MDX article in all locales', () => {
    const labs = getAllLabs()
    expect(labs.length).toBeGreaterThan(0)

    const slugs = new Set<string>()
    for (const lab of labs) {
      expect(slugs.has(lab.slug)).toBe(false)
      slugs.add(lab.slug)

      for (const routePath of lab.relatedArticlePaths) {
        const segments = routePath.split('/')
        for (const locale of SUPPORTED_LOCALES) {
          const article = getArticleByPathSegments(segments, locale)
          expect(
            article,
            `Missing MDX article "${routePath}" for locale "${locale}" referenced by lab "${lab.slug}"`,
          ).not.toBeNull()
        }
      }
    }
  })

  it('links Knowledge Base articles back to matching labs via getLabsForArticle()', () => {
    const xyflowLabs = getLabsForArticle('technologies/xyflow/react-flow-controlled-vs-uncontrolled-guide')
    expect(xyflowLabs.map((l) => l.slug)).toEqual(['xyflow-architecture'])

    const redisLabs = getLabsForArticle(
      '/this-project/backend-architecture/redis-rate-limiting-cache-and-session-revocation/',
    )
    expect(redisLabs.map((l) => l.slug)).toEqual(['redis-playground'])

    const highLoadLabs = getLabsForArticle('technologies/high-load-storefront/high-load-storefront-architecture-guide')
    expect(highLoadLabs.map((l) => l.slug)).toEqual(['redis-playground', 'high-load-storefront'])

    expect(getLabsForArticle('non-existent/article')).toEqual([])
    expect(getLabBySlug('xyflow-architecture')?.tier).toBe('client-island')
    expect(getLabBySlug('redis-playground')?.tier).toBe('live-backend')
    expect(getLabBySlug('high-load-storefront')?.tier).toBe('live-backend')
    expect(getLabBySlug('unknown-lab')).toBeUndefined()
  })

  it('builds safe lab URLs and sanitizes ?from= back-article query params', () => {
    expect(buildLabPath()).toBe(APP_ROUTES.lab)
    expect(buildLabPath('xyflow-architecture')).toBe('/lab/xyflow-architecture')
    expect(buildLabPath('xyflow-architecture', 'technologies/xyflow/react-flow-controlled-vs-uncontrolled-guide')).toBe(
      '/lab/xyflow-architecture?from=technologies%2Fxyflow%2Freact-flow-controlled-vs-uncontrolled-guide',
    )

    expect(normalizeLabBackArticlePath('technologies/xyflow/react-flow-controlled-vs-uncontrolled-guide')).toBe(
      'technologies/xyflow/react-flow-controlled-vs-uncontrolled-guide',
    )
    expect(normalizeLabBackArticlePath('//evil.com/phish')).toBeNull()
    expect(normalizeLabBackArticlePath('../etc/passwd')).toBeNull()
    expect(normalizeLabBackArticlePath('single-segment')).toBeNull()
    expect(normalizeLabBackArticlePath(undefined)).toBeNull()
  })

  it('protects /lab and /lab/* behind Edge Auth and allows safe post-auth redirects', () => {
    expect(isProtectedRoutePath('/lab')).toBe(true)
    expect(isProtectedRoutePath('/lab/xyflow-architecture')).toBe(true)
    expect(isProtectedRoutePath('/ru/lab/redis-playground')).toBe(true)
    expect(isProtectedRoutePath('/ua/lab')).toBe(true)

    expect(normalizeAuthRedirectPath('/ua/lab/xyflow-architecture')).toBe('/lab/xyflow-architecture')
    expect(normalizeAuthRedirectPath('/ru/lab')).toBe('/lab')
    expect(LAB_REGISTRY.length).toBeGreaterThanOrEqual(2)
  })
})
