import { z } from 'zod'
import type { SupportedLocale } from './locale.schema.js'

export const TechCategoryEnum = z.enum(['Frontend', 'Backend', 'Database & Storage', 'DevOps & DX', 'Architecture'])
export type TechCategory = z.infer<typeof TechCategoryEnum>

export const TechLevelEnum = z.enum(['Core', 'Production', 'Experimental'])
export type TechLevel = z.infer<typeof TechLevelEnum>

export const TechScopeEnum = z.enum(['Monorepo', 'Web ↔ API', 'Web', 'API', 'Data', 'Cloud / CI'])
export type TechScope = z.infer<typeof TechScopeEnum>

export const TechRadarItemSchema = z.object({
  id: z.string().min(1),
  adrNumber: z.number().int().positive(),
  name: z.string().min(1),
  category: TechCategoryEnum,
  scope: TechScopeEnum,
  level: TechLevelEnum,
  summary: z.string().min(1),
  adrWhy: z.string().min(1),
  adrWhere: z.string().min(1),
  adrHow: z.string().min(1),
})
export type TechRadarItem = z.infer<typeof TechRadarItemSchema>

export const TECH_RADAR_ITEMS_RU: readonly TechRadarItem[] = [
  {
    id: 'pnpm-turborepo',
    adrNumber: 1,
    name: 'pnpm + Turborepo',
    category: 'Architecture',
    scope: 'Monorepo',
    level: 'Core',
    summary: 'Монорепозиторий с жёсткой изоляцией зависимостей, общими Zod-контрактами и кэшированием пайплайнов.',
    adrWhy:
      'Устраняет рассинхронизацию типов между Next.js и NestJS. pnpm экономит до 70% места за счёт hard links и защищает от фантомных зависимостей, а Turborepo даёт кэширование сборки и параллельный запуск.',
    adrWhere:
      'В корне проекта: объединяет apps/web, apps/api, apps/telemetry-ms и пакеты packages/shared-schemas, packages/ui.',
    adrHow:
      'Единый pnpm-workspace.yaml (allowBuilds стандарта pnpm 12) и turbo.json с пайплайнами build, lint, typecheck, test, dev и общими Zod-контрактами.',
  },
  {
    id: 'jwt-httponly-rbac',
    adrNumber: 2,
    name: 'Full Auth: HttpOnly JWT, Rotating Refresh & OAuth PKCE',
    category: 'Backend',
    scope: 'Web ↔ API',
    level: 'Core',
    summary:
      'Боевая аутентификация: async scrypt, 6-значный OTP, 15m zero-PII JWT + 7d Rotating Refresh с Reuse Detection, Google & GitHub OAuth PKCE и RBAC.',
    adrWhy:
      'Токены в LocalStorage уязвимы к XSS, а долгоживущие stateless JWT невозможно мгновенно отозвать. Связка короткого 15m HttpOnly Access JWT + 7d rolling Refresh в Redis/Postgres и серверного OAuth PKCE S256 закрывает XSS, CSRF, Replay и Pre-Hijacking.',
    adrWhere:
      'Сквозная связка apps/api (AuthModule + OAuthController + JwtRolesGuard) и apps/web (Edge Web Crypto Proxy + Silent Refresh).',
    adrHow:
      'Async crypto.scrypt + OTP-верификация через HTTPS MailModule (Brevo), 15m HS256 kb_access_token (без email PII) + 7d kb_refresh_token (Lua-ротация с Reuse Detection и Zero-SQL отзывом auth:revoked:*), серверные Google OIDC & GitHub OAuth (PKCE S256 + Safe Account Linking), Edge Silent Refresh и @Roles(GUEST/USER/ADMIN).',
  },
  {
    id: 'nextjs-app-router',
    adrNumber: 3,
    name: 'Next.js 16 (App Router: SSG + SSR + RSC + Edge Proxy)',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary: 'Гибридный рендеринг для мгновенного Workfolio CV и защищённой Базы Знаний / Engineering Lab.',
    adrWhy:
      'Одновременно нужны идеальное SEO и мгновенная загрузка для публичных страниц (SSG) И строгая серверная проверка прав доступа до рендера защищённых маршрутов (Edge Proxy + SSR).',
    adrWhere: 'Приложение apps/web (FSD-Modular + src/proxy.ts).',
    adrHow:
      'SSG (generateStaticParams) для статей и публичных страниц, Edge Proxy (Web Crypto HS256) для валидации JWT в куках на /knowledge-base*, /system-status*, /lab* и React Server Components без раздувания JS-бандла.',
  },
  {
    id: 'nestjs-modular',
    adrNumber: 4,
    name: 'NestJS 12 ESM (Enterprise Modular)',
    category: 'Backend',
    scope: 'API',
    level: 'Core',
    summary:
      'Строгий Enterprise-бэкенд на Native ESM с DI-контейнером, доменными модулями, глобальными адаптерами и graceful shutdown.',
    adrWhy:
      'API Routes в Next.js быстро теряют границы ответственности при росте домена. NestJS 12 даёт предсказуемый пайплайн запроса (Middleware ➔ Guards ➔ Interceptors ➔ Pipes ➔ Exception Filters), строгий DI и изолированное тестирование через Supertest.',
    adrWhere: 'Приложение apps/api и TCP-воркер apps/telemetry-ms.',
    adrHow:
      'Изолированные доменные модули (AI Gateway, Auth, Knowledge, Lab, Telemetry, Admin FinOps, Signed Webhooks) поверх глобальных ConfigurableModuleBuilder-адаптеров (Prisma, Redis, HTTPS Mail), Helmet + CSRF Origin Guard, ZodValidationPipe, 15s TimeoutInterceptor и enableShutdownHooks().',
  },
  {
    id: 'postgresql-neon-prisma',
    adrNumber: 5,
    name: 'PostgreSQL (Neon.tech) + Prisma 7 ORM',
    category: 'Database & Storage',
    scope: 'Data',
    level: 'Core',
    summary:
      'Serverless PostgreSQL со строгой типобезопасностью запросов, Rust-free Wasm-клиентом и In-Memory fallback.',
    adrWhy:
      'PostgreSQL — индустриальный стандарт, Neon.tech даёт бесплатный Serverless Postgres с Scale-to-Zero, а Prisma 7 ORM гарантирует 100% типобезопасность запросов без тяжёлых нативных бинарников.',
    adrWhere: 'Слой персистентности в apps/api/prisma и apps/api/src/prisma/repositories/*.',
    adrHow:
      'Prisma 7 (@prisma/adapter-pg с лимитами pg.Pool под Neon Scale-to-Zero) и доменные репозитории (User, AuthSession, UserOAuthAccount, UserOnboardingStep, AuthToken, ArticleMetrics, SystemEventLog) со 100% In-Memory fallback и 6-часовой автоочисткой.',
  },
  {
    id: 'redis-upstash-ioredis',
    adrNumber: 6,
    name: 'Redis (Upstash EU + ioredis)',
    category: 'Database & Storage',
    scope: 'Data',
    level: 'Production',
    summary:
      'Атомарный Lua Rate Limiting, Cache-Aside с TTL Jitter, Sorted Sets лидерборд и Zero-SQL отзыв сессий поверх TLS rediss://.',
    adrWhy:
      'Нативный ioredis говорит по RESP TCP/TLS без vendor lock-in (локальный Docker redis:7-alpine и облачный Upstash EU), исполняет Lua-скрипты атомарно за 1 RTT без гонок TOCTOU и мгновенно деградирует в ограниченный In-Memory fallback (enableOfflineQueue: false).',
    adrWhere:
      'Глобальный RedisModule (apps/api/src/redis/*), питающий Auth, Knowledge, Lab, Telemetry, FinOps и Webhooks.',
    adrHow:
      'ConfigurableModuleBuilder + реестр ключей workfolio:, Lua RedisThrottlerStorage, Cache-Aside (±10% jitter + O(1) versioned invalidation), ZSET Trending Leaderboard, Lua-ротация refresh-токенов с Reuse Detection, мгновенный отзыв сессий и одноразовый OAuth PKCE state (GETDEL).',
  },
  {
    id: 'microservices-sse',
    adrNumber: 7,
    name: '@nestjs/microservices + Server-Sent Events (SSE)',
    category: 'Architecture',
    scope: 'Web ↔ API',
    level: 'Production',
    summary: 'Изолированный TCP-микросервис телеметрии и реактивный real-time стрим в браузер по HTTP.',
    adrWhy:
      'Вынос телеметрии в микросервис демонстрирует распределённую архитектуру с Zero-Trust сетевой изоляцией, а SSE (@Sse) легче WebSockets для однонаправленного стриминга и сам переподключается при обрыве.',
    adrWhere: 'Связка apps/api <-> apps/telemetry-ms (:4001) -> apps/web (ref-counted EventSource).',
    adrHow:
      'Асинхронные события emit("telemetry.event") по внутреннему TCP с Circuit Breaker, graceful in-process fallback на Free-Tier и RxJS Observable в @Sse("/api/telemetry/stream") с takeUntil(shutdown$) и пульсом 15с.',
  },
  {
    id: 'zustand-vs-tanstack-query',
    adrNumber: 8,
    name: 'Zustand vs TanStack Query (v5)',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary: 'Строгое разделение серверного кэша и синхронного клиентского UI-стейта.',
    adrWhy:
      'Смешивать данные из API и UI-состояние в одном глобальном сторе — антипаттерн. TanStack Query отвечает за кэш, инвалидацию и Optimistic UI, а микроскопический Zustand (~1 KB) — за синхронный UI без Context Provider.',
    adrWhere: 'В приложении apps/web (shared/store/* и 3-слойные доменные queries/*).',
    adrHow:
      'В Zustand — приватный базовый стор с раздельными actions и атомарными хуками (совместимо с React 19 Compiler) для модалок, сайдбара и палитры (императивный uiStore.getState() в ThemeProvider); в TanStack Query — сессия, метрики, телеметрия и FinOps.',
  },
  {
    id: 'indexeddb-persister',
    adrNumber: 9,
    name: 'IndexedDB + TanStack Query Persister',
    category: 'Database & Storage',
    scope: 'Web',
    level: 'Production',
    summary: 'Offline-First клиентская БД со строгим allowlist кэширования статей за 0 мс (TTL 24ч).',
    adrWhy:
      'LocalStorage синхронный (блокирует главный поток) и вмещает всего ~5 МБ. Для Offline-First кэша нужна асинхронная транзакционная БД IndexedDB с защитой от персистенции чувствительных auth-сессий.',
    adrWhere: 'apps/web/src/shared/providers/query-provider.tsx и модуль Базы Знаний.',
    adrHow:
      'Синглтон QueryClient + idb-keyval с gcTime/maxAge 24 часа и жёстким allowlist shouldPersistQueryToIndexedDb строго для ["knowledge", ...] (auth и live telemetry никогда не сохраняются в IndexedDB).',
  },
  {
    id: 'tailwind-radix-storybook',
    adrNumber: 10,
    name: 'Tailwind CSS v4 + Radix UI + Storybook 11',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary:
      'CSS-first дизайн-система (@theme inline, 2D Mode × Palette) на базе безголовых примитивов Radix UI с Zero-CLS шрифтами и 100% покрытием в Storybook 11.',
    adrWhy:
      'В отличие от тяжёлых рантайм-библиотек (MUI/AntD), безголовые примитивы Radix UI + CVA дают полную доступность WAI-ARIA и нулевой lock-in, Tailwind v4 с нативными @starting-style и @container убирает лишний JS-рантайм, а Storybook 11 изолированно проверяет UI.',
    adrWhere: 'Пакет packages/ui (@repo/ui/theme.css), подключаемый в apps/web/src/app/globals.css через @source.',
    adrHow:
      '2D HSL-токены + Zero-CLS Inter/JetBrains Mono/Lora (next/font) + 19/19 примитивов @repo/ui с 100% покрытием .stories.tsx и автоматическим guard-тестом ui-kit-hygiene.test.ts.',
  },
  {
    id: 'tanstack-table-compiler',
    adrNumber: 11,
    name: 'TanStack Table v9 & React 19 Compiler',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary: 'Headless-движок таблиц для Tech Radar и Observability, авто-мемоизация React Compiler и контроль бандла.',
    adrWhy:
      'TanStack Table берёт на себя математику сортировки и мульти-фильтрации при 100% контроле вёрстки, а babel-plugin-react-compiler и optimizePackageImports устраняют лишние ререндеры и мёртвый JS-код.',
    adrWhere: 'Таблицы TechRadarTable / ObservabilityDataTable (с границей "use no memo") и next.config.ts.',
    adrHow:
      'reactCompiler: { compilationMode: "infer" }, optimizePackageImports, @next/bundle-analyzer и изолированные client-острова для headless-таблиц.',
  },
  {
    id: 'mdx-webp-d3',
    adrNumber: 12,
    name: 'Zero-Eval MDX + Shiki v4 + WebP + D3.js',
    category: 'Frontend',
    scope: 'Web',
    level: 'Production',
    summary: 'CSP-безопасный серверный MDX-движок (без unsafe-eval), dual-theme Shiki и ленивые графы D3.js.',
    adrWhy:
      'Классические MDX-раннеры используют eval/new Function и ломают строгий CSP. Серверный HAST-пайплайн рендерит статьи, директивы и подсветку Shiki с 0 KB лишнего JS, а D3.js и WebP подключаются точечно.',
    adrWhere: 'apps/web/src/entities/knowledge-content/lib/*, /, /knowledge-base/* и /lab/*.',
    adrHow:
      'remark/rehype -> hast-util-to-jsx-runtime, серверный Shiki v4 с mtimeMs-кэшем, Zero-JS директивы :::qa/:::details, WebP next/image и lazy next/dynamic({ ssr: false }) для D3.js.',
  },
  {
    id: 'next-intl-mdx-i18n',
    adrNumber: 13,
    name: 'next-intl (RSC i18n) + Multilingual MDX (EN / UA / RU)',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary: 'Мультиязычная маршрутизация (EN по умолчанию + UA / RU) со 100% SSG и доменными словарями.',
    adrWhy:
      'Портфолио и инженерная база знаний должны одинаково комфортно читаться международными рекрутерами (EN) и локальными командами (UA / RU) без потери SSG, SEO и единых метрик статей.',
    adrWhere: 'apps/web/src/shared/i18n/*, apps/web/messages/{en,ru,uk}/*.json и apps/web/content/*.{en,uk,ru}.mdx.',
    adrHow:
      'Нативный next/root-params, localePrefix: "as-needed" (uk -> /ua), серверная нарезка словарей pickIntlMessages, автоматический CI-тест паритета messages-parity.test.ts и fallback на .en.mdx.',
  },
  {
    id: 'rhf-zod',
    adrNumber: 14,
    name: 'React Hook Form + Zod v4',
    category: 'Frontend',
    scope: 'Web ↔ API',
    level: 'Core',
    summary: 'Формы без лишних ререндеров и единая сквозная схема валидации клиент + сервер.',
    adrWhy:
      'React Hook Form работает на неуправляемых инпутах через ref без ререндера всей формы на каждое нажатие клавиши, а Zod v4 даёт вывод TS-типов из одной рантайм-схемы.',
    adrWhere: 'AuthModal, страницы /auth/* и ZodValidationPipe в NestJS.',
    adrHow:
      'Auth-схемы (RegisterSchema, LoginSchema, VerifyEmailSchema, ResetPasswordSchema) из packages/shared-schemas подключены на фронте через @hookform/resolvers/zod и на бэке через ZodValidationPipe.',
  },
  {
    id: 'sentry-posthog',
    adrNumber: 15,
    name: 'Sentry v11 + PostHog EU Observability',
    category: 'DevOps & DX',
    scope: 'Web ↔ API',
    level: 'Production',
    summary:
      'Fullstack трассировка 5xx-ошибок, Privacy-First продуктовая аналитика, Session Replays и алерты в Telegram.',
    adrWhy:
      'Продакшен без наблюдаемости — слепой полёт, а прямые запросы к Sentry/PostHog режутся AdBlock у ~70% разработчиков. Same-origin туннели сохраняют жёсткий CSP, а двухслойная очистка PII исключает утечку токенов и email.',
    adrWhere: 'Сквозная интеграция в apps/web (/monitoring, /ingest) и apps/api (instrument.ts, WebhooksModule).',
    adrHow:
      'Sentry v11 (same-origin /monitoring + ранний ESM --import, 5xx-only фильтр и scrubbing секретов), PostHog EU (/ingest, identified_only по UUID, maskAllInputs: true, ссылка на Replay в Sentry) и подписанные HMAC-SHA256 вебхуки в Telegram Admin Ops.',
  },
  {
    id: 'ts-biome-lefthook',
    adrNumber: 16,
    name: 'TypeScript 7 + Biome.js + Lefthook + Vitest/Playwright',
    category: 'DevOps & DX',
    scope: 'Monorepo',
    level: 'Core',
    summary:
      'Линтинг на Rust за ~50 мс, pre-commit гейты и 4-уровневая пирамида тестов (Vitest + MSW + Supertest + live DB + Playwright).',
    adrWhy:
      'Связка ESLint + Prettier медленная, а Jest/ts-jest несовместимы с TypeScript 7 и NestJS 12 ESM. Biome.js закрывает стиль за миллисекунды, Lefthook держит локальный гейт, а Vitest + MSW + Supertest + Playwright автоматизируют все слои проверки в CI.',
    adrWhere: 'Глобально во всех пакетах монорепозитория (tsconfig.base.json, biome.json, lefthook.yml, CI).',
    adrHow:
      'strict + noUncheckedIndexedAccess + exactOptionalPropertyTypes + noNonNullAssertion + noImportCycles; Vitest (jsdom/MSW и unplugin-swc/Supertest), live Postgres/Redis db-integration и Playwright POM (data-testid).',
  },
  {
    id: 'docker-multistage',
    adrNumber: 17,
    name: 'Docker (Multi-stage + turbo prune) & $0/mo Cloud FinOps',
    category: 'DevOps & DX',
    scope: 'Cloud / CI',
    level: 'Production',
    summary: '3-ступенчатые образы Alpine (non-root), dual Compose и жёсткие FinOps-лимиты облачного Free-Tier.',
    adrWhy:
      'Гарантирует идентичность окружений, минимальный размер образов через turbo prune и предсказуемую работу боевого стека (Vercel + Render + Neon + Upstash) в рамках $0/мес без OOM и сжигания квот.',
    adrWhere: 'docker/*.Dockerfile, docker-compose*.yml и облачные конфиги prod.',
    adrHow:
      'Этапы pruner -> builder -> runner (node:24-alpine), hardened docker-compose.prod.yml (read_only, cap_drop: ALL), NODE_OPTIONS=--max-old-space-size=384, @SkipThrottle() на /api/health (0 SQL / 0 Redis) и внешний cron-job.org GET.',
  },
  {
    id: 'ai-native-context-governance',
    adrNumber: 18,
    name: 'AI-Native Workflow & Context Governance (AGENTS.md + CI Guardrails)',
    category: 'DevOps & DX',
    scope: 'Monorepo',
    level: 'Production',
    summary:
      'Каскадный роутер контекста AGENTS.md + .agents/, CI-гард против галлюцинаций/дрейфа и жёсткие границы Human Architect Ownership.',
    adrWhy:
      'Неограниченные AI-агенты галлюцинируют устаревшие паттерны (middleware.ts, localStorage JWT, нативные <button>), а раздутые монолитные промпт-файлы вызывают context rot, противоречия с кодом и лишний расход токенов.',
    adrWhere:
      'Корневой AGENTS.md, доменные спеки .agents/, локальные плейбуки (messages/AGENTS.md, interactive-labs/AGENTS.md), /llms.txt и Vitest-гард agents-docs-hygiene.test.ts.',
    adrHow:
      'Progressive Disclosure (always-on AGENTS.md <= 10.5 KB -> загрузка строго 1 доменного файла), 1 домен = 1 источник правды, Single-Locale First Audit для MDX, автоматический CI-гард путей/бюджета/legacy-терминов со scoped apps/web/turbo.json и явные границы Stop & Ask.',
  },
  {
    id: 'ai-gateway-multi-llm',
    adrNumber: 19,
    name: 'Provider-Agnostic AI Gateway ($0/mo Multi-LLM & Anti-Abuse)',
    category: 'Architecture',
    scope: 'Web ↔ API',
    level: 'Production',
    summary:
      'Zero-dependency AI-консьерж на нативном fetch с Multi-LLM failover, защитой от ботов/VPN, 6-ключевыми Lua-квотами и BM25-граундингом.',
    adrWhy:
      'Внешние AI SDK добавляют тяжелые зависимости и риски конфликтов с NestJS 12 ESM, а платный Vector RAG будит Neon Scale-to-Zero и пробивает бюджет $0/мес. Свой Strategy Pattern над OpenAI-совместимыми провайдерами дает полный контроль над SSE-стримингом, квотами, приватностью и деградацией.',
    adrWhere:
      'Модуль apps/api/src/modules/ai/* (AiGatewayService + AiProviderRegistry), SSoT в packages/shared-schemas/src/ai.schema.ts и ленивый UI apps/web/src/features/ai-assistant/*.',
    adrHow:
      'Вместо тяжёлых SDK написан тонкий адаптер поверх нативного Node 24 fetch для 4 бесплатных провайдеров (Groq, OpenRouter :free, Cloudflare Workers AI и NVIDIA NIM) с автоматическим failover до локального офлайн-адаптера. Временные сбои (429/5xx) изолируются на 60 секунд, а фатальные ошибки вроде удалённой модели (400/401/403/404) — на 15 минут с суточным алертом в Telegram #alerts. Защиту и бюджет $0/мес держат Cloudflare Turnstile, HttpOnly cookie kb_ai_guest_id без PII, атомарные квоты в Redis Lua (3/день гость, 10/день после входа, общий лимит 180/день), поиск по публичным данным на MiniSearch BM25 с отсечением оффтопа и ленивый UI-виджет с очисткой промптов в Sentry.',
  },
] as const

export const TECH_RADAR_ITEMS_EN: readonly TechRadarItem[] = [
  {
    id: 'pnpm-turborepo',
    adrNumber: 1,
    name: 'pnpm + Turborepo',
    category: 'Architecture',
    scope: 'Monorepo',
    level: 'Core',
    summary: 'Monorepo with strict dependency isolation, shared Zod contracts, and cached build pipelines.',
    adrWhy:
      'Eliminates type drift between Next.js and NestJS. pnpm saves up to 70% disk space via hard links and prevents phantom dependencies, while Turborepo provides incremental caching and parallel task execution.',
    adrWhere:
      'Root workspace orchestrating apps/web, apps/api, apps/telemetry-ms and shared packages/shared-schemas, packages/ui.',
    adrHow:
      'Unified pnpm-workspace.yaml (pnpm 12 allowBuilds) and turbo.json with build, lint, typecheck, test, and dev pipelines backed by shared Zod contracts.',
  },
  {
    id: 'jwt-httponly-rbac',
    adrNumber: 2,
    name: 'Full Auth: HttpOnly JWT, Rotating Refresh & OAuth PKCE',
    category: 'Backend',
    scope: 'Web ↔ API',
    level: 'Core',
    summary:
      'Production auth: async scrypt, 6-digit OTP, 15m zero-PII JWT + 7d Rotating Refresh with Reuse Detection, Google & GitHub OAuth PKCE, and RBAC.',
    adrWhy:
      'LocalStorage JWTs are vulnerable to XSS, while long-lived stateless JWTs cannot be instantly revoked. Pairing a 15m HttpOnly Access JWT with a 7d rolling Refresh token in Redis/Postgres and server-side OAuth PKCE S256 blocks XSS, CSRF, Replay, and Pre-Hijacking.',
    adrWhere:
      'End-to-end across apps/api (AuthModule + OAuthController + JwtRolesGuard) and apps/web (Edge Web Crypto Proxy + Silent Refresh).',
    adrHow:
      'Async crypto.scrypt + OTP email verification via HTTPS MailModule (Brevo), 15m HS256 kb_access_token (zero email PII) + 7d kb_refresh_token (Lua rotation with Reuse Detection & Zero-SQL auth:revoked:* blacklists), server-side Google OIDC & GitHub OAuth (PKCE S256 + Safe Account Linking), Edge Silent Refresh, and @Roles(GUEST/USER/ADMIN).',
  },
  {
    id: 'nextjs-app-router',
    adrNumber: 3,
    name: 'Next.js 16 (App Router: SSG + SSR + RSC + Edge Proxy)',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary: 'Hybrid rendering for an instant Workfolio CV and an Edge-protected Knowledge Base & Engineering Lab.',
    adrWhy:
      'We simultaneously need top SEO & instant page loads for public routes (SSG) AND strict server-side access verification before rendering protected routes (Edge Proxy + SSR).',
    adrWhere: 'Frontend application apps/web (FSD-Modular + src/proxy.ts).',
    adrHow:
      'SSG (generateStaticParams) for articles and public pages, Edge Proxy (Web Crypto HS256) validating JWT cookies on /knowledge-base*, /system-status*, and /lab*, plus React Server Components with next-intl.',
  },
  {
    id: 'nestjs-modular',
    adrNumber: 4,
    name: 'NestJS 12 ESM (Enterprise Modular)',
    category: 'Backend',
    scope: 'API',
    level: 'Core',
    summary:
      'Enterprise Native ESM backend with Dependency Injection, isolated domain modules, global adapters, and graceful shutdown.',
    adrWhy:
      'Next.js API Routes lose clear boundaries as domains grow. NestJS 12 enforces a predictable request lifecycle (Middleware ➔ Guards ➔ Interceptors ➔ Pipes ➔ Exception Filters), strict DI, and isolated Supertest HTTP E2E verification.',
    adrWhere: 'Backend application apps/api and TCP worker apps/telemetry-ms.',
    adrHow:
      'Isolated domain modules (AI Gateway, Auth, Knowledge, Lab, Telemetry, Admin FinOps, Signed Webhooks) over global ConfigurableModuleBuilder adapters (Prisma, Redis, HTTPS Mail), Helmet + CSRF Origin guard, ZodValidationPipe, 15s TimeoutInterceptor, and enableShutdownHooks().',
  },
  {
    id: 'postgresql-neon-prisma',
    adrNumber: 5,
    name: 'PostgreSQL (Neon.tech) + Prisma 7 ORM',
    category: 'Database & Storage',
    scope: 'Data',
    level: 'Core',
    summary: 'Serverless PostgreSQL with compile-time query safety, Rust-free Wasm client, and In-Memory fallback.',
    adrWhy:
      'PostgreSQL is the industry gold standard, Neon.tech provides serverless Scale-to-Zero Postgres, and Prisma 7 ORM guarantees 100% compile-time query safety without heavy native engine binaries.',
    adrWhere: 'Persistence layer in apps/api/prisma and apps/api/src/prisma/repositories/*.',
    adrHow:
      'Prisma 7 (@prisma/adapter-pg with bounded pg.Pool limits for Neon Scale-to-Zero) and domain repositories (User, AuthSession, UserOAuthAccount, UserOnboardingStep, AuthToken, ArticleMetrics, SystemEventLog) with 100% In-Memory fallback parity and 6-hour housekeeping.',
  },
  {
    id: 'redis-upstash-ioredis',
    adrNumber: 6,
    name: 'Redis (Upstash EU + ioredis)',
    category: 'Database & Storage',
    scope: 'Data',
    level: 'Production',
    summary:
      'Atomic Lua rate limiting, Cache-Aside with TTL Jitter, Sorted Sets Trending Leaderboard, and Zero-SQL session revocation over TLS rediss://.',
    adrWhy:
      'Native ioredis speaks standard RESP TCP/TLS with zero vendor lock-in (local Docker redis:7-alpine and Upstash EU), executes Lua scripts atomically in 1 RTT without TOCTOU races, and fails fast (enableOfflineQueue: false) into bounded In-Memory fallbacks.',
    adrWhere:
      'Global RedisModule (apps/api/src/redis/*) powering Auth, Knowledge, Lab, Telemetry, FinOps, and Webhooks.',
    adrHow:
      'ConfigurableModuleBuilder + unified workfolio: key registry, atomic Lua RedisThrottlerStorage, Cache-Aside (±10% jitter + O(1) versioned invalidation), ZSET Trending Leaderboard, Lua refresh-token rotation with Reuse Detection, instant session blacklists, and single-use OAuth PKCE state (GETDEL).',
  },
  {
    id: 'microservices-sse',
    adrNumber: 7,
    name: '@nestjs/microservices + Server-Sent Events (SSE)',
    category: 'Architecture',
    scope: 'Web ↔ API',
    level: 'Production',
    summary: 'Network-isolated TCP telemetry microservice and reactive real-time HTTP streaming to the browser.',
    adrWhy:
      'Extracting telemetry into a microservice demonstrates Zero-Trust distributed systems design, while SSE (@Sse) is lighter than WebSockets for unidirectional live feeds and reconnects automatically.',
    adrWhere: 'Pipeline connecting apps/api <-> apps/telemetry-ms (:4001) -> apps/web (ref-counted EventSource).',
    adrHow:
      'Asynchronous emit("telemetry.event") over internal TCP with Circuit Breaker, graceful Free-Tier in-process fallback, and RxJS Observable in @Sse("/api/telemetry/stream") with takeUntil(shutdown$) and a 15s heartbeat.',
  },
  {
    id: 'zustand-vs-tanstack-query',
    adrNumber: 8,
    name: 'Zustand vs TanStack Query (v5)',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary: 'Strict separation of server cache state and synchronous client UI state.',
    adrWhy:
      'Mixing API cache and UI state in one global store is an anti-pattern. TanStack Query handles server cache, invalidation, and Optimistic UI, while Zustand (~1 KB) manages synchronous UI state without Context provider overhead.',
    adrWhere: 'In apps/web (shared/store/* and 3-layer domain queries/*).',
    adrHow:
      'Private-base Zustand stores with split actions and explicit atomic hooks (React 19 Compiler safe) for modals, sidebar, and palette (imperative uiStore.getState() in ThemeProvider); TanStack Query manages sessions, metrics, telemetry, and FinOps.',
  },
  {
    id: 'indexeddb-persister',
    adrNumber: 9,
    name: 'IndexedDB + TanStack Query Persister',
    category: 'Database & Storage',
    scope: 'Web',
    level: 'Production',
    summary: 'Offline-First browser database delivering allowlisted cached articles in 0ms (24h TTL).',
    adrWhy:
      'LocalStorage is synchronous (blocking the main thread) and capped at ~5 MB. Offline-First caching requires asynchronous transactional IndexedDB storage paired with a strict security allowlist.',
    adrWhere: 'apps/web/src/shared/providers/query-provider.tsx and the Knowledge Base module.',
    adrHow:
      'Browser singleton QueryClient + idb-keyval with 24h gcTime/maxAge and strict shouldPersistQueryToIndexedDb allowlist restricted to ["knowledge", ...] (auth and live telemetry are never persisted to IndexedDB).',
  },
  {
    id: 'tailwind-radix-storybook',
    adrNumber: 10,
    name: 'Tailwind CSS v4 + Radix UI + Storybook 11',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary:
      'CSS-first design system (@theme inline, 2D Mode × Palette) built on headless Radix UI primitives with Zero-CLS fonts and 100% Storybook 11 coverage.',
    adrWhy:
      'Unlike heavy runtime libraries (MUI/AntD), headless Radix UI primitives + CVA deliver full WAI-ARIA accessibility and zero lock-in, Tailwind v4 native @starting-style and @container eliminate JS animation runtimes, and Storybook 11 enables isolated visual verification.',
    adrWhere: 'Shared package packages/ui (@repo/ui/theme.css) wired into apps/web/src/app/globals.css via @source.',
    adrHow:
      '2D HSL tokens + Zero-CLS Inter/JetBrains Mono/Lora (next/font) + 19/19 @repo/ui primitives with 100% .stories.tsx coverage and automated ui-kit-hygiene.test.ts enforcement.',
  },
  {
    id: 'tanstack-table-compiler',
    adrNumber: 11,
    name: 'TanStack Table v9 & React 19 Compiler',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary:
      'Headless table engine for Tech Radar & Observability, React Compiler auto-memoization, and bundle discipline.',
    adrWhy:
      'TanStack Table handles sorting and multi-filtering math with 100% markup freedom, while babel-plugin-react-compiler and optimizePackageImports eliminate redundant re-renders and dead client JS.',
    adrWhere: 'TechRadarTable / ObservabilityDataTable (with "use no memo" boundary) and next.config.ts.',
    adrHow:
      'reactCompiler: { compilationMode: "infer" }, optimizePackageImports, @next/bundle-analyzer, and isolated client islands for headless tables.',
  },
  {
    id: 'mdx-webp-d3',
    adrNumber: 12,
    name: 'Zero-Eval MDX + Shiki v4 + WebP + D3.js',
    category: 'Frontend',
    scope: 'Web',
    level: 'Production',
    summary: 'CSP-safe server-rendered MDX engine (zero unsafe-eval), dual-theme Shiki, and lazy D3.js graphs.',
    adrWhy:
      'Traditional MDX runners rely on eval/new Function and break strict CSP. A server HAST pipeline renders articles, directives, and Shiki highlighting with 0 KB extra client JS while lazy-loading D3.js and WebP assets.',
    adrWhere: 'apps/web/src/entities/knowledge-content/lib/*, /, /knowledge-base/*, and /lab/*.',
    adrHow:
      'remark/rehype -> hast-util-to-jsx-runtime, server-side Shiki v4 with mtimeMs caching, Zero-JS :::qa/:::details accordions, WebP next/image, and lazy next/dynamic({ ssr: false }) for D3.js.',
  },
  {
    id: 'next-intl-mdx-i18n',
    adrNumber: 13,
    name: 'next-intl (RSC i18n) + Multilingual MDX (EN / UA / RU)',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary: 'Multilingual routing (EN default + UA / RU) with 100% SSG preservation and domain-split dictionaries.',
    adrWhy:
      'The Workfolio CV and Engineering Knowledge Base must seamlessly serve international recruiters (EN) and regional engineering teams (UA / RU) without sacrificing SSG, SEO, or unified article metrics.',
    adrWhere: 'apps/web/src/shared/i18n/*, apps/web/messages/{en,ru,uk}/*.json, and apps/web/content/*.{en,uk,ru}.mdx.',
    adrHow:
      'Native next/root-params, localePrefix: "as-needed" (uk -> /ua), server-side pickIntlMessages dictionary slicing, automated messages-parity.test.ts CI guard, and automatic .en.mdx fallback.',
  },
  {
    id: 'rhf-zod',
    adrNumber: 14,
    name: 'React Hook Form + Zod v4',
    category: 'Frontend',
    scope: 'Web ↔ API',
    level: 'Core',
    summary: 'Zero-rerender forms with a single end-to-end validation schema across client and server.',
    adrWhy:
      'React Hook Form uses uncontrolled inputs via refs to avoid full-form re-renders on keystrokes, while Zod v4 infers static TypeScript types from a single runtime schema.',
    adrWhere: 'AuthModal, /auth/* pages, and ZodValidationPipe in NestJS.',
    adrHow:
      'Auth schemas (RegisterSchema, LoginSchema, VerifyEmailSchema, ResetPasswordSchema) in packages/shared-schemas wired via @hookform/resolvers/zod on web and ZodValidationPipe on API.',
  },
  {
    id: 'sentry-posthog',
    adrNumber: 15,
    name: 'Sentry v11 + PostHog EU Observability',
    category: 'DevOps & DX',
    scope: 'Web ↔ API',
    level: 'Production',
    summary:
      'Fullstack 5xx error tracing, Privacy-First user analytics, Session Replays, and Telegram Admin Ops alerts.',
    adrWhy:
      'Running production without observability is flying blind, and AdBlockers drop ~70% of direct Sentry/PostHog traffic. Same-origin proxies preserve strict CSP while dual-layer PII scrubbing keeps tokens and emails out of telemetry.',
    adrWhere: 'Integrated across apps/web (/monitoring, /ingest) and apps/api (instrument.ts, WebhooksModule).',
    adrHow:
      'Sentry v11 (same-origin /monitoring + early ESM --import, 5xx-only filter, secret scrubbing), PostHog EU (/ingest, identified_only by UUID, maskAllInputs: true, Replay links attached to Sentry), and signed HMAC-SHA256 webhooks to Telegram Admin Ops.',
  },
  {
    id: 'ts-biome-lefthook',
    adrNumber: 16,
    name: 'TypeScript 7 + Biome.js + Lefthook + Vitest/Playwright',
    category: 'DevOps & DX',
    scope: 'Monorepo',
    level: 'Core',
    summary:
      'Rust-powered linting in ~50ms, pre-commit gates, and a 4-tier QA pyramid (Vitest + MSW + Supertest + live DB + Playwright).',
    adrWhy:
      'ESLint + Prettier is slow, and Jest/ts-jest are incompatible with TypeScript 7 and NestJS 12 ESM. Biome.js replaces both, Lefthook guards commits, and Vitest + MSW + Supertest + Playwright automate every QA layer in CI.',
    adrWhere:
      'Globally across all workspace packages (tsconfig.base.json, biome.json, lefthook.yml, GitHub Actions CI).',
    adrHow:
      'strict + noUncheckedIndexedAccess + exactOptionalPropertyTypes + noNonNullAssertion + noImportCycles; Vitest (jsdom/MSW + unplugin-swc/Supertest), live Postgres/Redis db-integration, and Playwright POM (data-testid).',
  },
  {
    id: 'docker-multistage',
    adrNumber: 17,
    name: 'Docker (Multi-stage + turbo prune) & $0/mo Cloud FinOps',
    category: 'DevOps & DX',
    scope: 'Cloud / CI',
    level: 'Production',
    summary: '3-stage Alpine non-root images, dual Compose, and hard Free-Tier cloud FinOps guardrails.',
    adrWhy:
      'Guarantees environment parity, minimal image sizes via turbo prune, and predictable 24/7 operation across Vercel + Render + Neon + Upstash within $0/mo limits without OOMs or quota burn.',
    adrWhere: 'docker/*.Dockerfile, docker-compose*.yml, and cloud production configs.',
    adrHow:
      'pruner -> builder -> runner (node:24-alpine), hardened docker-compose.prod.yml (read_only, cap_drop: ALL), NODE_OPTIONS=--max-old-space-size=384, @SkipThrottle() /api/health (0 SQL / 0 Redis), and external cron-job.org GET.',
  },
  {
    id: 'ai-native-context-governance',
    adrNumber: 18,
    name: 'AI-Native Workflow & Context Governance (AGENTS.md + CI Guardrails)',
    category: 'DevOps & DX',
    scope: 'Monorepo',
    level: 'Production',
    summary:
      'Cascading AGENTS.md + .agents/ context router, CI hygiene guardrails against LLM drift/hallucinations, and explicit Human Architect Ownership.',
    adrWhy:
      'Unconstrained AI agents hallucinate outdated patterns (middleware.ts, localStorage JWTs, raw <button> tags), while bloated monolithic prompt docs trigger context rot, code contradictions, and wasted tokens.',
    adrWhere:
      'Root AGENTS.md, domain-scoped .agents/ specs, colocated playbooks (messages/AGENTS.md, interactive-labs/AGENTS.md), /llms.txt, and Vitest guard agents-docs-hygiene.test.ts.',
    adrHow:
      'Progressive Disclosure (always-on AGENTS.md <= 10.5 KB -> load 1 domain doc per task), 1 domain = 1 source of truth, Single-Locale First Audit for MDX, automated CI path/budget/legacy-term checks with scoped apps/web/turbo.json, and Stop & Ask boundaries.',
  },
  {
    id: 'ai-gateway-multi-llm',
    adrNumber: 19,
    name: 'Provider-Agnostic AI Gateway ($0/mo Multi-LLM & Anti-Abuse)',
    category: 'Architecture',
    scope: 'Web ↔ API',
    level: 'Production',
    summary:
      'Zero-dependency native-fetch AI concierge with multi-LLM failover, Turnstile & anti-VPN protection, 6-key Redis Lua quotas, and BM25 grounding.',
    adrWhy:
      'Heavy AI SDKs add NestJS 12 ESM friction while paid vector RAG wakes Neon Scale-to-Zero and breaks $0/mo limits. Owning a thin Strategy Pattern gateway over OpenAI-compatible free tiers gives deterministic control over SSE streaming, failover, privacy isolation, and FinOps caps.',
    adrWhere:
      'Backend apps/api/src/modules/ai/* (AiGatewayService + AiProviderRegistry), shared contracts in packages/shared-schemas/src/ai.schema.ts, and lazy UI in apps/web/src/features/ai-assistant/*.',
    adrHow:
      'Built a thin native Node 24 fetch adapter across four free-tier providers (Groq, OpenRouter :free, Cloudflare Workers AI, and NVIDIA NIM) with automatic failover down to a local offline fallback. Transient spikes (429/5xx) trip a 60s circuit breaker, while fatal config or model-deprecation errors (400/401/403/404) open a 15m circuit with a once-daily Telegram #alerts notice. Protection and $0/mo discipline are enforced by Cloudflare Turnstile, an HttpOnly zero-PII guest cookie, atomic Redis Lua quotas (3/day guest, 10/day signed-in, 180/day global cap), MiniSearch BM25 grounding with an off-topic guard, and a lazy 0 KB UI widget with Sentry prompt scrubbing.',
  },
] as const

export const TECH_RADAR_ITEMS_UK: readonly TechRadarItem[] = [
  {
    id: 'pnpm-turborepo',
    adrNumber: 1,
    name: 'pnpm + Turborepo',
    category: 'Architecture',
    scope: 'Monorepo',
    level: 'Core',
    summary: 'Монорепозиторій із суворою ізоляцією залежностей, спільними Zod-контрактами та кешуванням пайплайнів.',
    adrWhy:
      'Усуває розсинхронізацію типів між Next.js та NestJS. pnpm заощаджує до 70% місця завдяки hard links і захищає від фантомних залежностей, а Turborepo дає кешування збірки та паралельний запуск.',
    adrWhere:
      'У корені проєкту: об’єднує apps/web, apps/api, apps/telemetry-ms та пакети packages/shared-schemas, packages/ui.',
    adrHow:
      'Єдиний pnpm-workspace.yaml (allowBuilds стандарту pnpm 12) та turbo.json із пайплайнами build, lint, typecheck, test, dev та спільними Zod-контрактами.',
  },
  {
    id: 'jwt-httponly-rbac',
    adrNumber: 2,
    name: 'Full Auth: HttpOnly JWT, Rotating Refresh & OAuth PKCE',
    category: 'Backend',
    scope: 'Web ↔ API',
    level: 'Core',
    summary:
      'Бойова автентифікація: async scrypt, 6-значний OTP, 15m zero-PII JWT + 7d Rotating Refresh із Reuse Detection, Google & GitHub OAuth PKCE та RBAC.',
    adrWhy:
      'Токени в LocalStorage вразливі до XSS, а довгоживучі stateless JWT неможливо миттєво відкликати. Зв’язка короткого 15m HttpOnly Access JWT + 7d rolling Refresh у Redis/Postgres та серверного OAuth PKCE S256 закриває XSS, CSRF, Replay і Pre-Hijacking.',
    adrWhere:
      'Наскрізна зв’язка apps/api (AuthModule + OAuthController + JwtRolesGuard) та apps/web (Edge Web Crypto Proxy + Silent Refresh).',
    adrHow:
      'Async crypto.scrypt + OTP-верифікація через HTTPS MailModule (Brevo), 15m HS256 kb_access_token (без email PII) + 7d kb_refresh_token (Lua-ротація з Reuse Detection і Zero-SQL відкликанням auth:revoked:*), серверні Google OIDC & GitHub OAuth (PKCE S256 + Safe Account Linking), Edge Silent Refresh і @Roles(GUEST/USER/ADMIN).',
  },
  {
    id: 'nextjs-app-router',
    adrNumber: 3,
    name: 'Next.js 16 (App Router: SSG + SSR + RSC + Edge Proxy)',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary: 'Гібридний рендеринг для миттєвого Workfolio CV та захищеної Бази Знань / Engineering Lab.',
    adrWhy:
      'Одночасно потрібні ідеальне SEO та миттєве завантаження для публічних сторінок (SSG) І сувора серверна перевірка прав доступу до рендеру захищених маршрутів (Edge Proxy + SSR).',
    adrWhere: 'Застосунок apps/web (FSD-Modular + src/proxy.ts).',
    adrHow:
      'SSG (generateStaticParams) для статей і публічних сторінок, Edge Proxy (Web Crypto HS256) для валідації JWT у куках на /knowledge-base*, /system-status*, /lab* та React Server Components без роздування JS-бандла.',
  },
  {
    id: 'nestjs-modular',
    adrNumber: 4,
    name: 'NestJS 12 ESM (Enterprise Modular)',
    category: 'Backend',
    scope: 'API',
    level: 'Core',
    summary:
      'Суворий Enterprise-бекенд на Native ESM із DI-контейнером, доменними модулями, глобальними адаптерами та graceful shutdown.',
    adrWhy:
      'API Routes у Next.js швидко втрачають межі відповідальності при зростанні домену. NestJS 12 дає передбачуваний пайплайн запиту (Middleware ➔ Guards ➔ Interceptors ➔ Pipes ➔ Exception Filters), суворий DI та ізольоване тестування через Supertest.',
    adrWhere: 'Застосунок apps/api та TCP-воркер apps/telemetry-ms.',
    adrHow:
      'Ізольовані доменні модулі (AI Gateway, Auth, Knowledge, Lab, Telemetry, Admin FinOps, Signed Webhooks) поверх глобальних ConfigurableModuleBuilder-адаптерів (Prisma, Redis, HTTPS Mail), Helmet + CSRF Origin Guard, ZodValidationPipe, 15s TimeoutInterceptor та enableShutdownHooks().',
  },
  {
    id: 'postgresql-neon-prisma',
    adrNumber: 5,
    name: 'PostgreSQL (Neon.tech) + Prisma 7 ORM',
    category: 'Database & Storage',
    scope: 'Data',
    level: 'Core',
    summary: 'Serverless PostgreSQL із суворою типобезпекою запитів, Rust-free Wasm-клієнтом та In-Memory fallback.',
    adrWhy:
      'PostgreSQL — індустріальний стандарт, Neon.tech дає безкоштовний Serverless Postgres із Scale-to-Zero, а Prisma 7 ORM гарантує 100% типобезпеку запитів без важких нативних бінарників.',
    adrWhere: 'Шар персистентності в apps/api/prisma та apps/api/src/prisma/repositories/*.',
    adrHow:
      'Prisma 7 (@prisma/adapter-pg із лімітами pg.Pool під Neon Scale-to-Zero) і доменні репозиторії (User, AuthSession, UserOAuthAccount, UserOnboardingStep, AuthToken, ArticleMetrics, SystemEventLog) зі 100% In-Memory fallback та 6-годинним автоочищенням.',
  },
  {
    id: 'redis-upstash-ioredis',
    adrNumber: 6,
    name: 'Redis (Upstash EU + ioredis)',
    category: 'Database & Storage',
    scope: 'Data',
    level: 'Production',
    summary:
      'Атомарний Lua Rate Limiting, Cache-Aside із TTL Jitter, Sorted Sets лідерборд і Zero-SQL відкликання сесій поверх TLS rediss://.',
    adrWhy:
      'Нативний ioredis працює по RESP TCP/TLS без vendor lock-in (локальний Docker redis:7-alpine і хмарний Upstash EU), виконує Lua-скрипти атомарно за 1 RTT без гонок TOCTOU та миттєво деградує в обмежений In-Memory fallback (enableOfflineQueue: false).',
    adrWhere:
      'Глобальний RedisModule (apps/api/src/redis/*), що живить Auth, Knowledge, Lab, Telemetry, FinOps і Webhooks.',
    adrHow:
      'ConfigurableModuleBuilder + реєстр ключів workfolio:, Lua RedisThrottlerStorage, Cache-Aside (±10% jitter + O(1) versioned invalidation), ZSET Trending Leaderboard, Lua-ротація refresh-токенів із Reuse Detection, миттєве відкликання сесій та одноразовий OAuth PKCE state (GETDEL).',
  },
  {
    id: 'microservices-sse',
    adrNumber: 7,
    name: '@nestjs/microservices + Server-Sent Events (SSE)',
    category: 'Architecture',
    scope: 'Web ↔ API',
    level: 'Production',
    summary: 'Ізольований TCP-мікросервіс телеметрії та реактивний real-time стрім у браузер по HTTP.',
    adrWhy:
      'Винесення телеметрії в мікросервіс демонструє розподілену архітектуру із Zero-Trust мережевою ізоляцією, а SSE (@Sse) легший за WebSockets для односпрямованого стрімінгу і сам перепідключається при обриві.',
    adrWhere: 'Зв’язка apps/api <-> apps/telemetry-ms (:4001) -> apps/web (ref-counted EventSource).',
    adrHow:
      'Асинхронні події emit("telemetry.event") по внутрішньому TCP із Circuit Breaker, graceful in-process fallback на Free-Tier та RxJS Observable в @Sse("/api/telemetry/stream") із takeUntil(shutdown$) і пульсом 15с.',
  },
  {
    id: 'zustand-vs-tanstack-query',
    adrNumber: 8,
    name: 'Zustand vs TanStack Query (v5)',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary: 'Суворе розділення серверного кешу та синхронного клієнтського UI-стейту.',
    adrWhy:
      'Змішувати дані з API та UI-стан в одному глобальному сторі — антипатерн. TanStack Query відповідає за кеш, інвалідацію та Optimistic UI, а мікроскопічний Zustand (~1 KB) — за синхронний UI без Context Provider.',
    adrWhere: 'У застосунку apps/web (shared/store/* та 3-шарові доменні queries/*).',
    adrHow:
      'У Zustand — приватний базовий стор із розділеними actions та атомарними хуками (сумісно з React 19 Compiler) для модалок, сайдбару й палітри (імперативний uiStore.getState() у ThemeProvider); у TanStack Query — сесія, метрики, телеметрія й FinOps.',
  },
  {
    id: 'indexeddb-persister',
    adrNumber: 9,
    name: 'IndexedDB + TanStack Query Persister',
    category: 'Database & Storage',
    scope: 'Web',
    level: 'Production',
    summary: 'Offline-First клієнтська БД із суворим allowlist кешування статей за 0 мс (TTL 24 год).',
    adrWhy:
      'LocalStorage синхронний (блокує головний потік) і вміщує лише ~5 МБ. Для Offline-First кешу потрібна асинхронна транзакційна БД IndexedDB із захистом від збереження чутливих auth-сесій.',
    adrWhere: 'apps/web/src/shared/providers/query-provider.tsx та модуль Бази Знань.',
    adrHow:
      'Синглтон QueryClient + idb-keyval із gcTime/maxAge 24 години та суворим allowlist shouldPersistQueryToIndexedDb лише для ["knowledge", ...] (auth і live telemetry ніколи не персистяться в IndexedDB).',
  },
  {
    id: 'tailwind-radix-storybook',
    adrNumber: 10,
    name: 'Tailwind CSS v4 + Radix UI + Storybook 11',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary:
      'CSS-first дизайн-система (@theme inline, 2D Mode × Palette) на базі безголових примітивів Radix UI із Zero-CLS шрифтами та 100% покриттям у Storybook 11.',
    adrWhy:
      'На відміну від важких рантайм-бібліотек (MUI/AntD), безголові примітиви Radix UI + CVA дають повну доступність WAI-ARIA і нульовий lock-in, Tailwind v4 з нативними @starting-style й @container прибирає зайвий JS-рантайм, а Storybook 11 ізольовано перевіряє UI.',
    adrWhere: 'Пакет packages/ui (@repo/ui/theme.css), що підключається в apps/web/src/app/globals.css через @source.',
    adrHow:
      '2D HSL-токени + Zero-CLS Inter/JetBrains Mono/Lora (next/font) + 19/19 примітивів @repo/ui зі 100% покриттям .stories.tsx та автоматичним guard-тестом ui-kit-hygiene.test.ts.',
  },
  {
    id: 'tanstack-table-compiler',
    adrNumber: 11,
    name: 'TanStack Table v9 & React 19 Compiler',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary:
      'Headless-рушій таблиць для Tech Radar і Observability, авто-мемоїзація React Compiler та контроль бандла.',
    adrWhy:
      'TanStack Table бере на себе математику сортування й мульти-фільтрації при 100% контролі верстки, а babel-plugin-react-compiler та optimizePackageImports прибирають зайві ререндери й мертвий JS-код.',
    adrWhere: 'Таблиці TechRadarTable / ObservabilityDataTable (із межею "use no memo") та next.config.ts.',
    adrHow:
      'reactCompiler: { compilationMode: "infer" }, optimizePackageImports, @next/bundle-analyzer та ізольовані client-острови для headless-таблиць.',
  },
  {
    id: 'mdx-webp-d3',
    adrNumber: 12,
    name: 'Zero-Eval MDX + Shiki v4 + WebP + D3.js',
    category: 'Frontend',
    scope: 'Web',
    level: 'Production',
    summary: 'CSP-безпечний серверний MDX-рушій (без unsafe-eval), dual-theme Shiki та ліниві графіки D3.js.',
    adrWhy:
      'Класичні MDX-ранери використовують eval/new Function і ламають суворий CSP. Серверний HAST-пайплайн рендерить статті, директиви й підсвітку Shiki з 0 KB зайвого JS, а D3.js і WebP підключаються точково.',
    adrWhere: 'apps/web/src/entities/knowledge-content/lib/*, /, /knowledge-base/* та /lab/*.',
    adrHow:
      'remark/rehype -> hast-util-to-jsx-runtime, серверний Shiki v4 із mtimeMs-кешем, Zero-JS директиви :::qa/:::details, WebP next/image та lazy next/dynamic({ ssr: false }) для D3.js.',
  },
  {
    id: 'next-intl-mdx-i18n',
    adrNumber: 13,
    name: 'next-intl (RSC i18n) + Multilingual MDX (EN / UA / RU)',
    category: 'Frontend',
    scope: 'Web',
    level: 'Core',
    summary: 'Мультимовна маршрутизація (EN за замовчуванням + UA / RU) зі 100% SSG та доменними словниками.',
    adrWhy:
      'Портфоліо та інженерна база знань мають однаково зручно читатися міжнародними рекрутерами (EN) та локальними командами (UA / RU) без втрати SSG, SEO та спільних метрик статей.',
    adrWhere: 'apps/web/src/shared/i18n/*, apps/web/messages/{en,ru,uk}/*.json та apps/web/content/*.{en,uk,ru}.mdx.',
    adrHow:
      'Нативний next/root-params, localePrefix: "as-needed" (uk -> /ua), серверна нарізка словників pickIntlMessages, автоматичний CI-тест паритету messages-parity.test.ts та fallback на .en.mdx.',
  },
  {
    id: 'rhf-zod',
    adrNumber: 14,
    name: 'React Hook Form + Zod v4',
    category: 'Frontend',
    scope: 'Web ↔ API',
    level: 'Core',
    summary: 'Форми без зайвих ререндерів та єдина наскрізна схема валідації клієнт + сервер.',
    adrWhy:
      'React Hook Form працює на некерованих інпутах через ref без ререндеру всієї форми на кожне натискання клавіші, а Zod v4 дає виведення TS-типів з однієї рантайм-схеми.',
    adrWhere: 'AuthModal, сторінки /auth/* та ZodValidationPipe у NestJS.',
    adrHow:
      'Auth-схеми (RegisterSchema, LoginSchema, VerifyEmailSchema, ResetPasswordSchema) у packages/shared-schemas підключені на фронті через @hookform/resolvers/zod і на беку через ZodValidationPipe.',
  },
  {
    id: 'sentry-posthog',
    adrNumber: 15,
    name: 'Sentry v11 + PostHog EU Observability',
    category: 'DevOps & DX',
    scope: 'Web ↔ API',
    level: 'Production',
    summary:
      'Fullstack трасування 5xx-помилок, Privacy-First продуктова аналітика, Session Replays та алерти в Telegram.',
    adrWhy:
      'Продакшен без спостережуваності — сліпий політ, а прямі запити до Sentry/PostHog ріжуться AdBlock у ~70% розробників. Same-origin тунелі зберігають жорсткий CSP, а двошарове очищення PII виключає витік токенів і email.',
    adrWhere: 'Наскрізна інтеграція в apps/web (/monitoring, /ingest) та apps/api (instrument.ts, WebhooksModule).',
    adrHow:
      'Sentry v11 (same-origin /monitoring + ранній ESM --import, 5xx-only фільтр і scrubbing секретів), PostHog EU (/ingest, identified_only за UUID, maskAllInputs: true, посилання на Replay у Sentry) та підписані HMAC-SHA256 вебхуки в Telegram Admin Ops.',
  },
  {
    id: 'ts-biome-lefthook',
    adrNumber: 16,
    name: 'TypeScript 7 + Biome.js + Lefthook + Vitest/Playwright',
    category: 'DevOps & DX',
    scope: 'Monorepo',
    level: 'Core',
    summary:
      'Лінтинг на Rust за ~50 мс, pre-commit гейти та 4-рівнева піраміда тестів (Vitest + MSW + Supertest + live DB + Playwright).',
    adrWhy:
      'Зв’язка ESLint + Prettier повільна, а Jest/ts-jest несумісні з TypeScript 7 та NestJS 12 ESM. Biome.js закриває стиль за мілісекунди, Lefthook тримає локальний гейт, а Vitest + MSW + Supertest + Playwright автоматизують усі шари перевірки в CI.',
    adrWhere: 'Глобально в усіх пакетах монорепозиторію (tsconfig.base.json, biome.json, lefthook.yml, CI).',
    adrHow:
      'strict + noUncheckedIndexedAccess + exactOptionalPropertyTypes + noNonNullAssertion + noImportCycles; Vitest (jsdom/MSW та unplugin-swc/Supertest), live Postgres/Redis db-integration і Playwright POM (data-testid).',
  },
  {
    id: 'docker-multistage',
    adrNumber: 17,
    name: 'Docker (Multi-stage + turbo prune) & $0/mo Cloud FinOps',
    category: 'DevOps & DX',
    scope: 'Cloud / CI',
    level: 'Production',
    summary: '3-ступеневі образи Alpine (non-root), dual Compose та жорсткі FinOps-ліміти хмарного Free-Tier.',
    adrWhy:
      'Гарантує ідентичність середовищ, мінімальний розмір образів через turbo prune та передбачувану роботу бойового стека (Vercel + Render + Neon + Upstash) у межах $0/міс без OOM та спалювання квот.',
    adrWhere: 'docker/*.Dockerfile, docker-compose*.yml та хмарні конфіги prod.',
    adrHow:
      'Етапи pruner -> builder -> runner (node:24-alpine), hardened docker-compose.prod.yml (read_only, cap_drop: ALL), NODE_OPTIONS=--max-old-space-size=384, @SkipThrottle() на /api/health (0 SQL / 0 Redis) та зовнішній cron-job.org GET.',
  },
  {
    id: 'ai-native-context-governance',
    adrNumber: 18,
    name: 'AI-Native Workflow & Context Governance (AGENTS.md + CI Guardrails)',
    category: 'DevOps & DX',
    scope: 'Monorepo',
    level: 'Production',
    summary:
      'Каскадний роутер контексту AGENTS.md + .agents/, CI-гард проти галюцинацій/дрейфу та чіткі межі Human Architect Ownership.',
    adrWhy:
      'Необмежені AI-агенти галюцинують застарілі патерни (middleware.ts, localStorage JWT, нативні <button>), а роздуті монолітні промпт-файли спричиняють context rot, суперечності з кодом і зайву витрату токенів.',
    adrWhere:
      'Кореневий AGENTS.md, доменні спеки .agents/, локальні плейбуки (messages/AGENTS.md, interactive-labs/AGENTS.md), /llms.txt та Vitest-гард agents-docs-hygiene.test.ts.',
    adrHow:
      'Progressive Disclosure (always-on AGENTS.md <= 10.5 KB -> завантаження лише 1 доменного файлу), 1 домен = 1 джерело правди, Single-Locale First Audit для MDX, автоматичний CI-гард шляхів/бюджету/legacy-термінів зі scoped apps/web/turbo.json та явні межі Stop & Ask.',
  },
  {
    id: 'ai-gateway-multi-llm',
    adrNumber: 19,
    name: 'Provider-Agnostic AI Gateway ($0/mo Multi-LLM & Anti-Abuse)',
    category: 'Architecture',
    scope: 'Web ↔ API',
    level: 'Production',
    summary:
      'Zero-dependency AI-консьєрж на нативному fetch із Multi-LLM failover, захистом від ботів/VPN, 6-ключовими Lua-квотами та BM25-граундингом.',
    adrWhy:
      'Важкі AI SDK додають ризики конфліктів із NestJS 12 ESM, а платний Vector RAG будить Neon Scale-to-Zero й порушує бюджет $0/міс. Власний Strategy Pattern поверх OpenAI-сумісних провайдерів дає повний контроль над SSE-стримінгом, квотами, приватністю та деградацією.',
    adrWhere:
      'Модуль apps/api/src/modules/ai/* (AiGatewayService + AiProviderRegistry), SSoT у packages/shared-schemas/src/ai.schema.ts та лінивий UI apps/web/src/features/ai-assistant/*.',
    adrHow:
      'Замість важких SDK написано тонкий адаптер на нативному Node 24 fetch для 4 безкоштовних провайдерів (Groq, OpenRouter :free, Cloudflare Workers AI та NVIDIA NIM) з автоматичним failover до локального офлайн-адаптера. Тимчасові збої (429/5xx) ізолюються на 60 секунд, а фатальні помилки на кшталт видаленої моделі (400/401/403/404) — на 15 хвилин із добовим алертом у Telegram #alerts. Захист і бюджет $0/міс тримають Cloudflare Turnstile, HttpOnly cookie kb_ai_guest_id без PII, атомарні квоти в Redis Lua (3/день гість, 10/день після входу, загальна стеля 180/день), пошук по публічних даних на MiniSearch BM25 із відсіканням оффтопу та лінивий UI-віджет з очищенням промптів у Sentry.',
  },
] as const

export const TECH_RADAR_ITEMS: readonly TechRadarItem[] = TECH_RADAR_ITEMS_EN
export const TECH_RADAR_COUNT = TECH_RADAR_ITEMS_EN.length

export function getTechRadarItems(locale: SupportedLocale = 'en'): readonly TechRadarItem[] {
  if (locale === 'uk') {
    return TECH_RADAR_ITEMS_UK
  }
  if (locale === 'ru') {
    return TECH_RADAR_ITEMS_RU
  }
  return TECH_RADAR_ITEMS_EN
}
