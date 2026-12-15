import type { SupportedLocale } from '@repo/shared-schemas'
import { HIGH_LOAD_STOREFRONT_LAB } from './catalog/high-load-storefront'
import { REACT_COMPILER_LAB } from './catalog/react-compiler'
import { REDIS_PLAYGROUND_LAB } from './catalog/redis-playground'
import { RWA_ONCHAIN_EXPLORER_LAB } from './catalog/rwa-onchain-explorer'
import { XYFLOW_ARCHITECTURE_LAB } from './catalog/xyflow-architecture'
import type { LabDefinition, LocalizedLabCopy } from './lab-types'

export type {
  LabBackendCapability,
  LabDefinition,
  LabGuideContent,
  LabStatus,
  LabTier,
  LabWave,
  LocalizedLabCopy,
} from './lab-types'

export const LAB_REGISTRY: readonly LabDefinition[] = [
  XYFLOW_ARCHITECTURE_LAB,
  REDIS_PLAYGROUND_LAB,
  HIGH_LOAD_STOREFRONT_LAB,
  RWA_ONCHAIN_EXPLORER_LAB,
  REACT_COMPILER_LAB,
] as const

const SAFE_ARTICLE_ROUTE_PATH_REGEX = /^[a-z0-9-]+(?:\/[a-z0-9-]+)+$/

export function getAllLabs(): readonly LabDefinition[] {
  return LAB_REGISTRY
}

export function getLabBySlug(slug: string): LabDefinition | undefined {
  return LAB_REGISTRY.find((lab) => lab.slug === slug)
}

export function getLabsForArticle(articleRoutePath: string): readonly LabDefinition[] {
  const normalized = articleRoutePath.replace(/^\/+|\/+$/g, '')
  if (!normalized) {
    return []
  }
  return LAB_REGISTRY.filter((lab) => lab.relatedArticlePaths.includes(normalized))
}

/**
 * Validates the `?from=<routePath>` query param passed from Knowledge Base articles to `/lab/[slug]`.
 * Prevents open redirects, path traversal (`..`), and arbitrary strings.
 */
export function normalizeLabBackArticlePath(rawFrom: string | string[] | undefined): string | null {
  const candidate = Array.isArray(rawFrom) ? rawFrom[0] : rawFrom
  if (!candidate) {
    return null
  }
  const normalized = candidate.trim().replace(/^\/+|\/+$/g, '')
  return SAFE_ARTICLE_ROUTE_PATH_REGEX.test(normalized) ? normalized : null
}

export function pickLabCopy(copy: LocalizedLabCopy, locale: SupportedLocale): string {
  return copy[locale] ?? copy.en
}
