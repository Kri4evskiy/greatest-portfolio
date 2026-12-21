// @vitest-environment node
import { SUPPORTED_LOCALES } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import { DEFAULT_TRENDING_SLUGS, getAllKnowledgeFrontmatters } from '../index'

describe('DEFAULT_TRENDING_SLUGS (P2-2 Zero broken Home links)', () => {
  it('resolves every fallback slug in every supported locale', () => {
    expect(DEFAULT_TRENDING_SLUGS.length).toBeGreaterThanOrEqual(3)

    for (const locale of SUPPORTED_LOCALES) {
      const slugs = new Set(getAllKnowledgeFrontmatters(locale).map((item) => item.slug))
      for (const fallbackSlug of DEFAULT_TRENDING_SLUGS) {
        expect(slugs.has(fallbackSlug), `Missing slug "${fallbackSlug}" in locale "${locale}"`).toBe(true)
      }
    }
  })
})
