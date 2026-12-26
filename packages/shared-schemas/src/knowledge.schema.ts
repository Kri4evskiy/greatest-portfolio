import { z } from 'zod'
import type { SupportedLocale } from './locale.schema.js'
import { createOffsetPaginatedResponseSchema, OffsetPaginationQuerySchema } from './pagination.schema.js'

export const KnowledgeCategoryEnum = z.enum([
  'this-project',
  'react',
  'nextjs',
  'typescript',
  'nestjs',
  'nestjs-prisma',
  'architecture-devops',
  'databases-sql',
  'testing',
  'system-design',
  'technologies',
  'others',
])
export type KnowledgeCategory = z.infer<typeof KnowledgeCategoryEnum>

export const KNOWLEDGE_CATEGORY_LABELS: Record<KnowledgeCategory, string> = {
  'this-project': 'This Project',
  react: 'React',
  nextjs: 'Next.js',
  typescript: 'TypeScript',
  nestjs: 'NestJS',
  'nestjs-prisma': 'NestJS & Prisma',
  'architecture-devops': 'Architecture',
  'databases-sql': 'Databases & SQL',
  testing: 'Testing',
  'system-design': 'System Design',
  technologies: 'Technologies',
  others: 'Others',
}

const LOCALIZED_CATEGORY_LABELS: Record<SupportedLocale, Record<KnowledgeCategory, string>> = {
  en: {
    'this-project': 'This Project',
    react: 'React',
    nextjs: 'Next.js',
    typescript: 'TypeScript',
    nestjs: 'NestJS',
    'nestjs-prisma': 'NestJS & Prisma',
    'architecture-devops': 'Architecture',
    'databases-sql': 'Databases & SQL',
    testing: 'Testing',
    'system-design': 'System Design',
    technologies: 'Technologies',
    others: 'Others',
  },
  uk: {
    'this-project': 'Цей проєкт',
    react: 'React',
    nextjs: 'Next.js',
    typescript: 'TypeScript',
    nestjs: 'NestJS',
    'nestjs-prisma': 'NestJS та Prisma',
    'architecture-devops': 'Архітектура',
    'databases-sql': 'Бази даних та SQL',
    testing: 'Тестування',
    'system-design': 'System Design',
    technologies: 'Технології',
    others: 'Інше',
  },
  ru: {
    'this-project': 'Этот проект',
    react: 'React',
    nextjs: 'Next.js',
    typescript: 'TypeScript',
    nestjs: 'NestJS',
    'nestjs-prisma': 'NestJS и Prisma',
    'architecture-devops': 'Архитектура',
    'databases-sql': 'Базы данных и SQL',
    testing: 'Тестирование',
    'system-design': 'System Design',
    technologies: 'Технологии',
    others: 'Другое',
  },
}

const LOCALIZED_SUBTOPIC_LABELS: Record<SupportedLocale, Record<string, string>> = {
  en: {
    'monorepo-docker': 'Monorepo, Configs & Docker',
    'testing-qa': 'Testing & QA Pyramid',
    'design-system': 'Design System & Navigation',
    'mobile-first-ui': 'Design System & Navigation',
    'knowledge-engine': 'MDX & Search Engine',
    'frontend-architecture': 'RSC, Compiler & Edge Auth',
    'backend-architecture': 'NestJS 12, Prisma 7 & SSE Lifecycle',
    'ai-gateway': 'AI Assistant & LLM Gateway',
    observability: 'Observability: Sentry & PostHog',
    compiler: 'React Compiler',
    'react-19': 'React 19',
    'react-18-vs-19': 'React 18 vs 19',
    forms: 'Forms & React Hook Form',
    hooks: 'Hooks & Lifecycle',
    'rendering-caching': 'Rendering & Caching (SSG/SSR/ISR)',
    'app-router-internals': 'App Router Internals & Boundaries',
    'zod-contracts': 'Strict TS & Zod',
    'adr-catalog': 'ADR Catalog',
    'state-management': 'State & Offline Cache',
    security: 'Security & Zero-Trust',
    microservices: 'Microservices & SSE',
    'offline-bundle': 'IndexedDB & Bundle',
    'ai-mcp': 'NestJS AI & MCP',
    'core-di': 'DI & Modules',
    'guards-pipes': 'Guards, Pipes & Interceptors',
    backend: 'Backend Testing',
    indexing: 'Indexing & Query Plans',
    'design-patterns': 'Design Patterns (GoF)',
    caching: 'Caching & Redis Patterns',
    networking: 'Nginx, Reverse Proxy & SSE',
    xyflow: 'XYFlow (React Flow)',
    'high-load-storefront': 'High-Load Storefront & Backpressure',
    'interview-prep': 'Interview Prep',
    fe: 'Frontend (FE)',
    be: 'Backend (BE)',
  },
  uk: {
    'monorepo-docker': 'Монорепо, Конфіги та Docker',
    'testing-qa': 'Тестування та QA-піраміда',
    'design-system': 'Дизайн-система та Навігація',
    'mobile-first-ui': 'Дизайн-система та Навігація',
    'knowledge-engine': 'Рушій MDX та Пошук',
    'frontend-architecture': 'RSC, Compiler та Edge Auth',
    'backend-architecture': 'NestJS 12, Prisma 7 та життєвий цикл SSE',
    'ai-gateway': 'AI-асистент та LLM Gateway',
    observability: 'Observability: Sentry та PostHog',
    compiler: 'React Compiler',
    'react-19': 'React 19',
    'react-18-vs-19': 'React 18 vs 19',
    forms: 'Форми та React Hook Form',
    hooks: 'Хуки та життєвий цикл',
    'rendering-caching': 'Рендеринг та Кешування (SSG/SSR/ISR)',
    'app-router-internals': 'Внутрішня будова App Router',
    'zod-contracts': 'Суворий TS та Zod',
    'adr-catalog': 'Каталог ADR',
    'state-management': 'Стейт та Offline-кеш',
    security: 'Безпека та Zero-Trust',
    microservices: 'Мікросервіси та SSE',
    'offline-bundle': 'IndexedDB та Бандл',
    'ai-mcp': 'NestJS AI та MCP',
    'core-di': 'DI та Модулі',
    'guards-pipes': 'Гварди, Пайпи та Інтерсептори',
    backend: 'Тестування бекенду',
    indexing: 'Індексація та плани запитів',
    'design-patterns': 'Патерни проєктування (GoF)',
    caching: 'Кешування та патерни Redis',
    networking: 'Nginx, Reverse Proxy та SSE',
    xyflow: 'XYFlow (React Flow)',
    'high-load-storefront': 'High-Load вітрина та Backpressure',
    'interview-prep': 'Підготовка до співбесіди',
    fe: 'Frontend (FE)',
    be: 'Backend (BE)',
  },
  ru: {
    'monorepo-docker': 'Монорепо, Конфиги и Docker',
    'testing-qa': 'Тестирование и QA-пирамида',
    'design-system': 'Дизайн-система и Навигация',
    'mobile-first-ui': 'Дизайн-система и Навигация',
    'knowledge-engine': 'Движок MDX и Поиск',
    'frontend-architecture': 'RSC, Compiler и Edge Auth',
    'backend-architecture': 'NestJS 12, Prisma 7 и жизненный цикл SSE',
    'ai-gateway': 'AI-ассистент и LLM Gateway',
    observability: 'Observability: Sentry и PostHog',
    compiler: 'React Compiler',
    'react-19': 'React 19',
    'react-18-vs-19': 'React 18 vs 19',
    forms: 'Формы и React Hook Form',
    hooks: 'Хуки и жизненный цикл',
    'rendering-caching': 'Рендеринг и Кэширование (SSG/SSR/ISR)',
    'app-router-internals': 'Устройство App Router и Границы',
    'zod-contracts': 'Строгий TS и Zod',
    'adr-catalog': 'Каталог ADR',
    'state-management': 'Стейт и Offline-кэш',
    security: 'Безопасность и Zero-Trust',
    microservices: 'Микросервисы и SSE',
    'offline-bundle': 'IndexedDB и Бандл',
    'ai-mcp': 'NestJS AI и MCP',
    'core-di': 'DI и Модули',
    'guards-pipes': 'Гварды, Пайпы и Интерсепторы',
    backend: 'Тестирование бэкенда',
    indexing: 'Индексация и планы запросов',
    'design-patterns': 'Паттерны проектирования (GoF)',
    caching: 'Кэширование и паттерны Redis',
    networking: 'Nginx, Reverse Proxy и SSE',
    xyflow: 'XYFlow (React Flow)',
    'high-load-storefront': 'High-Load витрина и Backpressure',
    'interview-prep': 'Подготовка к собеседованию',
    fe: 'Frontend (FE)',
    be: 'Backend (BE)',
  },
}

export function getKnowledgeCategoryLabel(category: KnowledgeCategory, locale: SupportedLocale = 'en'): string {
  return LOCALIZED_CATEGORY_LABELS[locale]?.[category] ?? KNOWLEDGE_CATEGORY_LABELS[category]
}

export function formatKnowledgeSegmentLabel(segment: string, locale: SupportedLocale = 'en'): string {
  const categoryParsed = KnowledgeCategoryEnum.safeParse(segment)
  if (categoryParsed.success) {
    return getKnowledgeCategoryLabel(categoryParsed.data, locale)
  }

  const knownSubtopic = LOCALIZED_SUBTOPIC_LABELS[locale]?.[segment]
  if (knownSubtopic) {
    return knownSubtopic
  }

  return segment
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export const KnowledgeNoteFormatEnum = z.enum(['cheat-sheet', 'deep-dive', 'adr'])
export type KnowledgeNoteFormat = z.infer<typeof KnowledgeNoteFormatEnum>

const LOCALIZED_FORMAT_LABELS: Record<SupportedLocale, Record<KnowledgeNoteFormat, string>> = {
  en: {
    'cheat-sheet': 'Cheat Sheet',
    'deep-dive': 'Deep Dive',
    adr: 'ADR',
  },
  uk: {
    'cheat-sheet': 'Шпаргалка',
    'deep-dive': 'Глибокий розбір',
    adr: 'ADR',
  },
  ru: {
    'cheat-sheet': 'Шпаргалка',
    'deep-dive': 'Глубокий разбор',
    adr: 'ADR',
  },
}

export function getKnowledgeFormatLabel(format: KnowledgeNoteFormat, locale: SupportedLocale = 'en'): string {
  return LOCALIZED_FORMAT_LABELS[locale]?.[format] ?? LOCALIZED_FORMAT_LABELS.en[format]
}

export const ArticleMetaSchema = z.object({
  slug: z.string().min(1),
  category: KnowledgeCategoryEnum,
  viewsCount: z.number().int().nonnegative(),
  helpfulCount: z.number().int().nonnegative(),
  updatedAt: z.iso.datetime(),
})
export type ArticleMeta = z.infer<typeof ArticleMetaSchema>

export const ArticleReactionBodySchema = z.object({
  category: KnowledgeCategoryEnum.optional().default('typescript'),
})
export type ArticleReactionBody = z.infer<typeof ArticleReactionBodySchema>

export const ArticleReactionInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[a-z0-9-]+$/i, 'Invalid article slug format'),
  category: KnowledgeCategoryEnum,
})
export type ArticleReactionInput = z.infer<typeof ArticleReactionInputSchema>

export const KnowledgeMetricsSortByEnum = z.enum(['viewsCount', 'helpfulCount'])
export type KnowledgeMetricsSortBy = z.infer<typeof KnowledgeMetricsSortByEnum>

export const PaginatedArticleMetricsQuerySchema = OffsetPaginationQuerySchema.extend({
  category: KnowledgeCategoryEnum.optional(),
  sortBy: KnowledgeMetricsSortByEnum.default('viewsCount'),
})
export type PaginatedArticleMetricsQuery = z.infer<typeof PaginatedArticleMetricsQuerySchema>

export const PaginatedArticleMetricsResponseSchema = createOffsetPaginatedResponseSchema(ArticleMetaSchema)
export type PaginatedArticleMetricsResponse = z.infer<typeof PaginatedArticleMetricsResponseSchema>

export const TrendingArticlesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(5),
})
export type TrendingArticlesQuery = z.infer<typeof TrendingArticlesQuerySchema>

export const TrendingArticleEntrySchema = z.object({
  slug: z.string().min(1),
  category: KnowledgeCategoryEnum,
  score: z.number().nonnegative(),
  viewsCount: z.number().int().nonnegative(),
  helpfulCount: z.number().int().nonnegative(),
})
export type TrendingArticleEntry = z.infer<typeof TrendingArticleEntrySchema>

export const TrendingArticlesSourceEnum = z.enum(['redis-zset', 'database-fallback'])
export type TrendingArticlesSource = z.infer<typeof TrendingArticlesSourceEnum>

export const TrendingArticlesResponseSchema = z.object({
  source: TrendingArticlesSourceEnum,
  items: z.array(TrendingArticleEntrySchema),
  generatedAt: z.iso.datetime(),
})
export type TrendingArticlesResponse = z.infer<typeof TrendingArticlesResponseSchema>

export const KnowledgeSearchHeadingSchema = z.object({
  id: z.string(),
  text: z.string(),
})
export type KnowledgeSearchHeading = z.infer<typeof KnowledgeSearchHeadingSchema>

export const KnowledgeSearchItemSchema = z.object({
  routePath: z.string(),
  title: z.string(),
  sidebarLabel: z.string(),
  summary: z.string(),
  category: KnowledgeCategoryEnum,
  topicLabel: z.string(),
  subtopicLabel: z.string(),
  format: KnowledgeNoteFormatEnum,
  readingTime: z.string(),
  tags: z.array(z.string()),
  headings: z.array(KnowledgeSearchHeadingSchema),
})
export type KnowledgeSearchItem = z.infer<typeof KnowledgeSearchItemSchema>

export const KnowledgeSearchTagCountSchema = z.object({
  tag: z.string(),
  count: z.number().int().nonnegative(),
})
export type KnowledgeSearchTagCount = z.infer<typeof KnowledgeSearchTagCountSchema>

export const KnowledgeSearchPayloadSchema = z.object({
  items: z.array(KnowledgeSearchItemSchema),
  topTags: z.array(KnowledgeSearchTagCountSchema),
})
export type KnowledgeSearchPayload = z.infer<typeof KnowledgeSearchPayloadSchema>
