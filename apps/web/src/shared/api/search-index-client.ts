import { type KnowledgeSearchPayload, KnowledgeSearchPayloadSchema, type SupportedLocale } from '@repo/shared-schemas'

export type { KnowledgeSearchPayload }

const EMPTY_PAYLOAD: KnowledgeSearchPayload = {
  items: [],
  topTags: [],
}

type SearchIndexCacheKey = `${SupportedLocale}:${'auth' | 'guest'}`

const resolvedCache = new Map<SearchIndexCacheKey, KnowledgeSearchPayload>()
const inflightCache = new Map<SearchIndexCacheKey, Promise<KnowledgeSearchPayload>>()

function buildCacheKey(locale: SupportedLocale, isUnlocked: boolean): SearchIndexCacheKey {
  return `${locale}:${isUnlocked ? 'auth' : 'guest'}`
}

export function getCachedKnowledgeSearchIndex(
  locale: SupportedLocale,
  isUnlocked = false,
): KnowledgeSearchPayload | null {
  return resolvedCache.get(buildCacheKey(locale, isUnlocked)) ?? null
}

export function loadKnowledgeSearchIndex(locale: SupportedLocale, isUnlocked = false): Promise<KnowledgeSearchPayload> {
  const cacheKey = buildCacheKey(locale, isUnlocked)
  const existingResolved = resolvedCache.get(cacheKey)
  if (existingResolved) {
    return Promise.resolve(existingResolved)
  }

  const existingInflight = inflightCache.get(cacheKey)
  if (existingInflight) {
    return existingInflight
  }

  const requestPromise = fetch(`/search-index/${locale}`, {
    method: 'GET',
    credentials: 'same-origin',
  })
    .then(async (res): Promise<KnowledgeSearchPayload> => {
      if (!res.ok) {
        if (process.env.NODE_ENV !== 'production') {
          console.error(`[search-index-client] Failed to load /search-index/${locale}: HTTP ${res.status}`)
        }
        return EMPTY_PAYLOAD
      }

      const rawJson: unknown = await res.json()
      const parsed = KnowledgeSearchPayloadSchema.safeParse(rawJson)
      if (!parsed.success) {
        if (process.env.NODE_ENV !== 'production') {
          console.error(
            `[search-index-client] Invalid /search-index/${locale} payload (schema mismatch):`,
            parsed.error.issues,
          )
        }
        return EMPTY_PAYLOAD
      }

      const payload: KnowledgeSearchPayload = parsed.data
      resolvedCache.set(cacheKey, payload)
      return payload
    })
    .catch((error: unknown): KnowledgeSearchPayload => {
      if (process.env.NODE_ENV !== 'production') {
        console.error(`[search-index-client] Network error loading /search-index/${locale}:`, error)
      }
      return EMPTY_PAYLOAD
    })
    .finally(() => {
      inflightCache.delete(cacheKey)
    })

  inflightCache.set(cacheKey, requestPromise)
  return requestPromise
}

export function prefetchKnowledgeSearchIndex(locale: SupportedLocale, isUnlocked = false): void {
  if (typeof window === 'undefined') return
  void loadKnowledgeSearchIndex(locale, isUnlocked)
}
