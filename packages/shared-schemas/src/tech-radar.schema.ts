import { z } from 'zod'
import type { SupportedLocale } from './locale.schema.js'

export const TechCategoryEnum = z.enum(['Frontend', 'Backend', 'Database & Storage', 'DevOps & DX', 'Architecture'])
export type TechCategory = z.infer<typeof TechCategoryEnum>

export const TechLevelEnum = z.enum(['Core', 'Production', 'Experimental'])
export type TechLevel = z.infer<typeof TechLevelEnum>

export const TechRadarItemSchema = z.object({
  id: z.string().min(1),
  adrNumber: z.number().int().positive(),
  name: z.string().min(1),
  category: TechCategoryEnum,
  experienceYears: z.number().positive(),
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
    experienceYears: 4,
    level: 'Core',
    summary: 'Монорепозиторий с жесткой изоляцией зависимостей и кэшированием пайплайнов.',
    adrWhy:
      'Устраняет рассинхронизацию типов между Next.js и NestJS. pnpm экономит до 70% места за счет hard links и защищает от фантомных зависимостей, а Turborepo дает кэширование сборки и параллельный запуск.',
    adrWhere:
      'В корне проекта: объединяет apps/web, apps/api, apps/telemetry-ms и пакеты packages/shared-schemas, packages/ui.',
    adrHow:
      'Единый pnpm-workspace.yaml и turbo.json с пайплайнами build, lint, typecheck, dev и общими Zod-контрактами.',
  },
  {
    id: 'ts-biome-lefthook',
    adrNumber: 2,
    name: 'TypeScript (Strict) + Biome.js + Lefthook + Vitest/Playwright',
    category: 'DevOps & DX',
    experienceYears: 5,
    level: 'Core',
    summary:
      'Линтинг и форматирование на Rust за ~50 мс, pre-commit гейты и 3-уровневая пирамида тестов (Vitest + Supertest + Playwright).',
    adrWhy:
      'Связка ESLint + Prettier медленная, а Jest/ts-jest несовместимы с TypeScript 7 и NestJS 12 ESM. Biome.js закрывает стиль за миллисекунды, Lefthook держит локальный гейт, а Vitest (нативный ESM + SWC) + MSW + Supertest + Playwright автоматизируют unit, integration и E2E-проверки в CI.',
    adrWhere:
      'Глобально во всех пакетах и приложениях монорепозитория (git commit, Vitest проекты и GitHub Actions CI).',
    adrHow:
      'В tsconfig.base.json включены strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes; lefthook.yml гоняет biome + typecheck; Vitest (jsdom/MSW на фронте и unplugin-swc/Supertest на бэке) + Playwright POM (data-testid) в Stage 1/2 CI.',
  },
  {
    id: 'nextjs-app-router',
    adrNumber: 3,
    name: 'Next.js (App Router: SSG + SSR + RSC)',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Гибридный рендеринг для мгновенного Workfolio CV и защищенной Базы Знаний.',
    adrWhy:
      'Одновременно нужны идеальное SEO и мгновенная загрузка для CV + статей (SSG) И строгая серверная проверка прав доступа до рендера страницы (Edge Proxy + SSR).',
    adrWhere: 'Приложение apps/web.',
    adrHow:
      'SSG (generateStaticParams) для статей, Edge Proxy для валидации JWT в куках на /knowledge-base/* и React Server Components без раздувания JS-бандла.',
  },
  {
    id: 'zustand-vs-tanstack-query',
    adrNumber: 4,
    name: 'Zustand vs TanStack Query (v5)',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Строгое разделение серверного кэша и синхронного клиентского UI-стейта.',
    adrWhy:
      'Смешивать данные из API и UI-состояние в одном глобальном сторе — антипаттерн. TanStack Query отвечает за кэш, инвалидацию и Optimistic UI, а микроскопический Zustand (~1 KB) — за синхронный UI без Context Provider.',
    adrWhere: 'В приложении apps/web (shared/store/* и доменные queries/*).',
    adrHow:
      'В Zustand хранятся модалки, состояние сайдбара, палитра (с императивной синхронизацией useUIStore.getState() в ThemeProvider) и фильтры D3.js; в TanStack Query — профиль сессии и метрики статей.',
  },
  {
    id: 'indexeddb-persister',
    adrNumber: 5,
    name: 'IndexedDB + TanStack Query Persister',
    category: 'Database & Storage',
    experienceYears: 3,
    level: 'Production',
    summary: 'Offline-First клиентская БД с мгновенной отдачей статей за 0 мс (TTL 24ч).',
    adrWhy:
      'LocalStorage синхронный (блокирует главный поток) и вмещает всего ~5 МБ. Для Offline-First кэша нужна асинхронная транзакционная БД IndexedDB.',
    adrWhere: 'Ядро провайдеров и модуль Базы Знаний в apps/web.',
    adrHow: 'Подключен @tanstack/react-query-persist-client + адаптер idb-keyval с политикой gcTime / maxAge 24 часа.',
  },
  {
    id: 'rhf-zod',
    adrNumber: 6,
    name: 'React Hook Form + Zod',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Формы без лишних ререндеров и единая сквозная схема валидации клиент + сервер.',
    adrWhy:
      'React Hook Form работает на неуправляемых инпутах через ref без ререндера всей формы на каждое нажатие клавиши, а Zod дает вывод TS-типов из одной схемы.',
    adrWhere: 'Модальное окно Auth (вход/регистрация/сброс пароля), фильтры и валидация DTO в NestJS.',
    adrHow:
      'Auth-схемы (RegisterSchema, LoginSchema, ResetPasswordSchema) в packages/shared-schemas подключены на фронте через @hookform/resolvers/zod и на бэке через ZodValidationPipe.',
  },
  {
    id: 'tailwind-radix-storybook',
    adrNumber: 7,
    name: 'Tailwind CSS v4 + Radix UI + Storybook 11',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary:
      'CSS-first дизайн-система (@theme inline, 2D Mode × Palette) на базе безголовых примитивов Radix UI с Zero-CLS шрифтами и 100% покрытием в Storybook 11.',
    adrWhy:
      'В отличие от тяжелых рантайм-библиотек (MUI/AntD), безголовые примитивы Radix UI + CVA (по принципу владения исходным кодом в стиле shadcn) дают полную доступность WAI-ARIA и нулевой lock-in, Tailwind v4 с нативными @starting-style и @container убирает лишний JS-рантайм, а Storybook 11 изолированно проверяет UI.',
    adrWhere: 'Пакет packages/ui (@repo/ui/theme.css), подключаемый в apps/web/src/app/globals.css через @source.',
    adrHow:
      '2D HSL-токены + Zero-CLS Inter/JetBrains Mono/Lora (next/font) + все примитивы @repo/ui на Radix UI имеют 100% покрытие .stories.tsx в Storybook 11.',
  },
  {
    id: 'tanstack-table-compiler',
    adrNumber: 8,
    name: 'TanStack Table & React 19 Compiler',
    category: 'Frontend',
    experienceYears: 3,
    level: 'Core',
    summary: 'Headless-движок таблиц для Tech Radar, авто-мемоизация React Compiler и агрессивный Tree-Shaking.',
    adrWhy:
      'TanStack Table берет на себя математику сортировки и мульти-фильтрации при 100% контроле верстки, а babel-plugin-react-compiler и optimizePackageImports устраняют лишние ререндеры и мертвый JS-код.',
    adrWhere: 'Матрица навыков Tech Radar на странице CV и конфигурация reactCompiler: true в next.config.ts.',
    adrHow:
      'Таблица с фильтрами и ADR-инспектором на главной странице + авто-мемоизация React 19 Compiler и @next/bundle-analyzer.',
  },
  {
    id: 'mdx-webp-d3',
    adrNumber: 9,
    name: 'MDX + WebP + D3.js',
    category: 'Frontend',
    experienceYears: 3,
    level: 'Production',
    summary: 'Интерактивные инженерные статьи с живыми графами D3.js и оптимизированной графикой WebP.',
    adrWhy:
      'MDX позволяет рендерить внутри текста статей живые React-компоненты и интерактивные SVG-симуляции D3.js, а WebP сжимает изображения на 30–50% лучше PNG/JPEG.',
    adrWhere: 'Раздел /knowledge-base/[category]/[slug] в apps/web.',
    adrHow:
      'Zero-Eval HAST-пайплайн с dual-theme подсветкой Shiki v4, адаптивными WebP-галереями и лениво загружаемыми интерактивными D3.js-визуализациями рендера React и потоков архитектуры.',
  },
  {
    id: 'nestjs-modular',
    adrNumber: 10,
    name: 'NestJS 12 ESM (Enterprise Modular)',
    category: 'Backend',
    experienceYears: 4,
    level: 'Core',
    summary:
      'Строгий Enterprise-бэкенд на Native ESM с DI-контейнером, доменными модулями, глобальными адаптерами и graceful shutdown.',
    adrWhy:
      'API Routes в Next.js быстро теряют границы ответственности при росте домена. NestJS 12 даёт предсказуемый пайплайн запроса (Middleware ➔ Guards ➔ Interceptors ➔ Pipes ➔ Exception Filters), строгий DI и изолированное тестирование через Supertest.',
    adrWhere: 'Приложение apps/api и TCP-воркер apps/telemetry-ms.',
    adrHow:
      'Изолированные доменные модули (Auth, Knowledge, Telemetry, Admin FinOps, Signed Webhooks) поверх глобальных ConfigurableModuleBuilder-адаптеров (Prisma, Redis, HTTPS Mail), Helmet + CSRF Origin Guard, ZodValidationPipe, 15s TimeoutInterceptor и enableShutdownHooks().',
  },
  {
    id: 'jwt-httponly-rbac',
    adrNumber: 11,
    name: 'Full Auth v2: HttpOnly JWT, Rotating Refresh & Google OIDC',
    category: 'Backend',
    experienceYears: 4,
    level: 'Core',
    summary:
      'Боевая аутентификация: async scrypt, 6-значный OTP, 15m zero-PII JWT + 7d Rotating Refresh с Reuse Detection, Google OIDC PKCE и RBAC.',
    adrWhy:
      'Токены в LocalStorage уязвимы к XSS, а долгоживущие stateless JWT невозможно мгновенно отозвать. Связка короткого 15m HttpOnly Access JWT + 7d rolling Refresh в Redis/Postgres и серверного OAuth PKCE S256 закрывает XSS, CSRF, Replay и Pre-Hijacking.',
    adrWhere:
      'Сквозная связка apps/api (AuthModule + OAuthController + JwtRolesGuard) и apps/web (Edge Web Crypto Proxy + Silent Refresh).',
    adrHow:
      'Async crypto.scrypt + OTP-верификация через HTTPS MailModule, 15m HS256 kb_access_token (без email PII) + 7d kb_refresh_token (Lua-ротация с Reuse Detection и Zero-SQL отзывом auth:revoked:*), серверный Google OIDC (PKCE S256 + Safe Account Linking), Edge Silent Refresh и @Roles(GUEST/USER/ADMIN).',
  },
  {
    id: 'postgresql-neon-prisma',
    adrNumber: 12,
    name: 'PostgreSQL (Neon.tech) + Prisma ORM',
    category: 'Database & Storage',
    experienceYears: 4,
    level: 'Core',
    summary: 'Serverless PostgreSQL со строгой типобезопасностью запросов и декларативными миграциями.',
    adrWhy:
      'PostgreSQL — индустриальный стандарт, Neon.tech дает бесплатный Serverless Postgres с масштабированием, а Prisma ORM гарантирует 100% типобезопасность запросов.',
    adrWhere: 'Слой персистентности в apps/api/prisma.',
    adrHow:
      'Prisma 7 (@prisma/adapter-pg с лимитами pg.Pool под Neon Scale-to-Zero) и доменные репозитории (User, AuthSession, UserOAuthAccount, ArticleMetrics, SystemEventLog) со 100% In-Memory fallback и 6-часовой автоочисткой.',
  },
  {
    id: 'microservices-sse',
    adrNumber: 13,
    name: '@nestjs/microservices + Server-Sent Events (SSE)',
    category: 'Architecture',
    experienceYears: 3,
    level: 'Production',
    summary: 'Отдельный микросервис аналитики и реактивный real-time стрим в браузер по HTTP.',
    adrWhy:
      'Вынос телеметрии в микросервис демонстрирует распределенную архитектуру, а SSE (@Sse) легче WebSockets для однонаправленного стриминга и сам переподключается при обрыве.',
    adrWhere: 'Связка apps/api <-> apps/telemetry-ms -> apps/web.',
    adrHow:
      'Асинхронные события emit("telemetry.event") в микросервис и RxJS Observable в @Sse("/api/telemetry/stream") с пульсом 15с.',
  },
  {
    id: 'docker-multistage',
    adrNumber: 14,
    name: 'Docker (Multi-stage + turbo prune)',
    category: 'DevOps & DX',
    experienceYears: 3,
    level: 'Production',
    summary: '3-ступенчатые образы на Alpine под non-root пользователем и запуск стека одной командой.',
    adrWhy:
      'Гарантирует идентичность окружений и минимальный размер образов за счет вырезания только нужных подграфов монорепозитория через turbo prune.',
    adrWhere: 'Папка docker/ и корневой docker-compose.yml.',
    adrHow:
      'Этапы pruner -> builder -> runner (node:24-alpine) и единый docker compose up --build с локальным Postgres.',
  },
  {
    id: 'sentry-posthog',
    adrNumber: 15,
    name: 'Sentry v11 + PostHog EU Observability',
    category: 'DevOps & DX',
    experienceYears: 3,
    level: 'Production',
    summary:
      'Full-stack трассировка 5xx-ошибок, Privacy-First продуктовая аналитика пользователей, Session Replays и алерты в Telegram.',
    adrWhy:
      'Продакшен без наблюдаемости — слепой полёт, а прямые запросы к Sentry/PostHog режутся AdBlock у ~70% разработчиков. Same-origin туннели сохраняют жёсткий CSP, а двухслойная очистка PII исключает утечку токенов и email.',
    adrWhere: 'Сквозная интеграция в apps/web (/monitoring, /ingest) и apps/api (instrument.ts, WebhooksModule).',
    adrHow:
      'Sentry v11 (same-origin /monitoring + ранний ESM --import и 5xx-only фильтр + scrubbing секретов), PostHog EU (/ingest, identified_only по UUID, maskAllInputs: true, ссылка на Replay в Sentry) и подписанные HMAC-SHA256 вебхуки в Telegram Admin Ops.',
  },
  {
    id: 'next-intl-mdx-i18n',
    adrNumber: 16,
    name: 'next-intl (RSC i18n) + Multilingual MDX (EN / UA / RU)',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Мультиязычная маршрутизация (EN по умолчанию + UA / RU) со 100% SSG и локализованными .mdx статьями.',
    adrWhy:
      'Публичное портфолио и инженерная база знаний должны одинаково комфортно читаться международными рекрутерами (EN) и локальными командами (UA / RU) без потери SSG, SEO и единых метрик статей.',
    adrWhere: 'Глобально на всех страницах apps/web (src/i18n/*, src/app/[locale]/*, messages/* и content/*).',
    adrHow:
      'next-intl с localePrefix: "as-needed" и localeDetection: false (чистый URL / всегда открывает EN), переключатель EN | UA | RU в хедере и colocated файлы *.en.mdx, *.uk.mdx, *.ru.mdx с fallback на EN.',
  },
  {
    id: 'redis-upstash-ioredis',
    adrNumber: 17,
    name: 'Redis (Upstash EU + ioredis)',
    category: 'Database & Storage',
    experienceYears: 3,
    level: 'Production',
    summary:
      'Атомарный Lua Rate Limiting, Cache-Aside с TTL Jitter, Sorted Sets лидерборд и Zero-SQL отзыв сессий поверх TLS rediss://.',
    adrWhy:
      'Нативный ioredis говорит по RESP TCP/TLS без vendor lock-in (локальный Docker redis:7-alpine и облачный Upstash EU), исполняет Lua-скрипты атомарно за 1 RTT без гонок TOCTOU и мгновенно деградирует в ограниченный In-Memory fallback (enableOfflineQueue: false).',
    adrWhere: 'Глобальный RedisModule (apps/api/src/redis/*), питающий Auth, Knowledge, Telemetry, FinOps и Webhooks.',
    adrHow:
      'ConfigurableModuleBuilder + реестр ключей workfolio:, Lua RedisThrottlerStorage, Cache-Aside (±10% jitter + O(1) versioned invalidation), ZSET Trending Leaderboard, Lua-ротация refresh-токенов с Reuse Detection, мгновенный отзыв сессий и одноразовый OAuth PKCE state (GETDEL).',
  },
  {
    id: 'ai-native-context-governance',
    adrNumber: 18,
    name: 'AI-Native Workflow & Context Governance (AGENTS.md + CI Guardrails)',
    category: 'DevOps & DX',
    experienceYears: 2,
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
] as const

export const TECH_RADAR_ITEMS_EN: readonly TechRadarItem[] = [
  {
    id: 'pnpm-turborepo',
    adrNumber: 1,
    name: 'pnpm + Turborepo',
    category: 'Architecture',
    experienceYears: 4,
    level: 'Core',
    summary: 'Monorepo with strict dependency isolation and cached build pipelines.',
    adrWhy:
      'Eliminates type drift between Next.js and NestJS. pnpm saves up to 70% disk space via hard links and prevents phantom dependencies, while Turborepo provides incremental caching and parallel task execution.',
    adrWhere:
      'Root workspace orchestrating apps/web, apps/api, apps/telemetry-ms and shared packages/shared-schemas, packages/ui.',
    adrHow:
      'Unified pnpm-workspace.yaml and turbo.json with build, lint, typecheck, and dev pipelines backed by shared Zod contracts.',
  },
  {
    id: 'ts-biome-lefthook',
    adrNumber: 2,
    name: 'TypeScript (Strict) + Biome.js + Lefthook + Vitest/Playwright',
    category: 'DevOps & DX',
    experienceYears: 5,
    level: 'Core',
    summary:
      'Rust-powered linting in ~50ms, pre-commit gates, and a 3-tier QA pyramid (Vitest + MSW + Supertest + Playwright).',
    adrWhy:
      'ESLint + Prettier is slow, and Jest/ts-jest are incompatible with TypeScript 7 and NestJS 12 ESM. Biome.js replaces both, Lefthook guards commits, and Vitest (native ESM + SWC) + MSW + Supertest + Playwright automate unit, integration, and E2E checks in CI.',
    adrWhere:
      'Globally across all workspace packages and apps (git commit, Vitest project graph, and GitHub Actions CI).',
    adrHow:
      'tsconfig.base.json enforces strict/noUncheckedIndexedAccess/exactOptionalPropertyTypes; lefthook.yml runs biome + typecheck; Vitest (jsdom/MSW + unplugin-swc/Supertest) and Playwright POM (data-testid) run in Stage 1/2 CI.',
  },
  {
    id: 'nextjs-app-router',
    adrNumber: 3,
    name: 'Next.js (App Router: SSG + SSR + RSC)',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Hybrid rendering for an instant Workfolio CV and an Edge-protected Knowledge Base.',
    adrWhy:
      'We simultaneously need top SEO & instant page loads for the CV and articles (SSG) AND strict server-side access verification before rendering protected routes (Edge Proxy + SSR).',
    adrWhere: 'Frontend application apps/web.',
    adrHow:
      'SSG (generateStaticParams) for localized MDX articles, Edge Proxy for validating JWT cookies on /knowledge-base/*, and React Server Components with next-intl.',
  },
  {
    id: 'zustand-vs-tanstack-query',
    adrNumber: 4,
    name: 'Zustand vs TanStack Query (v5)',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Strict separation of server cache state and synchronous client UI state.',
    adrWhy:
      'Mixing API cache and UI state in one global store is an anti-pattern. TanStack Query handles server cache, invalidation, and Optimistic UI, while Zustand (~1 KB) manages synchronous UI state without Context provider overhead.',
    adrWhere: 'In apps/web (shared/store/* and domain queries/*).',
    adrHow:
      'Zustand stores modals, sidebar state, palette (synced imperatively via useUIStore.getState() in ThemeProvider), and D3.js filters using atomic selectors; TanStack Query manages visitor session profiles and article metrics.',
  },
  {
    id: 'indexeddb-persister',
    adrNumber: 5,
    name: 'IndexedDB + TanStack Query Persister',
    category: 'Database & Storage',
    experienceYears: 3,
    level: 'Production',
    summary: 'Offline-First browser database delivering cached articles in 0ms (24h TTL).',
    adrWhy:
      'LocalStorage is synchronous (blocking the main thread) and capped at ~5 MB. Offline-First caching requires the asynchronous transactional IndexedDB storage engine.',
    adrWhere: 'Core query provider and Knowledge Base module in apps/web.',
    adrHow:
      'Configured @tanstack/react-query-persist-client with an idb-keyval async adapter and a 24-hour gcTime policy.',
  },
  {
    id: 'rhf-zod',
    adrNumber: 6,
    name: 'React Hook Form + Zod',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Zero-rerender forms with a single end-to-end validation schema across client and server.',
    adrWhy:
      'React Hook Form uses uncontrolled inputs via refs to avoid full-form re-renders on keystrokes, while Zod infers static TypeScript types from a single runtime schema.',
    adrWhere: 'Auth modal (sign in / sign up / password reset), filters, and DTO validation in NestJS.',
    adrHow:
      'Auth schemas (RegisterSchema, LoginSchema, ResetPasswordSchema) in packages/shared-schemas are wired on the frontend via @hookform/resolvers/zod and on the backend via ZodValidationPipe.',
  },
  {
    id: 'tailwind-radix-storybook',
    adrNumber: 7,
    name: 'Tailwind CSS v4 + Radix UI + Storybook 11',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary:
      'CSS-first design system (@theme inline, 2D Mode × Palette) built on headless Radix UI primitives with Zero-CLS fonts and 100% Storybook 11 coverage.',
    adrWhy:
      'Unlike heavy runtime libraries (MUI/AntD), headless Radix UI primitives + CVA (with shadcn-style source ownership) deliver full WAI-ARIA accessibility and zero lock-in, Tailwind v4 native @starting-style and @container eliminate JS animation runtimes, and Storybook 11 enables isolated visual verification.',
    adrWhere: 'Shared package packages/ui (@repo/ui/theme.css) wired into apps/web/src/app/globals.css via @source.',
    adrHow:
      '2D HSL tokens + Zero-CLS Inter/JetBrains Mono/Lora (next/font) + all @repo/ui Radix UI primitives have 100% .stories.tsx coverage in Storybook 11.',
  },
  {
    id: 'tanstack-table-compiler',
    adrNumber: 8,
    name: 'TanStack Table & React 19 Compiler',
    category: 'Frontend',
    experienceYears: 3,
    level: 'Core',
    summary: 'Headless table engine for the Tech Radar, React Compiler auto-memoization, and aggressive tree-shaking.',
    adrWhy:
      'TanStack Table handles sorting and multi-filtering math with 100% markup freedom, while babel-plugin-react-compiler and optimizePackageImports eliminate redundant re-renders and dead client JS.',
    adrWhere: 'Interactive Tech Radar matrix on the CV page and reactCompiler: true in next.config.ts.',
    adrHow:
      'Sortable/filterable ADR matrix with inspector dialogs + React 19 Compiler auto-memoization and @next/bundle-analyzer.',
  },
  {
    id: 'mdx-webp-d3',
    adrNumber: 9,
    name: 'MDX + WebP + D3.js',
    category: 'Frontend',
    experienceYears: 3,
    level: 'Production',
    summary: 'Interactive multilingual engineering articles with live D3.js graphs and WebP imagery.',
    adrWhy:
      'MDX embeds live React components and interactive D3.js SVG simulations directly inside technical prose, while WebP shrinks images by 30–50% over PNG/JPEG.',
    adrWhere: 'Protected /knowledge-base/[category]/[slug] routes in apps/web.',
    adrHow:
      'Zero-Eval HAST pipeline with dual-theme Shiki v4 highlighting, responsive WebP media grids, and lazily loaded interactive D3.js visualizations for React rendering and system architecture.',
  },
  {
    id: 'nestjs-modular',
    adrNumber: 10,
    name: 'NestJS 12 ESM (Enterprise Modular)',
    category: 'Backend',
    experienceYears: 4,
    level: 'Core',
    summary:
      'Enterprise Native ESM backend with Dependency Injection, isolated domain modules, global adapters, and graceful shutdown.',
    adrWhy:
      'Next.js API Routes lose clear boundaries as domains grow. NestJS 12 enforces a predictable request lifecycle (Middleware ➔ Guards ➔ Interceptors ➔ Pipes ➔ Exception Filters), strict DI, and isolated Supertest HTTP E2E verification.',
    adrWhere: 'Backend application apps/api and TCP worker apps/telemetry-ms.',
    adrHow:
      'Isolated domain modules (Auth, Knowledge, Telemetry, Admin FinOps, Signed Webhooks) over global ConfigurableModuleBuilder adapters (Prisma, Redis, HTTPS Mail), Helmet + CSRF Origin guard, ZodValidationPipe, 15s TimeoutInterceptor, and enableShutdownHooks().',
  },
  {
    id: 'jwt-httponly-rbac',
    adrNumber: 11,
    name: 'Full Auth v2: HttpOnly JWT, Rotating Refresh & Google OIDC',
    category: 'Backend',
    experienceYears: 4,
    level: 'Core',
    summary:
      'Production auth: async scrypt, 6-digit OTP, 15m zero-PII JWT + 7d Rotating Refresh with Reuse Detection, Google OIDC PKCE, and RBAC.',
    adrWhy:
      'LocalStorage JWTs are vulnerable to XSS, while long-lived stateless JWTs cannot be instantly revoked. Pairing a 15m HttpOnly Access JWT with a 7d rolling Refresh token in Redis/Postgres and server-side OAuth PKCE S256 blocks XSS, CSRF, Replay, and Pre-Hijacking.',
    adrWhere:
      'End-to-end across apps/api (AuthModule + OAuthController + JwtRolesGuard) and apps/web (Edge Web Crypto Proxy + Silent Refresh).',
    adrHow:
      'Async crypto.scrypt + OTP email verification via HTTPS MailModule, 15m HS256 kb_access_token (zero email PII) + 7d kb_refresh_token (Lua rotation with Reuse Detection & Zero-SQL auth:revoked:* blacklists), server-side Google OIDC (PKCE S256 + Safe Account Linking), Edge Silent Refresh, and @Roles(GUEST/USER/ADMIN).',
  },
  {
    id: 'postgresql-neon-prisma',
    adrNumber: 12,
    name: 'PostgreSQL (Neon.tech) + Prisma ORM',
    category: 'Database & Storage',
    experienceYears: 4,
    level: 'Core',
    summary: 'Serverless PostgreSQL with end-to-end type-safe queries and declarative migrations.',
    adrWhy:
      'PostgreSQL is the industry gold standard, Neon.tech provides serverless autoscaling Postgres, and Prisma ORM guarantees 100% compile-time query safety.',
    adrWhere: 'Persistence layer in apps/api/prisma.',
    adrHow:
      'Prisma 7 (@prisma/adapter-pg with bounded pg.Pool limits for Neon Scale-to-Zero) and domain repositories (User, AuthSession, UserOAuthAccount, ArticleMetrics, SystemEventLog) with 100% In-Memory fallback parity and 6-hour housekeeping.',
  },
  {
    id: 'microservices-sse',
    adrNumber: 13,
    name: '@nestjs/microservices + Server-Sent Events (SSE)',
    category: 'Architecture',
    experienceYears: 3,
    level: 'Production',
    summary: 'Dedicated telemetry microservice and reactive real-time HTTP streaming to the browser.',
    adrWhy:
      'Extracting telemetry into a microservice demonstrates distributed systems design, while SSE (@Sse) is lighter than WebSockets for unidirectional live feeds and reconnects automatically.',
    adrWhere: 'Pipeline connecting apps/api <-> apps/telemetry-ms -> apps/web.',
    adrHow:
      'Asynchronous emit("telemetry.event") over TCP (:4001) and RxJS Observable in @Sse("/api/telemetry/stream") with a 15s heartbeat.',
  },
  {
    id: 'docker-multistage',
    adrNumber: 14,
    name: 'Docker (Multi-stage + turbo prune)',
    category: 'DevOps & DX',
    experienceYears: 3,
    level: 'Production',
    summary: '3-stage Alpine images running as non-root user and 1-command stack orchestration.',
    adrWhy:
      'Guarantees environment parity and minimal image sizes by extracting only the required workspace subgraph via turbo prune.',
    adrWhere: 'docker/ directory and root docker-compose.yml.',
    adrHow: 'pruner -> builder -> runner (node:24-alpine) stages orchestrated via docker compose up --build.',
  },
  {
    id: 'sentry-posthog',
    adrNumber: 15,
    name: 'Sentry v11 + PostHog EU Observability',
    category: 'DevOps & DX',
    experienceYears: 3,
    level: 'Production',
    summary:
      'Full-stack 5xx error tracing, Privacy-First user analytics, Session Replays, and Telegram Admin Ops alerts.',
    adrWhy:
      'Running production without observability is flying blind, and AdBlockers drop ~70% of direct Sentry/PostHog traffic. Same-origin proxies preserve strict CSP while dual-layer PII scrubbing keeps tokens and emails out of telemetry.',
    adrWhere: 'Integrated across apps/web (/monitoring, /ingest) and apps/api (instrument.ts, WebhooksModule).',
    adrHow:
      'Sentry v11 (same-origin /monitoring + early ESM --import, 5xx-only filter, secret scrubbing), PostHog EU (/ingest, identified_only by UUID, maskAllInputs: true, Replay links attached to Sentry), and signed HMAC-SHA256 webhooks to Telegram Admin Ops.',
  },
  {
    id: 'next-intl-mdx-i18n',
    adrNumber: 16,
    name: 'next-intl (RSC i18n) + Multilingual MDX (EN / UA / RU)',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Multilingual routing (EN default + UA / RU) with 100% SSG preservation and colocated .mdx articles.',
    adrWhy:
      'The Workfolio CV and Engineering Knowledge Base must seamlessly serve international recruiters (EN) and regional engineering teams (UA / RU) without sacrificing SSG, SEO, or unified article metrics.',
    adrWhere: 'Globally across all routes in apps/web (src/i18n/*, src/app/[locale]/*, messages/*, and content/*).',
    adrHow:
      'next-intl configured with localePrefix: "as-needed" and localeDetection: false (clean / URL always opens EN), header EN | UA | RU switcher, and colocated *.en.mdx, *.uk.mdx, *.ru.mdx files with automatic EN fallback.',
  },
  {
    id: 'redis-upstash-ioredis',
    adrNumber: 17,
    name: 'Redis (Upstash EU + ioredis)',
    category: 'Database & Storage',
    experienceYears: 3,
    level: 'Production',
    summary:
      'Atomic Lua rate limiting, Cache-Aside with TTL Jitter, Sorted Sets Trending Leaderboard, and Zero-SQL session revocation over TLS rediss://.',
    adrWhy:
      'Native ioredis speaks standard RESP TCP/TLS with zero vendor lock-in (local Docker redis:7-alpine and Upstash EU), executes Lua scripts atomically in 1 RTT without TOCTOU races, and fails fast (enableOfflineQueue: false) into bounded In-Memory fallbacks.',
    adrWhere: 'Global RedisModule (apps/api/src/redis/*) powering Auth, Knowledge, Telemetry, FinOps, and Webhooks.',
    adrHow:
      'ConfigurableModuleBuilder + unified workfolio: key registry, atomic Lua RedisThrottlerStorage, Cache-Aside (±10% jitter + O(1) versioned invalidation), ZSET Trending Leaderboard, Lua refresh-token rotation with Reuse Detection, instant session blacklists, and single-use OAuth PKCE state (GETDEL).',
  },
  {
    id: 'ai-native-context-governance',
    adrNumber: 18,
    name: 'AI-Native Workflow & Context Governance (AGENTS.md + CI Guardrails)',
    category: 'DevOps & DX',
    experienceYears: 2,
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
] as const

export const TECH_RADAR_ITEMS_UK: readonly TechRadarItem[] = [
  {
    id: 'pnpm-turborepo',
    adrNumber: 1,
    name: 'pnpm + Turborepo',
    category: 'Architecture',
    experienceYears: 4,
    level: 'Core',
    summary: 'Монорепозиторій із суворою ізоляцією залежностей та кешуванням пайплайнів.',
    adrWhy:
      'Усуває розсинхронізацію типів між Next.js та NestJS. pnpm заощаджує до 70% місця завдяки hard links і захищає від фантомних залежностей, а Turborepo дає кешування збірки та паралельний запуск.',
    adrWhere:
      'У корені проєкту: об’єднує apps/web, apps/api, apps/telemetry-ms та пакети packages/shared-schemas, packages/ui.',
    adrHow:
      'Єдиний pnpm-workspace.yaml та turbo.json із пайплайнами build, lint, typecheck, dev та спільними Zod-контрактами.',
  },
  {
    id: 'ts-biome-lefthook',
    adrNumber: 2,
    name: 'TypeScript (Strict) + Biome.js + Lefthook + Vitest/Playwright',
    category: 'DevOps & DX',
    experienceYears: 5,
    level: 'Core',
    summary:
      'Лінтинг і форматування на Rust за ~50 мс, pre-commit гейти та 3-рівнева піраміда тестів (Vitest + Supertest + Playwright).',
    adrWhy:
      'Зв’язка ESLint + Prettier повільна, а Jest/ts-jest несумісні з TypeScript 7 та NestJS 12 ESM. Biome.js закриває стиль за мілісекунди, Lefthook тримає локальний гейт, а Vitest (нативний ESM + SWC) + MSW + Supertest + Playwright автоматизують unit, integration та E2E у CI.',
    adrWhere:
      'Глобально в усіх пакетах і застосунках монорепозиторію (git commit, Vitest проєкти та GitHub Actions CI).',
    adrHow:
      'У tsconfig.base.json увімкнено strict/noUncheckedIndexedAccess/exactOptionalPropertyTypes; lefthook.yml запускає biome + typecheck; Vitest (jsdom/MSW + unplugin-swc/Supertest) та Playwright POM (data-testid) працюють у Stage 1/2 CI.',
  },
  {
    id: 'nextjs-app-router',
    adrNumber: 3,
    name: 'Next.js (App Router: SSG + SSR + RSC)',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Гібридний рендеринг для миттєвого Workfolio CV та захищеної Бази Знань.',
    adrWhy:
      'Одночасно потрібні ідеальне SEO та миттєве завантаження для CV + статей (SSG) І сувора серверна перевірка прав доступу до рендеру сторінки (Edge Proxy + SSR).',
    adrWhere: 'Застосунок apps/web.',
    adrHow:
      'SSG (generateStaticParams) для мультимовних статей, Edge Proxy для валідації JWT у куках на /knowledge-base/* та React Server Components без роздування JS-бандла.',
  },
  {
    id: 'zustand-vs-tanstack-query',
    adrNumber: 4,
    name: 'Zustand vs TanStack Query (v5)',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Суворе розділення серверного кешу та синхронного клієнтського UI-стейту.',
    adrWhy:
      'Змішувати дані з API та UI-стан в одному глобальному сторі — антипатерн. TanStack Query відповідає за кеш, інвалідацію та Optimistic UI, а мікроскопічний Zustand (~1 KB) — за синхронний UI без Context Provider.',
    adrWhere: 'У застосунку apps/web (shared/store/* та доменні queries/*).',
    adrHow:
      'У Zustand зберігаються модалки, стан сайдбару, палітра (з імперативною синхронізацією useUIStore.getState() у ThemeProvider) та фільтри D3.js; у TanStack Query — профіль сесії та метрики статей.',
  },
  {
    id: 'indexeddb-persister',
    adrNumber: 5,
    name: 'IndexedDB + TanStack Query Persister',
    category: 'Database & Storage',
    experienceYears: 3,
    level: 'Production',
    summary: 'Offline-First клієнтська БД із миттєвою віддачею статей за 0 мс (TTL 24 год).',
    adrWhy:
      'LocalStorage синхронний (блокує головний потік) і вміщує лише ~5 МБ. Для Offline-First кешу потрібна асинхронна транзакційна БД IndexedDB.',
    adrWhere: 'Ядро провайдерів та модуль Бази Знань в apps/web.',
    adrHow:
      'Підключено @tanstack/react-query-persist-client + адаптер idb-keyval із політикою gcTime / maxAge 24 години.',
  },
  {
    id: 'rhf-zod',
    adrNumber: 6,
    name: 'React Hook Form + Zod',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Форми без зайвих ререндерів та єдина наскрізна схема валідації клієнт + сервер.',
    adrWhy:
      'React Hook Form працює на некерованих інпутах через ref без ререндеру всієї форми на кожне натискання клавіші, а Zod дає виведення TS-типів з однієї схеми.',
    adrWhere: 'Модальне вікно Auth (вхід/реєстрація/скидання пароля), фільтри та валідація DTO в NestJS.',
    adrHow:
      'Auth-схеми (RegisterSchema, LoginSchema, ResetPasswordSchema) у packages/shared-schemas підключені на фронті через @hookform/resolvers/zod і на беку через ZodValidationPipe.',
  },
  {
    id: 'tailwind-radix-storybook',
    adrNumber: 7,
    name: 'Tailwind CSS v4 + Radix UI + Storybook 11',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary:
      'CSS-first дизайн-система (@theme inline, 2D Mode × Palette) на базі безголових примітивів Radix UI із Zero-CLS шрифтами та 100% покриттям у Storybook 11.',
    adrWhy:
      'На відміну від важких рантайм-бібліотек (MUI/AntD), безголові примітиви Radix UI + CVA (за принципом володіння вихідним кодом у стилі shadcn) дають повну доступність WAI-ARIA і нульовий lock-in, Tailwind v4 з нативними @starting-style й @container прибирає зайвий JS-рантайм, а Storybook 11 ізольовано перевіряє UI.',
    adrWhere: 'Пакет packages/ui (@repo/ui/theme.css), що підключається в apps/web/src/app/globals.css через @source.',
    adrHow:
      '2D HSL-токени + Zero-CLS Inter/JetBrains Mono/Lora (next/font) + усі примітиви @repo/ui на Radix UI мають 100% покриття .stories.tsx у Storybook 11.',
  },
  {
    id: 'tanstack-table-compiler',
    adrNumber: 8,
    name: 'TanStack Table & React 19 Compiler',
    category: 'Frontend',
    experienceYears: 3,
    level: 'Core',
    summary: 'Headless-рушій таблиць для Tech Radar, авто-мемоїзація React Compiler та агресивний Tree-Shaking.',
    adrWhy:
      'TanStack Table бере на себе математику сортування й мульти-фільтрації при 100% контролі верстки, а babel-plugin-react-compiler та optimizePackageImports прибирають зайві ререндери й мертвий JS-код.',
    adrWhere: 'Матриця навичок Tech Radar на сторінці CV та конфігурація reactCompiler: true в next.config.ts.',
    adrHow:
      'Таблиця з фільтрами та ADR-діалогами на головній сторінці + авто-мемоїзація React 19 Compiler і @next/bundle-analyzer.',
  },
  {
    id: 'mdx-webp-d3',
    adrNumber: 9,
    name: 'MDX + WebP + D3.js',
    category: 'Frontend',
    experienceYears: 3,
    level: 'Production',
    summary: 'Інтерактивні інженерні статті з живими графами D3.js та оптимізованою графікою WebP.',
    adrWhy:
      'MDX дозволяє рендерити всередині тексту статей живі React-компоненти та інтерактивні SVG-симуляції D3.js, а WebP стискає зображення на 30–50% краще за PNG/JPEG.',
    adrWhere: 'Розділ /knowledge-base/[category]/[slug] в apps/web.',
    adrHow:
      'Zero-Eval HAST-пайплайн із dual-theme підсвіткою Shiki v4, адаптивними WebP-галереями та ліниво завантажуваними інтерактивними D3.js-візуалізаціями рендеру React і потоків архітектури.',
  },
  {
    id: 'nestjs-modular',
    adrNumber: 10,
    name: 'NestJS 12 ESM (Enterprise Modular)',
    category: 'Backend',
    experienceYears: 4,
    level: 'Core',
    summary:
      'Суворий Enterprise-бекенд на Native ESM із DI-контейнером, доменними модулями, глобальними адаптерами та graceful shutdown.',
    adrWhy:
      'API Routes у Next.js швидко втрачають межі відповідальності при зростанні домену. NestJS 12 дає передбачуваний пайплайн запиту (Middleware ➔ Guards ➔ Interceptors ➔ Pipes ➔ Exception Filters), суворий DI та ізольоване тестування через Supertest.',
    adrWhere: 'Застосунок apps/api та TCP-воркер apps/telemetry-ms.',
    adrHow:
      'Ізольовані доменні модулі (Auth, Knowledge, Telemetry, Admin FinOps, Signed Webhooks) поверх глобальних ConfigurableModuleBuilder-адаптерів (Prisma, Redis, HTTPS Mail), Helmet + CSRF Origin Guard, ZodValidationPipe, 15s TimeoutInterceptor та enableShutdownHooks().',
  },
  {
    id: 'jwt-httponly-rbac',
    adrNumber: 11,
    name: 'Full Auth v2: HttpOnly JWT, Rotating Refresh & Google OIDC',
    category: 'Backend',
    experienceYears: 4,
    level: 'Core',
    summary:
      'Бойова автентифікація: async scrypt, 6-значний OTP, 15m zero-PII JWT + 7d Rotating Refresh із Reuse Detection, Google OIDC PKCE та RBAC.',
    adrWhy:
      'Токени в LocalStorage вразливі до XSS, а довгоживучі stateless JWT неможливо миттєво відкликати. Зв’язка короткого 15m HttpOnly Access JWT + 7d rolling Refresh у Redis/Postgres та серверного OAuth PKCE S256 закриває XSS, CSRF, Replay і Pre-Hijacking.',
    adrWhere:
      'Наскрізна зв’язка apps/api (AuthModule + OAuthController + JwtRolesGuard) та apps/web (Edge Web Crypto Proxy + Silent Refresh).',
    adrHow:
      'Async crypto.scrypt + OTP-верифікація через HTTPS MailModule, 15m HS256 kb_access_token (без email PII) + 7d kb_refresh_token (Lua-ротація з Reuse Detection і Zero-SQL відкликанням auth:revoked:*), серверний Google OIDC (PKCE S256 + Safe Account Linking), Edge Silent Refresh і @Roles(GUEST/USER/ADMIN).',
  },
  {
    id: 'postgresql-neon-prisma',
    adrNumber: 12,
    name: 'PostgreSQL (Neon.tech) + Prisma ORM',
    category: 'Database & Storage',
    experienceYears: 4,
    level: 'Core',
    summary: 'Serverless PostgreSQL із суворою типобезпекою запитів та декларативними міграціями.',
    adrWhy:
      'PostgreSQL — індустріальний стандарт, Neon.tech дає безкоштовний Serverless Postgres із масштабуванням, а Prisma ORM гарантує 100% типобезпеку запитів.',
    adrWhere: 'Шар персистентності в apps/api/prisma.',
    adrHow:
      'Prisma 7 (@prisma/adapter-pg із лімітами pg.Pool під Neon Scale-to-Zero) і доменні репозиторії (User, AuthSession, UserOAuthAccount, ArticleMetrics, SystemEventLog) зі 100% In-Memory fallback та 6-годинним автоочищенням.',
  },
  {
    id: 'microservices-sse',
    adrNumber: 13,
    name: '@nestjs/microservices + Server-Sent Events (SSE)',
    category: 'Architecture',
    experienceYears: 3,
    level: 'Production',
    summary: 'Окремий мікросервіс аналітики та реактивний real-time стрім у браузер по HTTP.',
    adrWhy:
      'Винесення телеметрії в мікросервіс демонструє розподілену архітектуру, а SSE (@Sse) легший за WebSockets для односпрямованого стрімінгу і сам перепідключається при обриві.',
    adrWhere: 'Зв’язка apps/api <-> apps/telemetry-ms -> apps/web.',
    adrHow:
      'Асинхронні події emit("telemetry.event") у мікросервіс та RxJS Observable в @Sse("/api/telemetry/stream") із пульсом 15с.',
  },
  {
    id: 'docker-multistage',
    adrNumber: 14,
    name: 'Docker (Multi-stage + turbo prune)',
    category: 'DevOps & DX',
    experienceYears: 3,
    level: 'Production',
    summary: '3-ступеневі образи на Alpine під non-root користувачем та запуск стека однією командою.',
    adrWhy:
      'Гарантує ідентичність середовищ і мінімальний розмір образів за рахунок вирізання лише потрібних підграфів монорепозиторію через turbo prune.',
    adrWhere: 'Папка docker/ та кореневий docker-compose.yml.',
    adrHow:
      'Етапи pruner -> builder -> runner (node:24-alpine) та єдиний docker compose up --build із локальним Postgres.',
  },
  {
    id: 'sentry-posthog',
    adrNumber: 15,
    name: 'Sentry v11 + PostHog EU Observability',
    category: 'DevOps & DX',
    experienceYears: 3,
    level: 'Production',
    summary:
      'Full-stack трасування 5xx-помилок, Privacy-First продуктова аналітика користувачів, Session Replays та алерти в Telegram.',
    adrWhy:
      'Продакшен без спостережуваності — сліпий політ, а прямі запити до Sentry/PostHog ріжуться AdBlock у ~70% розробників. Same-origin тунелі зберігають жорсткий CSP, а двошарове очищення PII виключає витік токенів і email.',
    adrWhere: 'Наскрізна інтеграція в apps/web (/monitoring, /ingest) та apps/api (instrument.ts, WebhooksModule).',
    adrHow:
      'Sentry v11 (same-origin /monitoring + ранній ESM --import і 5xx-only фільтр + scrubbing секретів), PostHog EU (/ingest, identified_only за UUID, maskAllInputs: true, посилання на Replay у Sentry) та підписані HMAC-SHA256 вебхуки в Telegram Admin Ops.',
  },
  {
    id: 'next-intl-mdx-i18n',
    adrNumber: 16,
    name: 'next-intl (RSC i18n) + Multilingual MDX (EN / UA / RU)',
    category: 'Frontend',
    experienceYears: 4,
    level: 'Core',
    summary: 'Мультимовна маршрутизація (EN за замовчуванням + UA / RU) зі 100% SSG та локалізованими .mdx статтями.',
    adrWhy:
      'Публічне портфоліо та інженерна база знань мають однаково зручно читатися міжнародними рекрутерами (EN) та локальними командами (UA / RU) без втрати SSG, SEO та спільних метрик статей.',
    adrWhere: 'Глобально на всіх сторінках apps/web (src/i18n/*, src/app/[locale]/*, messages/* та content/*).',
    adrHow:
      'next-intl із localePrefix: "as-needed" та localeDetection: false (чистий URL / завжди відкриває EN), перемикач EN | UA | RU у хедері та colocated файли *.en.mdx, *.uk.mdx, *.ru.mdx із fallback на EN.',
  },
  {
    id: 'redis-upstash-ioredis',
    adrNumber: 17,
    name: 'Redis (Upstash EU + ioredis)',
    category: 'Database & Storage',
    experienceYears: 3,
    level: 'Production',
    summary:
      'Атомарний Lua Rate Limiting, Cache-Aside із TTL Jitter, Sorted Sets лідерборд і Zero-SQL відкликання сесій поверх TLS rediss://.',
    adrWhy:
      'Нативний ioredis працює по RESP TCP/TLS без vendor lock-in (локальний Docker redis:7-alpine і хмарний Upstash EU), виконує Lua-скрипти атомарно за 1 RTT без гонок TOCTOU та миттєво деградує в обмежений In-Memory fallback (enableOfflineQueue: false).',
    adrWhere: 'Глобальний RedisModule (apps/api/src/redis/*), що живить Auth, Knowledge, Telemetry, FinOps і Webhooks.',
    adrHow:
      'ConfigurableModuleBuilder + реєстр ключів workfolio:, Lua RedisThrottlerStorage, Cache-Aside (±10% jitter + O(1) versioned invalidation), ZSET Trending Leaderboard, Lua-ротація refresh-токенів із Reuse Detection, миттєве відкликання сесій та одноразовий OAuth PKCE state (GETDEL).',
  },
  {
    id: 'ai-native-context-governance',
    adrNumber: 18,
    name: 'AI-Native Workflow & Context Governance (AGENTS.md + CI Guardrails)',
    category: 'DevOps & DX',
    experienceYears: 2,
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
