# 🏛️ Architecture Decision Records (ADR): Почему, Где и Как

Этот документ — официальный архитектурный реестр проекта (ADR). Он служит:

1. **Шпаргалкой для технических собеседований и защит архитектуры** перед Team Lead / Staff Engineer.
2. **Источником контента для UI сайта** (всплывающие ADR-карточки в матрице навыков Tech Radar и первая статья в Базе Знаний).
3. **Защитой от галлюцинаций ИИ-агентов** (четкое разделение ответственности каждого инструмента).

---

## 1. Монорепозиторий: `pnpm` + `Turborepo`

- **Почему выбрали (Why):** В Full-Stack проекте на TypeScript главная боль — рассинхронизация типов между фронтендом (`Next.js`) и бэкендом (`NestJS`). `pnpm` экономит до 70% места на диске за счет жестких ссылок (hard links) и строгой изоляции `node_modules` (защита от фантомных зависимостей), а `Turborepo` дает умное кэширование сборки и параллельный запуск задач.
- **Где применяется (Where):** В корне проекта. Объединяет приложения `apps/web`, `apps/api`, `apps/telemetry-ms` и общие пакеты `packages/shared-schemas`, `packages/ui`.
- **Как реализовано (How):** Единый `pnpm-workspace.yaml` (со строгим белым списком `allowBuilds` стандарта `pnpm 12`, без устаревшего поля `"pnpm"` в `package.json`) и `turbo.json` с пайплайнами `build`, `lint`, `typecheck`, `dev`. Схемы валидации пишутся один раз в `packages/shared-schemas` и импортируются и в `Next.js`, и в `NestJS`. Для обеспечения 100% Onboarding-отказоустойчивости на любых машинах (включая Windows с жесткими политиками Smart App Control) команда `pnpm run dev` обернута в адаптивный раннер `scripts/dev-runner.mjs` с автоматическим graceful fallback на `pnpm workspaces`.

---

## 2. Качество кода и DX: `TypeScript (Strict)` + `Biome.js` + `Lefthook`

- **Почему выбрали (Why):**
  - Классическая связка `ESLint + Prettier` медленная (работает на JS в один поток) и требует десятка плагинов для синхронизации.
  - `Biome.js` написан на Rust, заменяет оба инструмента одним бинарником и проверяет/форматирует проект за ~50–100 мс.
  - `Lefthook` (легковесный менеджер git-хуков на Go) гарантирует, что в репозиторий физически не попадет сломанный или неотформатированный код.
- **Где применяется (Where):** Глобально во всех пакетах и приложениях монорепозитория на этапе `git commit` и в CI.
- **Как реализовано (How):**
  - В `tsconfig.base.json` включены `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `noImplicitOverride: true`.
  - В `lefthook.yml` на `pre-commit` настроены 2 быстрых гейта: `biome check --write` -> `pnpm turbo typecheck` (версионирование в корневом `package.json` оставлено под осознанный ручной релиз без мутации пакетов и с сохранением кэшей `FULL TURBO` / `--affected`).

---

## 3. Фронтенд-фреймворк: `Next.js (App Router)` (Гибрид SSG + SSR + RSC)

- **Почему выбрали (Why):** Нам нужно одновременно: идеальное SEO и мгновенная загрузка для страницы CV в стиле **Workfolio** + статических статей (`SSG`) И строгая серверная проверка прав доступа к закрытым роутам до рендера страницы (`SSR` + `Edge Proxy`). Чистый SPA на Vite не даст серверной защиты роутов и SEO из коробки.
- **Где применяется (Where):** Приложение `apps/web`.
- **Как реализовано (How):**
  - **SSG (`generateStaticParams`):** Статьи базы знаний и основное резюме компилируются в статический HTML на этапе билда.
  - **Edge Proxy (`src/proxy.ts`):** Перехватывает запрос к `/knowledge-base/*`, валидирует JWT в куках и либо пускает пользователя, либо делает редирект/показывает модалку доступа.
  - **SSR / Server Components:** Динамические блоки (статус сессии, счетчики просмотров статьи) рендерятся на сервере без раздувания клиентского JS-бандла.

---

## 4. Разделение стейта на фронте: `Zustand` vs `TanStack Query (v5)`

- **Почему выбрали (Why):** Главная архитектурная ошибка джунов — смешивать **Серверный стейт** (данные из API) и **Клиентский UI-стейт** (открыта ли модалка, тема, фильтры) в одном глобальном сторе (например, Redux). Мы разделяем ответственность:
  - `TanStack Query` — управляет серверным кэшем, инвалидацией, повторными запросами (`retries`) и оптимистичными обновлениями.
  - `Zustand` — микроскопический (~1 KB), не требует `Context Provider`'ов (нет лишних ререндеров дерева) и идеально хранит синхронный UI-стейт.
- **Где применяется (Where):** В `apps/web`.
- **Как реализовано (How):**
  - **В Zustand:** состояние сайдбара базы знаний, активная палитра (`default` / `graphite` / `sepia`), настройки интерактивных графиков `D3.js`, модалки авторизации и поиска (`use-ui-store.ts`: приватный стор с раздельными `actions`, явные `use*` атомарные хуки + `useUIActions()` для совместимости с `React 19 Compiler`), при этом `ThemeProvider` вызывает `uiStore.getState().actions.syncPaletteFromStorage()` императивно на mount/storage-событии без лишней подписки `useSyncExternalStore` на корневом провайдере.
  - **В TanStack Query:** хуки `useKnowledgeMetrics()`, `usePaginatedKnowledgeMetrics()`, `useSystemCapabilities()`, `usePaginatedTelemetryEvents()`, `useVisitorProfile()` и мутации с `onMutate` (Optimistic UI), работающие поверх типизированного `apiClient` (`apps/web/src/shared/lib/api-client.ts`: `Axios` с `withCredentials: true`, `interceptors`, `timeout`, `AbortSignal` + `ApiEndpointPath` + рантайм-валидация `Zod`; при этом нативный `fetch` сохранён на сервере и в статическом поиске).

---

## 5. Браузерная БД: `IndexedDB` (в связке с `TanStack Query Persister`)

- **Почему выбрали (Why):** `LocalStorage` синхронный (блокирует главный поток), вмещает всего ~5 МБ и хранит только строки. Для хранения кэша статей, пользовательских заметок и истории чтения на клиенте по стандарту **Offline-First** нужна асинхронная транзакционная база `IndexedDB`.
- **Где применяется (Where):** В модуле Базы Знаний и ядре провайдеров (`apps/web`).
- **Как реализовано (How):** Подключен `@tanstack/query-persist-client-core` + адаптер `idb-keyval` с политикой `gcTime / maxAge: 24 часа` (Expire). Когда Team Lead открывает статью повторно — она берется из `IndexedDB` за 0 мс, даже если отключить интернет в DevTools.

---

## 6. Валидация и Формы: `React Hook Form` + `Zod`

- **Почему выбрали (Why):** `React Hook Form` работает на неуправляемых (`uncontrolled`) инпутах через `ref`, поэтому ввод текста не вызывает ререндер всей формы на каждое нажатие клавиши. `Zod` позволяет описать схему валидации один раз и автоматически вывести из неё TypeScript-тип (`z.infer<typeof schema>`).
- **Где применяется (Where):** Формы аутентификации (`AuthModal`, `/auth/*`), форма фильтров в базе знаний и валидация входящих DTO на бэкенде в `NestJS`.
- **Как реализовано (How):** Схемы (`LoginSchema`, `RegisterSchema`, `VerifyEmailSchema`, `ForgotPasswordSchema`, `ResetPasswordSchema`) лежат в `packages/shared-schemas`. На фронте они подключены через `@hookform/resolvers/zod`, а на бэке в `NestJS` — через кастомный `ZodValidationPipe`. Двойная защита: клиент + сервер.

---

## 7. UI-система и Документация: `Tailwind CSS v4` + `Radix UI` + `Storybook 11`

- **Почему выбрали (Why):** В отличие от тяжелых UI-библиотек вроде MUI или AntD (которые тащат огромный runtime в бандл и сложно кастомизируются), безголовые примитивы `Radix UI` + `CVA` (с владением исходным кодом компонентов по паттерну shadcn) дают полную доступность WAI-ARIA и нулевой vendor lock-in, а `Tailwind CSS v4` (Oxide / CSS-first `@theme inline`) с нативными платформенными фичами CSS (`@starting-style`, `@container`, Cascade Layers) устраняет необходимость в JS-аниматорах и legacy-конфигах. `Storybook 11` позволяет разрабатывать и визуально проверять компоненты изолированно.
- **Где применяется (Where):** Пакет `packages/ui` (`@repo/ui/theme.css`), потребляемый приложением `apps/web` через Composition Root `apps/web/src/app/globals.css` (`@source`).
- **Как реализовано (How):**
  - 2D-матрица семантических HSL-токенов (`Light / Dark / System` × `Warm Paper / Graphite / Sepia`) с Zero-FOUC `<head>`-скриптом `PALETTE_INIT_SCRIPT` и self-hosted Zero-CLS шрифтами `Inter` + `JetBrains Mono` + `Lora` через `next/font/google` (`font-src 'self' data:`).
  - Все атомарные примитивы `@repo/ui` на базе `Radix UI` лежат в `packages/ui`, имеют 100% покрытие `.stories.tsx` в `Storybook 11` (`@tailwindcss/vite`) — актуальный каталог поддерживается в `.agents/frontend/ui-storybook.md`.

---

## 8. Таблицы и Авто-Мемоизация: `TanStack Table` & `React 19 Compiler`

- **Почему выбрали (Why):**
  - `TanStack Table`: Headless-утилита (0 стилей, 100% контроль верстки через наш Tailwind), которая берет на себя сложную математику сортировки, мульти-фильтрации и пагинации.
  - `React 19 Compiler` (`babel-plugin-react-compiler`): Автоматическая компиляторная мемоизация компонентов и хуков на этапе сборки (`reactCompiler: true`) в связке с `optimizePackageImports` и RSC-островами.
- **Где применяется (Where):** `TanStack Table` (с границей `'use no memo'` под React 19 Compiler) — в интерактивной матрице навыков (**Tech Radar**) на странице CV и в инспекторе **System Observability** (`/system-status` — `ObservabilityDataTable`). `React 19 Compiler` + `@next/bundle-analyzer` — в `apps/web/next.config.ts`.
- **Как реализовано (How):** `reactCompiler: true` активирован в `next.config.ts`, а замеры диеты клиентского бандла и RSC-островов оформлены как инженерный кейс внутри самой Базы знаний.

---

## 9. Контент Базы Знаний и Визуализация: `MDX` + `WebP` + `D3.js`

- **Почему выбрали (Why):** Обычный Markdown статичен, а хранить верстку статей в БД неудобно. `MDX` позволяет писать статьи в Markdown и прямо внутри текста рендерить живые интерактивные React-компоненты и графики `D3.js` (например, визуализацию работы Event Loop, дерева Fiber в React 18 vs 19 или архитектуры микросервисов). Формат `WebP` сжимает изображения на 30–50% лучше JPEG/PNG без потери качества.
- **Где применяется (Where):** Раздел `/knowledge-base/[category]/[slug]`.
- **Как реализовано (How):** Zero-Eval HAST-пайплайн (`remark`/`rehype` + `Shiki v4` dual-theme), адаптивные WebP-галереи поверх `next/image` и лениво загружаемые интерактивные `D3.js`-визуализации. Добавление новой статьи сводится к созданию `.mdx`-файлов в папке `content/`.

---

## 10. Основной Бэкенд: `NestJS 12 ESM` (Модульная Enterprise-архитектура)

- **Почему выбрали (Why):** API Routes в Next.js быстро теряют границы ответственности при росте домена. `NestJS 12` (Native ESM) даёт строгий DI-контейнер, предсказуемый жизненный цикл запроса (`Middleware` ➔ `Guards` ➔ `Interceptors` ➔ `Pipes` ➔ `Exception Filters`) и полноценное HTTP E2E тестирование через `Supertest`.
- **Где применяется (Where):** Приложение `apps/api` и TCP-воркер `apps/telemetry-ms`.
- **Как реализовано (How):** Изолированные доменные модули (`AuthModule`, `KnowledgeModule`, `TelemetryModule`, `FinopsModule`, `WebhooksModule`) поверх глобальных `ConfigurableModuleBuilder`-адаптеров (`PrismaModule`, `RedisModule`, `MailModule`), `Helmet` + `CsrfOriginMiddleware`, `ZodValidationPipe`, `TimeoutInterceptor` (15s), 5xx-only `SentryExceptionFilter` и `enableShutdownHooks()`.

---

## 11. Безопасность: `Full Auth v2` (`HttpOnly` JWT, Rotating Refresh, `Google OIDC` & `RBAC`)

- **Почему выбрали (Why):** Токены в `LocalStorage` уязвимы к XSS, а долгоживущие stateless JWT невозможно мгновенно отозвать. Связка короткого `15m` zero-PII `HttpOnly` Access JWT + `7d` rolling Refresh Token в Redis/PostgreSQL и серверного OAuth 2.0 / OIDC (`PKCE S256`) закрывает XSS, CSRF, Replay и Pre-Hijacking.
- **Где применяется (Where):** Сквозная связка `apps/api` (`AuthModule` + `OAuthController` + `JwtRolesGuard`) и `apps/web` (`Edge Web Crypto Proxy` + `Silent Refresh`).
- **Как реализовано (How):**
  - Асинхронный `crypto.scrypt`, 6-значный OTP + одноразовые ссылки через HTTPS `MailModule` (Brevo / Dev Console), `15m` `HS256` `kb_access_token` (без `email` PII) + `7d` `kb_refresh_token` (`Path=/api/auth`, атомарная Lua-ротация с Reuse Detection и Zero-SQL отзывом `auth:revoked:*` / `auth:user:revoked-before:*`).
  - Серверный **Google OAuth 2.0 / OIDC** (`PKCE S256`, одноразовый Redis `GETDEL` state + `auth_oauth_state` cookie, Safe Account Linking строго для верифицированных аккаунтов без повышения роли).
  - Ролевая модель `GUEST` / `USER` / `ADMIN` с `@Roles(...)`, `JwtRolesGuard` (fail-closed) и бесшовным `Edge Proxy Silent Refresh`.

---

## 12. База данных и ORM: `PostgreSQL` (`Neon.tech`) + `Prisma 7 ORM`

- **Почему выбрали (Why):** Реляционная БД `PostgreSQL` — индустриальный стандарт. Облачный `Neon.tech` дает бесплатный Serverless Postgres с масштабированием до нуля (Scale-to-Zero) и ветвлением БД. `Prisma ORM` обеспечивает 100% типобезопасные запросы к БД, декларативную схему и автоматическую генерацию миграций.
- **Где применяется (Where):** Слой персистентности в `apps/api`.
- **Как реализовано (How):** `Prisma 7` (`@prisma/adapter-pg`, `pg.Pool` `max: 5` под Render 512 MB / Neon Scale-to-Zero) и доменные репозитории (`User`, `AuthSession`, `UserOAuthAccount`, `UserOnboardingStep`, `AuthToken`, `ArticleMetrics`, `SystemEventLog`) со 100% In-Memory fallback и 6-часовой автоочисткой (`DatabaseHousekeepingService`).

---

## 13. Микросервисы и Real-Time: `@nestjs/microservices` + `Server-Sent Events (SSE)`

- **Почему выбрали (Why):**
  - Чтобы показать владение распределенными системами, мы выносим сбор аналитики/событий в отдельный легкий микросервис.
  - **Почему SSE (`@Sse`), а не WebSockets?** Для потоковой передачи данных от сервера к клиенту (живые уведомления, статус системы, стриминг метрик) WebSockets избыточны. SSE работает поверх обычного HTTP, сам переподключается при обрыве связи и идеально проходит через прокси/файрволы.
- **Где применяется (Where):** Связка `apps/api` <-> `apps/telemetry-ms` -> `apps/web`.
- **Как реализовано (How):** При логине гостя или открытии статьи `apps/api` кидает асинхронный ивент (`emit('telemetry.event')`) в микросервис `telemetry-ms`. Тот агрегирует статистику и через реактивный `RxJS Observable` в `@Sse('/api/telemetry/stream')` пушит обновление в браузер в реальном времени + пульс сервера каждые 15 секунд.

---

## 14. Инфраструктура: `Docker` (Multi-stage builds + `Docker Compose`)

- **Почему выбрали (Why):** Гарантирует идентичность окружений («работает у меня — работает везде») и демонстрирует навыки DevOps (оптимизация слоев кэша, уменьшение финального образа через `alpine` и запуск от `non-root` пользователя для безопасности).
- **Где применяется (Where):** Папка `docker/` и корневой `docker-compose.yml`.
- **Как реализовано (How):** 3-ступенчатые `Dockerfile` (`pruner` с `turbo prune --docker` -> `builder` -> `runner`). Команда `docker compose up --build` поднимает весь стек локально одной строчкой (включая локальный Postgres).

---

## 15. Наблюдаемость (Observability): `Sentry v11` + `PostHog EU` + `Telegram Admin Ops`

- **Почему выбрали (Why):** Продакшен без наблюдаемости — «слепой полёт», а прямые запросы браузера к `sentry.io` и `posthog.com` режутся AdBlock у ~70% пользователей. Same-origin туннели сохраняют жёсткий `'self'` CSP, а двухслойная очистка PII исключает утечку токенов, паролей и email.
- **Где применяется (Where):** Сквозная интеграция в `apps/web` (`/monitoring`, `/ingest`) и `apps/api` (`instrument.ts`, `ObservabilityModule`, `WebhooksModule`).
- **Как реализовано (How):** `@sentry/nextjs` (`/monitoring` + типизированный `/sentry-tunnel`, автоудаление source maps, кросс-ссылка на PostHog Replay) + `@sentry/nestjs` (ранний ESM `--import`, 5xx-only `SentryExceptionFilter`, scrubbing секретов); `PostHog EU` (`/ingest`, `identified_only` по UUID, `maskAllInputs: true`, `data-ph-no-capture`); подписанные `HMAC-SHA256` вебхуки в `Telegram Admin Ops`.

---

## 16. Мультиязычность и локализация контента: `next-intl` + `Colocated MDX` (`EN` / `UA` / `RU`)

- **Почему выбрали (Why):** Портфолио уровня Senior и Инженерная База Знаний должны одинаково комфортно читаться международными рекрутерами (`EN` по умолчанию) и локальными командами (`UA` / `RU`) без потери 100% SSG-генерации, SEO и общих метрик просмотров/лайков статей. В отличие от макросов `LinguiJS` (требующих SWC-плагинов, привязанных к версиям ядра Next.js), `next-intl` нативно работает с React 19 Server Components (`0 KB` на клиенте для серверных переводов).
- **Где применяется (Where):** Глобально на всех страницах `apps/web` (`src/shared/i18n/*`, `src/app/[locale]/*`, `messages/{en,uk,ru}/*.json`, `content/*/*.{en,uk,ru}.mdx`) и в общих схемах `packages/shared-schemas/src/locale.schema.ts`.
- **Как реализовано (How):**
  - В `src/shared/i18n/routing.ts` настроены `defaultLocale: 'en'`, `localePrefix: { mode: 'as-needed', prefixes: { uk: '/ua' } }` и `localeDetection: false`: чистый URL `/` всегда гарантированно открывает английскую версию, а `/ua` и `/ru` — украинскую и русскую.
  - В `src/proxy.ts` объединены маршрутизация `next-intl` и проверка `HttpOnly` JWT куки `kb_access_token`.
  - Инженерные статьи хранятся по паттерну **Colocated Locale Suffix** (`<slug>.en.mdx`, `<slug>.uk.mdx`, `<slug>.ru.mdx`) с единым каноническим `slug` и автоматическим fallback на `.en.mdx`.

---

## 17. Распределённый кэш, Rate Limiting и сессии: `Redis` (`Upstash EU` + `ioredis`)

- **Почему выбрали (Why):** Нативный клиент `ioredis` работает по стандартному протоколу RESP TCP/TLS без vendor lock-in (одинаково подключается к локальному `redis:7-alpine` в Docker и облачному `Upstash Redis EU` по `rediss://`), исполняет Lua-скрипты атомарно за 1 сетевой round-trip (исключая гонки TOCTOU) и мгновенно деградирует в ограниченный In-Memory fallback (`enableOfflineQueue: false`, `BoundedTtlStore`).
- **Где применяется (Where):** Глобальный `RedisModule` (`apps/api/src/redis/*`), используемый модулями `Auth`, `Knowledge`, `Telemetry`, `FinOps`, `Webhooks` и `DatabaseHousekeeping`.
- **Как реализовано (How):**
  - `ConfigurableModuleBuilder` (`forRoot`, `isGlobal: true`) + централизованный реестр ключей `workfolio:` (`redis-keys.ts`), строгий TLS `rediss://` guard в production и маскирование кредов `redactUrlCredentials()`.
  - Атомарный Lua `RedisThrottlerStorage` (`INCR` + `PEXPIRE`), Cache-Aside с `±10%` TTL Jitter и `O(1)` версионной инвалидацией, `Sorted Sets` (`ZSET`) Trending Articles Leaderboard, Lua-ротация refresh-токенов с Reuse Detection, мгновенный Zero-SQL отзыв сессий (`auth:revoked:*`, `auth:user:revoked-before:*`) и одноразовый OAuth PKCE state (`GETDEL`).
