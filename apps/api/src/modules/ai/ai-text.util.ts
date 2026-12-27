import { AI_RETRIEVAL_LIMITS } from './ai.constants.js'

/**
 * Matches invisible Unicode format/control characters commonly used in prompt smuggling:
 * zero-width spaces, directional bidi overrides, BOM, and the Unicode Tags block (U+E0000..U+E007F).
 */
export const INVISIBLE_UNICODE_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u{E0000}-\u{E007F}]/gu

const WORD_SPLIT_REGEX = /[^\p{L}\p{N}+#.-]+/u

/**
 * Common EN/RU/UK function words filtered from keyword retrieval so short substrings
 * like `or`, `is`, `in`, `на`, `по` never pollute substring scoring (e.g. `or` matching `Docker`, `is` matching `Redis`).
 * Meaningful short technical tokens (`ai`, `cv`, `ui`, `qa`, `db`, `d3`, `ts`, `js`, `eu`, `ip`, `s3`, `r2`) are preserved.
 */
const RETRIEVAL_STOPWORDS = new Set([
  // English
  'an',
  'as',
  'at',
  'be',
  'by',
  'do',
  'he',
  'if',
  'in',
  'is',
  'it',
  'me',
  'my',
  'no',
  'of',
  'on',
  'or',
  'so',
  'to',
  'up',
  'us',
  'we',
  'all',
  'and',
  'any',
  'are',
  'but',
  'can',
  'did',
  'for',
  'has',
  'had',
  'her',
  'his',
  'how',
  'its',
  'not',
  'our',
  'out',
  'she',
  'the',
  'was',
  'who',
  'why',
  'you',
  'does',
  'from',
  'have',
  'tell',
  'that',
  'this',
  'what',
  'when',
  'with',
  'your',
  'about',
  'there',
  'their',
  'where',
  'which',
  'would',
  'could',
  'should',
  // Russian
  'бы',
  'во',
  'вы',
  'да',
  'до',
  'ее',
  'её',
  'же',
  'за',
  'из',
  'им',
  'их',
  'ко',
  'ли',
  'мы',
  'на',
  'не',
  'ни',
  'но',
  'об',
  'он',
  'от',
  'по',
  'со',
  'та',
  'те',
  'то',
  'ту',
  'ты',
  'уж',
  'вас',
  'вот',
  'все',
  'всё',
  'где',
  'для',
  'его',
  'или',
  'как',
  'кто',
  'мне',
  'нам',
  'нет',
  'она',
  'они',
  'оно',
  'при',
  'про',
  'так',
  'там',
  'тут',
  'уже',
  'чем',
  'что',
  'это',
  'эту',
  'этот',
  'этом',
  'этого',
  'этой',
  'был',
  'есть',
  'если',
  'какой',
  'какие',
  'может',
  'можно',
  'нужно',
  'расскажи',
  'подробнее',
  // Ukrainian
  'бо',
  'ви',
  'де',
  'до',
  'за',
  'зі',
  'ми',
  'на',
  'не',
  'ні',
  'ну',
  'по',
  'та',
  'те',
  'ти',
  'то',
  'це',
  'цей',
  'цього',
  'цьому',
  'цій',
  'чи',
  'ще',
  'як',
  'або',
  'але',
  'вас',
  'від',
  'він',
  'вже',
  'все',
  'всі',
  'для',
  'його',
  'мені',
  'про',
  'так',
  'там',
  'тут',
  'хто',
  'чим',
  'що',
  'який',
  'які',
  'був',
  'можна',
  'розкажи',
])

/**
 * Compact RU/UK Cyrillic stem-to-English domain expansion so localized visitor questions
 * match English-only `THIS_PROJECT_PUBLIC_GUIDES` metadata and technical ADRs with zero extra prompt tokens.
 */
const CYRILLIC_RETRIEVAL_SYNONYMS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['безопасн', ['security', 'csp', 'csrf', 'helmet', 'owasp']],
  ['безпек', ['security', 'csp', 'csrf', 'helmet', 'owasp']],
  ['защит', ['security', 'turnstile', 'quota', 'csrf']],
  ['захист', ['security', 'turnstile', 'quota', 'csrf']],
  ['авториз', ['auth', 'jwt', 'scrypt', 'otp', 'oauth', 'refresh']],
  ['аутентиф', ['auth', 'jwt', 'scrypt', 'otp', 'oauth', 'refresh']],
  ['логин', ['auth', 'jwt', 'oauth', 'otp']],
  ['логін', ['auth', 'jwt', 'oauth', 'otp']],
  ['вход', ['auth', 'jwt', 'oauth']],
  ['вхід', ['auth', 'jwt', 'oauth']],
  ['сесс', ['auth', 'jwt', 'refresh', 'redis']],
  ['сес', ['auth', 'jwt', 'refresh', 'redis']],
  ['парол', ['auth', 'scrypt', 'otp']],
  ['кук', ['cookie', 'httponly', 'jwt', 'privacy']],
  ['приватн', ['privacy', 'gdpr', 'compliance', 'cookie']],
  ['конфиденц', ['privacy', 'gdpr', 'compliance']],
  ['конфіденц', ['privacy', 'gdpr', 'compliance']],
  ['бот', ['turnstile', 'quota', 'ai-gateway']],
  ['капч', ['turnstile', 'security', 'ai-gateway']],
  ['спам', ['turnstile', 'rate-limiting', 'quota', 'redis']],
  ['впн', ['turnstile', 'quota', 'cookie', 'ai-gateway']],
  ['архитект', ['architecture', 'fsd', 'nestjs', 'monorepo', 'adr']],
  ['архітект', ['architecture', 'fsd', 'nestjs', 'monorepo', 'adr']],
  ['проект', ['workfolio', 'monorepo', 'turborepo', 'architecture', 'adr']],
  ['проєкт', ['workfolio', 'monorepo', 'turborepo', 'architecture', 'adr']],
  ['портфол', ['workfolio', 'monorepo', 'turborepo', 'architecture', 'adr']],
  ['сайт', ['workfolio', 'monorepo', 'turborepo', 'architecture', 'adr']],
  ['воркфол', ['workfolio', 'monorepo', 'turborepo', 'architecture', 'adr']],
  ['монореп', ['monorepo', 'turborepo', 'pnpm']],
  ['стек', ['nextjs', 'nestjs', 'prisma', 'redis', 'typescript']],
  ['технолог', ['nextjs', 'nestjs', 'prisma', 'redis', 'typescript']],
  ['фронтенд', ['nextjs', 'react', 'tailwind', 'storybook', 'fsd']],
  ['компонент', ['ui', 'storybook', 'tailwind', 'react']],
  ['бэкенд', ['nestjs', 'prisma', 'redis', 'telemetry']],
  ['бекенд', ['nestjs', 'prisma', 'redis', 'telemetry']],
  ['микросерв', ['telemetry', 'sse', 'nestjs', 'tcp']],
  ['мікросерв', ['telemetry', 'sse', 'nestjs', 'tcp']],
  ['баз', ['prisma', 'postgres', 'neon', 'knowledge']],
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
  ['опыт', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['досвід', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['работ', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['робот', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['автор', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['разработ', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['розробник', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['программ', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['програм', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['инженер', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['інженер', ['superscript', 'risesoft', 'brander', 'experience', 'cv']],
  ['компан', ['superscript', 'risesoft', 'brander', 'devsx', 'aihelps', 'velas']],
  ['ментор', ['brander', 'mentored', 'leadership']],
  ['платеж', ['stripe', 'superscript']],
  ['платіж', ['stripe', 'superscript']],
  ['оплат', ['stripe', 'superscript']],
  ['график', ['d3', 'risesoft', 'rwa']],
  ['графік', ['d3', 'risesoft', 'rwa']],
  ['дашборд', ['d3', 'risesoft', 'rwa']],
  ['магаз', ['kyivstar', 'brander', 'e-commerce']],
  ['резюме', ['cv', 'superscript', 'risesoft', 'brander']],
  ['контакт', ['cv', 'email', 'telegram', 'github', 'linkedin']],
  ['почт', ['email', 'cv']],
  ['пошт', ['email', 'cv']],
  ['образован', ['education', 'courses', 'cv']],
  ['освіт', ['education', 'courses', 'cv']],
]

/** Removes zero-width, bidi-override, BOM, and Unicode Tag smuggling characters. */
export function stripInvisibleUnicode(raw: string): string {
  return raw.replace(INVISIBLE_UNICODE_REGEX, '')
}

/**
 * Lowercases and splits text into deduplicated retrieval tokens, expanding Cyrillic RU/UK stems
 * with English technical aliases so keyword scoring matches English-only guides and ADRs.
 */
export function tokenizeForRetrieval(text: string): string[] {
  const rawTokens = text
    .toLowerCase()
    .split(WORD_SPLIT_REGEX)
    .filter((token) => token.length >= AI_RETRIEVAL_LIMITS.minTokenLength && !RETRIEVAL_STOPWORDS.has(token))

  const expanded = new Set<string>()
  for (const token of rawTokens) {
    expanded.add(token)
    for (const [stem, aliases] of CYRILLIC_RETRIEVAL_SYNONYMS) {
      if (token.startsWith(stem)) {
        for (const alias of aliases) {
          expanded.add(alias)
        }
      }
    }
  }
  return [...expanded]
}

const PROJECT_OVERVIEW_STEMS = [
  'workfolio',
  'portfolio',
  'project',
  'site',
  'проект',
  'проєкт',
  'портфол',
  'сайт',
  'воркфол',
] as const

const PROJECT_OVERVIEW_EXPANDED_TOKENS = new Set([
  'workfolio',
  'monorepo',
  'turborepo',
  'architecture',
  'adr',
  'portfolio',
  'project',
  'site',
])

const EXPERIENCE_INTENT_STEMS = [
  'experience',
  'career',
  'company',
  'employer',
  'cv',
  'resume',
  'superscript',
  'risesoft',
  'brander',
  'devsx',
  'aihelps',
  'velas',
  'stripe',
  'xyflow',
  'kyivstar',
  'd3',
  'trpc',
  'опыт',
  'досвід',
  'компан',
  'работ',
  'робот',
  'резюме',
] as const

function matchesAnyStem(token: string, stems: readonly string[]): boolean {
  return stems.some((stem) => token.startsWith(stem))
}

/**
 * Classifies whether a query asks about the Workfolio project itself rather than
 * past commercial employers or a narrow subsystem (e.g. Redis, Sentry, Auth).
 */
export function classifyProjectQueryIntent(tokens: readonly string[]): {
  isGeneralProjectOverview: boolean
  suppressEmployerFallback: boolean
} {
  const mentionsProject = tokens.some((token) => matchesAnyStem(token, PROJECT_OVERVIEW_STEMS))
  if (!mentionsProject) {
    return { isGeneralProjectOverview: false, suppressEmployerFallback: false }
  }
  const hasExperienceIntent = tokens.some((token) => matchesAnyStem(token, EXPERIENCE_INTENT_STEMS))
  if (hasExperienceIntent) {
    return { isGeneralProjectOverview: false, suppressEmployerFallback: false }
  }
  const hasNarrowTopicToken = tokens.some(
    (token) => !matchesAnyStem(token, PROJECT_OVERVIEW_STEMS) && !PROJECT_OVERVIEW_EXPANDED_TOKENS.has(token),
  )
  return {
    isGeneralProjectOverview: !hasNarrowTopicToken,
    suppressEmployerFallback: true,
  }
}

/**
 * Counts how many query tokens match the start of any word or hyphen/dot-delimited subtoken in `haystack`
 * (case-insensitive), matching `kyivstar` inside `shop.kyivstar.ua` and `ai-gateway` while preventing
 * mid-word false positives such as Cyrillic `проект` matching `спроектировал`.
 */
export function scoreKeywordOverlap(queryTokens: readonly string[], haystack: string): number {
  if (queryTokens.length === 0) {
    return 0
  }
  const rawWords = haystack.toLowerCase().split(WORD_SPLIT_REGEX).filter(Boolean)
  if (rawWords.length === 0) {
    return 0
  }
  const haystackWords: string[] = []
  for (const word of rawWords) {
    haystackWords.push(word)
    if (word.includes('-') || word.includes('.')) {
      for (const part of word.split(/[.-]+/)) {
        if (part.length > 0) {
          haystackWords.push(part)
        }
      }
    }
  }
  let score = 0
  for (const token of queryTokens) {
    if (haystackWords.some((word) => word.startsWith(token))) {
      score += 1
    }
  }
  return score
}

/** Splits text into word-preserving chunks suitable for incremental SSE `delta` streaming. */
export function chunkTextForSse(text: string, batchSize: number): string[] {
  if (!text) {
    return []
  }
  const tokens = text.split(/(\s+)/)
  const chunks: string[] = []
  for (let i = 0; i < tokens.length; i += batchSize) {
    const slice = tokens.slice(i, i + batchSize).join('')
    if (slice.length > 0) {
      chunks.push(slice)
    }
  }
  return chunks
}
