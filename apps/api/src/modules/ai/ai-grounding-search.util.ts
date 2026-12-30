import {
  COMMERCIAL_EXPERIENCE,
  type CommercialExperienceItem,
  getTechRadarItems,
  type PublicGuideSummary,
  pickLocalized,
  type SupportedLocale,
  type TechRadarItem,
  THIS_PROJECT_PUBLIC_GUIDES,
} from '@repo/shared-schemas'
import MiniSearch, { type SearchResult } from 'minisearch'
import { AI_RETRIEVAL_LIMITS } from './ai.constants.js'

const TOKEN_SPLIT_REGEX = /[^\p{L}\p{N}]+/u

/**
 * Short 2-character tokens allowed into BM25 indexing/querying: ASCII technical abbreviations
 * (`ai`, `cv`, `d3`, `ui`, `qa`, `db`, `ts`, `js`, `eu`, `ip`, `s3`, `r2`, `k6`, `ci`, `cd`)
 * and Cyrillic `ии`. Excludes 2-letter prepositions/particles without maintaining a stopword dictionary.
 */
const SHORT_TECH_TOKEN_REGEX = /^(?:[a-z][a-z0-9]|ии)$/

/**
 * Field-weighted BM25/TF-IDF thresholds calibrated over the 45 public cards (`19 ADRs + 6 employers + 20 guides`):
 * - `primary` (3.5×) / `tags` (2.5×) matches clear `2.4` easily on concrete tech/company terms (`Redis`, `Superscript`).
 * - Body-only hits require both a higher BM25 score (`>= 4.2`) AND at least 25% query term coverage on long queries
 *   (`>= 5` tokens), rejecting off-topic sentences that incidentally share 1 generic word (e.g. "Leonardo da Vinci
 *   built projects with engineering success").
 */
const BM25_FIELD_BOOSTS = { primary: 3.5, tags: 2.5, body: 1 } as const
const MIN_BM25_CONTEXT_SCORE = 1.6
const MIN_BM25_FALLBACK_PRIMARY_SCORE = 2.4
const MIN_BM25_FALLBACK_BODY_SCORE = 4.2
const MIN_LONG_QUERY_WORD_COUNT = 5
const MIN_LONG_QUERY_TERM_COVERAGE = 0.25

/**
 * Compact technical cross-lingual aliases so RU/UK queries match English-only `THIS_PROJECT_PUBLIC_GUIDES`
 * metadata (ADRs and Commercial Experience are already localized in EN/UK/RU).
 * Deliberately contains ONLY concrete technical subsystems — never generic words like "project" or "engineer".
 */
const CROSS_LINGUAL_TECH_ALIASES: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['безопасн', ['security', 'csp', 'csrf', 'helmet', 'owasp']],
  ['безпек', ['security', 'csp', 'csrf', 'helmet', 'owasp']],
  ['защит', ['security', 'turnstile', 'quota', 'csrf']],
  ['захист', ['security', 'turnstile', 'quota', 'csrf']],
  ['авториз', ['auth', 'jwt', 'scrypt', 'otp', 'oauth', 'refresh']],
  ['аутентиф', ['auth', 'jwt', 'scrypt', 'otp', 'oauth', 'refresh']],
  ['логин', ['auth', 'jwt', 'oauth', 'otp']],
  ['логін', ['auth', 'jwt', 'oauth', 'otp']],
  ['сесс', ['auth', 'jwt', 'refresh', 'redis']],
  ['парол', ['auth', 'scrypt', 'otp']],
  ['кук', ['cookie', 'httponly', 'jwt', 'privacy']],
  ['приватн', ['privacy', 'gdpr', 'compliance', 'cookie']],
  ['конфиденц', ['privacy', 'gdpr', 'compliance']],
  ['конфіденц', ['privacy', 'gdpr', 'compliance']],
  ['капч', ['turnstile', 'security', 'ai-gateway']],
  ['спам', ['turnstile', 'rate-limiting', 'quota', 'redis']],
  ['впн', ['turnstile', 'quota', 'cookie', 'ai-gateway']],
  ['архитект', ['architecture', 'fsd', 'nestjs', 'monorepo', 'adr']],
  ['архітект', ['architecture', 'fsd', 'nestjs', 'monorepo', 'adr']],
  ['монореп', ['monorepo', 'turborepo', 'pnpm']],
  ['стек', ['nextjs', 'nestjs', 'prisma', 'redis', 'typescript']],
  ['технолог', ['nextjs', 'nestjs', 'prisma', 'redis', 'typescript']],
  ['фронтенд', ['nextjs', 'react', 'tailwind', 'storybook', 'fsd']],
  ['компонент', ['ui', 'storybook', 'tailwind', 'react']],
  ['бэкенд', ['nestjs', 'prisma', 'redis', 'telemetry']],
  ['бекенд', ['nestjs', 'prisma', 'redis', 'telemetry']],
  ['микросерв', ['telemetry', 'sse', 'nestjs', 'tcp']],
  ['мікросерв', ['telemetry', 'sse', 'nestjs', 'tcp']],
  ['постгрес', ['prisma', 'postgres', 'neon']],
  ['кэш', ['redis', 'cache', 'lua', 'jitter']],
  ['кеш', ['redis', 'cache', 'lua', 'jitter']],
  ['редис', ['redis', 'lua', 'cache', 'rate-limiting']],
  ['редіс', ['redis', 'lua', 'cache', 'rate-limiting']],
  ['лимит', ['rate-limiting', 'quota', 'lua', 'redis']],
  ['ліміт', ['rate-limiting', 'quota', 'lua', 'redis']],
  ['квот', ['quota', 'lua', 'redis', 'finops']],
  ['поиск', ['search', 'cmdk', 'minisearch']],
  ['пошук', ['search', 'cmdk', 'minisearch']],
  ['лаборатор', ['lab', 'xyflow', 'redis', 'storefront', 'rwa', 'react']],
  ['стенд', ['lab', 'xyflow', 'redis', 'storefront', 'rwa']],
  ['бесплатн', ['finops', 'vercel', 'render', 'neon', 'upstash']],
  ['безкоштовн', ['finops', 'vercel', 'render', 'neon', 'upstash']],
  ['облак', ['finops', 'vercel', 'render', 'neon', 'upstash', 'docker']],
  ['хмар', ['finops', 'vercel', 'render', 'neon', 'upstash', 'docker']],
  ['хостинг', ['finops', 'vercel', 'render', 'neon', 'upstash']],
  ['депло', ['docker', 'vercel', 'render', 'ci-cd']],
  ['докер', ['docker', 'compose', 'buildkit']],
  ['контейнер', ['docker', 'compose', 'security']],
  ['тест', ['testing-qa', 'vitest', 'playwright', 'supertest', 'msw']],
  ['качеств', ['vitest', 'playwright', 'biome', 'typescript']],
  ['якіст', ['vitest', 'playwright', 'biome', 'typescript']],
  ['монитор', ['observability', 'sentry', 'posthog', 'telegram']],
  ['монітор', ['observability', 'sentry', 'posthog', 'telegram']],
  ['ошибк', ['sentry', 'observability', 'telegram']],
  ['помилк', ['sentry', 'observability', 'telegram']],
  ['аналитик', ['posthog', 'observability', 'analytics']],
  ['аналітик', ['posthog', 'observability', 'analytics']],
  ['искусствен', ['ai-gateway', 'llm', 'sse', 'groq', 'openrouter']],
  ['штучн', ['ai-gateway', 'llm', 'sse', 'groq', 'openrouter']],
  ['модел', ['ai-gateway', 'llm', 'groq', 'openrouter', 'cloudflare']],
  ['ассистент', ['ai-gateway', 'llm', 'sse', 'owasp-llm']],
  ['асистент', ['ai-gateway', 'llm', 'sse', 'owasp-llm']],
  ['провайдер', ['ai-gateway', 'llm', 'groq', 'openrouter', 'cloudflare']],
  ['стрим', ['sse', 'ai-gateway', 'telemetry']],
  ['стрім', ['sse', 'ai-gateway', 'telemetry']],
  ['платеж', ['stripe', 'checkout']],
  ['платіж', ['stripe', 'checkout']],
  ['график', ['d3', 'rwa', 'dashboard']],
  ['графік', ['d3', 'rwa', 'dashboard']],
  ['дашборд', ['d3', 'rwa', 'dashboard']],
  ['магаз', ['kyivstar', 'commerce']],
]

const PROJECT_OVERVIEW_STEMS = [
  'workfolio',
  'portfolio',
  'project',
  'site',
  'website',
  'repo',
  'проект',
  'проєкт',
  'портфол',
  'сайт',
  'воркфол',
  'репозитор',
] as const

const SELF_PROJECT_REFERENTIAL_STEMS = [
  'workfolio',
  'portfolio',
  'site',
  'website',
  'repo',
  'this',
  'your',
  'what',
  'tell',
  'about',
  'сайт',
  'портфол',
  'воркфол',
  'репозитор',
  'что',
  'що',
  'это',
  'эт',
  'цей',
  'цього',
  'цьому',
  'данный',
  'даний',
  'твой',
  'твій',
  'ваш',
  'расскаж',
  'розкаж',
] as const

const CREDENTIAL_STEMS = [
  'recommend',
  'endorsement',
  'certif',
  'рекоменд',
  'отзыв',
  'відгук',
  'сертифик',
  'сертифік',
] as const

const AUTHOR_PROFILE_STEMS = [
  'stanislav',
  'krychevskyi',
  'author',
  'developer',
  'programmer',
  'engineer',
  'contact',
  'email',
  'education',
  'станислав',
  'станіслав',
  'кричевск',
  'кричевськ',
  'автор',
  'разработ',
  'розробник',
  'программ',
  'програм',
  'инженер',
  'інженер',
  'контакт',
  'почт',
  'пошт',
  'образован',
  'освіт',
  ...CREDENTIAL_STEMS,
] as const

const DIRECT_BRAND_OR_AUTHOR_STEMS = [
  'workfolio',
  'воркфол',
  'stanislav',
  'станислав',
  'станіслав',
  'krychevskyi',
  'кричевск',
  'кричевськ',
] as const

const EXPERIENCE_OVERVIEW_STEMS = [
  'experience',
  'career',
  'company',
  'companies',
  'employer',
  'resume',
  'cv',
  'опыт',
  'досвід',
  'компан',
  'резюме',
  'карьер',
  'карєр',
] as const

const PRIVACY_CITATION_STEMS = [
  'privacy',
  'gdpr',
  'cookie',
  'compliance',
  'приватн',
  'конфиденц',
  'конфіденц',
  'кук',
] as const

type GroundingDocKind = 'adr' | 'experience' | 'guide'
type FallbackIntent = 'domain_results' | 'project_overview' | 'author_profile' | 'experience_overview' | 'off_topic'

interface GroundingIndexDoc {
  id: string
  kind: GroundingDocKind
  primary: string
  tags: string
  body: string
}

interface LocaleGroundingIndex {
  miniSearch: MiniSearch<GroundingIndexDoc>
  adrsById: ReadonlyMap<string, TechRadarItem>
  experienceById: ReadonlyMap<string, CommercialExperienceItem>
  guidesById: ReadonlyMap<string, PublicGuideSummary>
}

interface BucketedGroundingHits {
  adrs: ScoredItem<TechRadarItem>[]
  experience: ScoredItem<CommercialExperienceItem>[]
  guides: ScoredItem<PublicGuideSummary>[]
}

export interface ScoredItem<T> {
  item: T
  score: number
  matchedPrimaryOrTags: boolean
  matchedTermCount: number
}

export interface GroundingSearchResult {
  adrs: ScoredItem<TechRadarItem>[]
  experience: ScoredItem<CommercialExperienceItem>[]
  guides: ScoredItem<PublicGuideSummary>[]
  citesCv: boolean
  citesPrivacy: boolean
  fallbackIntent: FallbackIntent
}

const localeIndexCache = new Map<SupportedLocale, LocaleGroundingIndex>()

/**
 * Tokenizes text for `MiniSearch` without any stopword list: keeps words with length >= 3
 * plus recognized 2-character technical abbreviations (`ai`, `cv`, `d3`, `ui`, `qa`, `ии`, ...).
 */
export function tokenizeForMiniSearch(text: string): string[] {
  return text
    .toLowerCase()
    .split(TOKEN_SPLIT_REGEX)
    .filter((token) => token.length >= 3 || SHORT_TECH_TOKEN_REGEX.test(token))
}

/**
 * Executes unified BM25/TF-IDF search via `MiniSearch` over all public Workfolio grounding items
 * (`19 ADRs + 6 commercial employers + 20 public guides`) with zero stopword lists and classifies
 * offline fallback intent (including off-topic rejection such as "Leonardo da Vinci" or "Van Gogh").
 */
export function searchPublicGrounding(userQuery: string, locale: SupportedLocale): GroundingSearchResult {
  const index = getLocaleGroundingIndex(locale)
  const rawTokens = tokenizeForMiniSearch(userQuery)
  const crossLingualAliases = expandCrossLingualTerms(rawTokens)
  const searchTerms = Array.from(new Set([...rawTokens, ...crossLingualAliases]))

  const rawResults: SearchResult[] =
    searchTerms.length > 0
      ? index.miniSearch.search(searchTerms.join(' '), {
          combineWith: 'OR',
          boost: BM25_FIELD_BOOSTS,
          prefix: (term) => term.length >= 4,
          // Tighter fuzzy ratio on 13+ char tokens prevents `certifications` from matching `verification`
          fuzzy: (term) => (term.length >= 13 ? 0.12 : term.length >= 5 ? 0.2 : false),
        })
      : []

  const hits = bucketSearchResults(rawResults, index)
  const strongAdrs = hits.adrs.filter((entry) => isStrongFallbackMatch(entry, rawTokens.length))
  const strongExperience = hits.experience.filter((entry) => isStrongFallbackMatch(entry, rawTokens.length))
  const strongGuides = hits.guides.filter((entry) => isStrongFallbackMatch(entry, rawTokens.length))

  const hasStrongDomainMatch = strongAdrs.length > 0 || strongExperience.length > 0 || strongGuides.length > 0
  const classification = classifyFallbackIntent(rawTokens, hasStrongDomainMatch)

  const citesCv =
    strongExperience.length > 0 ||
    classification.hasExperienceStem ||
    classification.hasCredentialStem ||
    (classification.hasAuthorStem && !classification.isLongUnanchoredSentence) ||
    rawTokens.some((token) => token === 'cv' || token === 'email')
  const citesPrivacy = matchesAnyStem(searchTerms, PRIVACY_CITATION_STEMS)

  return {
    adrs: (strongAdrs.length > 0 ? strongAdrs : hits.adrs).slice(0, AI_RETRIEVAL_LIMITS.maxAdrs),
    experience: (strongExperience.length > 0 ? strongExperience : hits.experience).slice(
      0,
      AI_RETRIEVAL_LIMITS.maxExperience,
    ),
    guides: (strongGuides.length > 0 ? strongGuides : hits.guides).slice(0, AI_RETRIEVAL_LIMITS.maxGuides),
    citesCv,
    citesPrivacy,
    fallbackIntent: classification.fallbackIntent,
  }
}

function getLocaleGroundingIndex(locale: SupportedLocale): LocaleGroundingIndex {
  const cached = localeIndexCache.get(locale)
  if (cached) {
    return cached
  }

  const miniSearch = new MiniSearch<GroundingIndexDoc>({
    fields: ['primary', 'tags', 'body'],
    storeFields: ['kind'],
    tokenize: tokenizeForMiniSearch,
    processTerm: (term) => term.toLowerCase(),
  })

  const adrsById = new Map<string, TechRadarItem>()
  const experienceById = new Map<string, CommercialExperienceItem>()
  const guidesById = new Map<string, PublicGuideSummary>()
  const docs: GroundingIndexDoc[] = []

  for (const adr of getTechRadarItems(locale)) {
    const id = `adr:${adr.id}`
    adrsById.set(id, adr)
    docs.push({
      id,
      kind: 'adr',
      primary: `${adr.name} adr`,
      tags: adr.category,
      body: `${adr.summary} ${adr.adrWhy} ${adr.adrHow}`,
    })
  }

  for (const exp of COMMERCIAL_EXPERIENCE) {
    const id = `exp:${exp.id}`
    experienceById.set(id, exp)
    docs.push({
      id,
      kind: 'experience',
      primary: `${exp.company} ${exp.projects.join(' ')}`,
      tags: `${exp.technologies.join(' ')} ${pickLocalized(exp.domain, locale)}`,
      body: exp.highlights[locale].join(' '),
    })
  }

  for (const guide of THIS_PROJECT_PUBLIC_GUIDES) {
    const id = `guide:${guide.slug}`
    guidesById.set(id, guide)
    docs.push({
      id,
      kind: 'guide',
      primary: guide.title,
      tags: `${guide.topic} ${guide.tags.join(' ')}`,
      body: guide.summary,
    })
  }

  miniSearch.addAll(docs)
  const index: LocaleGroundingIndex = { miniSearch, adrsById, experienceById, guidesById }
  localeIndexCache.set(locale, index)
  return index
}

function expandCrossLingualTerms(tokens: readonly string[]): string[] {
  const expanded = new Set<string>()
  for (const token of tokens) {
    for (const [stem, aliases] of CROSS_LINGUAL_TECH_ALIASES) {
      if (token.startsWith(stem)) {
        for (const alias of aliases) {
          expanded.add(alias)
        }
      }
    }
  }
  return [...expanded]
}

function bucketSearchResults(rawResults: readonly SearchResult[], index: LocaleGroundingIndex): BucketedGroundingHits {
  const adrs: ScoredItem<TechRadarItem>[] = []
  const experience: ScoredItem<CommercialExperienceItem>[] = []
  const guides: ScoredItem<PublicGuideSummary>[] = []

  for (const result of rawResults) {
    if (result.score < MIN_BM25_CONTEXT_SCORE) {
      continue
    }
    const matchedPrimaryOrTags = hasPrimaryOrTagMatch(result)
    const matchedTermCount = result.terms.length
    const id = String(result.id)

    const adr = index.adrsById.get(id)
    if (adr) {
      adrs.push({ item: adr, score: result.score, matchedPrimaryOrTags, matchedTermCount })
      continue
    }
    const exp = index.experienceById.get(id)
    if (exp) {
      experience.push({ item: exp, score: result.score, matchedPrimaryOrTags, matchedTermCount })
      continue
    }
    const guide = index.guidesById.get(id)
    if (guide) {
      guides.push({ item: guide, score: result.score, matchedPrimaryOrTags, matchedTermCount })
    }
  }

  return { adrs, experience, guides }
}

/**
 * Resolves the 5-way offline intent: prefers strong BM25 domain hits first, then short or
 * self-anchored project/author/experience prompts, and falls back to `off_topic` for long
 * unanchored sentences unrelated to Workfolio or Stanislav.
 */
function classifyFallbackIntent(
  rawTokens: readonly string[],
  hasStrongDomainMatch: boolean,
): {
  fallbackIntent: FallbackIntent
  hasExperienceStem: boolean
  hasAuthorStem: boolean
  hasCredentialStem: boolean
  isLongUnanchoredSentence: boolean
} {
  const hasProjectStem = matchesAnyStem(rawTokens, PROJECT_OVERVIEW_STEMS)
  const hasAuthorStem = matchesAnyStem(rawTokens, AUTHOR_PROFILE_STEMS)
  const hasCredentialStem = matchesAnyStem(rawTokens, CREDENTIAL_STEMS)
  const hasExperienceStem = matchesAnyStem(rawTokens, EXPERIENCE_OVERVIEW_STEMS)
  const hasDirectBrandOrAuthorName = matchesAnyStem(rawTokens, DIRECT_BRAND_OR_AUTHOR_STEMS)
  const isLongUnanchoredSentence = rawTokens.length >= MIN_LONG_QUERY_WORD_COUNT && !hasDirectBrandOrAuthorName
  const hasSelfProjectAnchor = matchesAnyStem(rawTokens, SELF_PROJECT_REFERENTIAL_STEMS)

  let fallbackIntent: FallbackIntent
  if (hasStrongDomainMatch) {
    fallbackIntent = 'domain_results'
  } else if (hasExperienceStem && !isLongUnanchoredSentence) {
    fallbackIntent = 'experience_overview'
  } else if (hasProjectStem && !hasAuthorStem && (!isLongUnanchoredSentence || hasSelfProjectAnchor)) {
    fallbackIntent = 'project_overview'
  } else if (hasCredentialStem || (hasAuthorStem && !isLongUnanchoredSentence)) {
    fallbackIntent = 'author_profile'
  } else {
    fallbackIntent = 'off_topic'
  }

  return { fallbackIntent, hasExperienceStem, hasAuthorStem, hasCredentialStem, isLongUnanchoredSentence }
}

function hasPrimaryOrTagMatch(result: SearchResult): boolean {
  for (const fields of Object.values(result.match)) {
    if (fields.includes('primary') || fields.includes('tags')) {
      return true
    }
  }
  return false
}

function isStrongFallbackMatch(
  entry: { score: number; matchedPrimaryOrTags: boolean; matchedTermCount: number },
  rawTokenCount: number,
): boolean {
  if (entry.matchedPrimaryOrTags) {
    return entry.score >= MIN_BM25_FALLBACK_PRIMARY_SCORE
  }
  if (entry.score < MIN_BM25_FALLBACK_BODY_SCORE) {
    return false
  }
  if (rawTokenCount >= MIN_LONG_QUERY_WORD_COUNT) {
    return entry.matchedTermCount / rawTokenCount >= MIN_LONG_QUERY_TERM_COVERAGE
  }
  return true
}

function matchesAnyStem(tokens: readonly string[], stems: readonly string[]): boolean {
  return tokens.some((token) => stems.some((stem) => token.startsWith(stem)))
}
