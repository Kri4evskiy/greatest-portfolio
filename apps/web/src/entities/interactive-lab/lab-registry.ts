import type { SupportedLocale } from '@repo/shared-schemas'

export type LabTier = 'client-island' | 'live-backend'
export type LabWave = 1 | 2
export type LabStatus = 'preview' | 'live'
export type LabBackendCapability = 'redisCache' | 'rateLimiter'

export type LocalizedLabCopy = Readonly<Record<SupportedLocale, string>>

export interface LabDefinition {
  readonly slug: string
  readonly tier: LabTier
  readonly wave: LabWave
  readonly status: LabStatus
  readonly title: LocalizedLabCopy
  readonly summary: LocalizedLabCopy
  readonly techStack: readonly string[]
  readonly relatedArticlePaths: readonly string[]
  readonly backendCapabilities?: readonly LabBackendCapability[]
}

export const LAB_REGISTRY: readonly LabDefinition[] = [
  {
    slug: 'xyflow-architecture',
    tier: 'client-island',
    wave: 1,
    status: 'preview',
    title: {
      en: 'XYFlow Interactive Node Builder',
      ru: 'XYFlow Интерактивный нодовый конструктор',
      uk: 'XYFlow Інтерактивний нодовий конструктор',
    },
    summary: {
      en: 'Interactive @xyflow/react canvas exploring Controlled vs Uncontrolled state, drag-and-drop architecture presets, cycle validation, and JSON export.',
      ru: 'Интерактивный канвас @xyflow/react: Controlled vs Uncontrolled режимы, drag-and-drop пресеты архитектуры, валидация циклов и экспорт JSON.',
      uk: 'Інтерактивний канвас @xyflow/react: Controlled vs Uncontrolled режими, drag-and-drop пресети архітектури, валідація циклів та експорт JSON.',
    },
    techStack: ['@xyflow/react', 'React 19', 'TypeScript 7'],
    relatedArticlePaths: [
      'technologies/xyflow/react-flow-controlled-vs-uncontrolled-guide',
      'this-project/monorepo-docker/pnpm-turborepo-tsconfig-biome',
      'this-project/frontend-architecture/edge-web-crypto-jwt-proxy',
    ],
  },
  {
    slug: 'redis-playground',
    tier: 'live-backend',
    wave: 1,
    status: 'preview',
    title: {
      en: 'Redis Rate Limiter, Cache-Aside & Batch Benchmark',
      ru: 'Redis Rate Limiter, Cache-Aside и Batch-бенчмарк',
      uk: 'Redis Rate Limiter, Cache-Aside та Batch-бенчмарк',
    },
    summary: {
      en: 'Live NestJS + Upstash Redis sandbox: burst requests (Cache MISS -> HIT, real 429) and controlled 5 000-event batch throughput benchmark.',
      ru: 'Живая песочница NestJS + Upstash Redis: burst-запросы (Cache MISS -> HIT, реальный 429) и контролируемый батч-бенчмарк на 5 000 событий.',
      uk: 'Жива пісочниця NestJS + Upstash Redis: burst-запити (Cache MISS -> HIT, реальний 429) та контрольований батч-бенчмарк на 5 000 подій.',
    },
    techStack: ['Upstash Redis', 'NestJS 12', 'Lua', 'Server-Timing'],
    relatedArticlePaths: [
      'this-project/backend-architecture/redis-rate-limiting-cache-and-session-revocation',
      'architecture-devops/caching/caching-strategies-and-redis-patterns',
      'this-project/security/production-security-hardening-csp-helmet-throttler',
    ],
    backendCapabilities: ['redisCache', 'rateLimiter'],
  },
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
