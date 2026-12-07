# 🛠️ Tech Debt & Post-MVP Backlog

## 📌 Текущая база (Production Baseline — `v0.12.0`)

Архитектурное ядро, pre-deploy hardening gate, переезд на **Node.js 24 LTS**, живой `$0/мес` EU-деплой, **Full-Stack Production Observability (`Sentry v11` + `PostHog EU` + `Telegram Admin Ops`)** и **Production Redis + Rotating Refresh Auth (`Upstash Redis EU`)** завершены и проверены в бою (подробности и 16 ADR — в `.agents/{frontend,backend,architecture}/*` и статьях `this-project/`):

- **Monorepo & DX:** `Node.js 24 LTS` + `pnpm 12.21.0` + `Turborepo 2.11` + `TypeScript 7.0.2` (native Go compiler) + `Biome 2.6.9` (`noImportCycles: error`, TS/JS/JSON/CSS/MD/YAML) + `Lefthook` · `@repo/shared-schemas` (`Zod v4`) + `@repo/ui` (`Tailwind CSS v4.3.5` + `Storybook 10`, 16/16 компонентов + Pattern Recipes) · 3-уровневое QA (`Vitest 5`: **45 файлов / 175 тестов** + `V8 coverage` + `Vitest UI :5124`, `Supertest` HTTP E2E, `Playwright` POM) · Multi-stage `Docker` (`node:24-alpine`, `docker-compose.yml` demo + hardened `docker-compose.prod.yml` с `redis:7-alpine`, `read_only: true`, `cap_drop: ALL`, `--requirepass`) + 7-джобный `GitHub Actions CI/CD` (кэшированный `actionlint v1.7.12` с retry, `security-audit.yml`, ручной `api-keep-alive.yml`, `dependabot.yml`).
- **Frontend (`apps/web`):** `Next.js 16.4.6` (`React 19 Compiler`) · `FSD-Modular` · `next-intl` (`EN/UK/RU`, SSG, `pickIntlMessages` slicing) · Strict Edge Auth Gate (`/` + `/architecture` + `/cv` публично; `/knowledge-base**` и `/system-status*` за `Edge Web Crypto JWT` + минималистичный Privacy-First `AuthModal` с 4-сегментным `PasswordStrengthMeter`, `/auth/{verify-email,reset-password}` с `replaceState` + `noindex`, Zero-Flicker Atomic Logout и **Gold-Standard Edge Proxy Silent Refresh** через `kb_has_refresh=1`, `auth-refresh-coordinator.ts` с `navigator.locks` и single-flight `401`, проактивный `12m` refresh) · `TanStack Table v9` · `Cmd+K` SSG-индекс + `MiniSearch` · `/[locale]/system-status` (с `Admin-Only UI Guard` `enabled: isAdmin`, `data-ph-no-capture="true"` и скрытием внешних дашбордов в dev/demo) · `CvDocumentShowcase` Server Island · `robots.ts` + `sitemap.ts` + `/llms.txt` + `JSON-LD` + `opengraph-image.tsx` (`1200×630` + `summary_large_image`) · `Zero-Eval HAST MDX Engine` + `Dual-Theme Shiki v4` · `TanStack Query v5` (`IndexedDB` allowlist `['knowledge']`) · ref-counted `EventSource` SSE · строгий `A+` `CSP` / `HSTS` / `CORP` · **Observability:** `@sentry/nextjs@11.21.0` (`/monitoring` + типизированный `/sentry-tunnel`, автоудаление source maps, PostHog Replay cross-link), `posthog-js` EU (`/ingest`, `identified_only`, `maskAllInputs: true`, `<ObservabilityIdentityBridge />`).
- **Backend (`apps/api` & `apps/telemetry-ms`):** `NestJS 12 ESM` (`rawBody: true`, `CsrfOriginMiddleware`, `Helmet`, `TRUST_PROXY_HOPS`, `enableShutdownHooks()` + `takeUntil(shutdown$)`, `X-Request-Id`, `TimeoutInterceptor` 15s) + `Prisma 7` (доменные репозитории `repositories/{auth,knowledge-metrics,system-events}.repository.ts`, `@prisma/adapter-pg` с лимитами `pg.Pool` `max: 5` под Render 512 MB / Neon Scale-to-Zero + bounded In-Memory fallback + `KNOWN_KNOWLEDGE_SLUGS` allowlist + UUID dedup) + **Redis Layer (`RedisModule` поверх `ioredis`):** атомарный Lua `RedisThrottlerStorage` с In-Memory fallback, Cache-Aside + TTL Jitter (`60s ± 10%` `knowledge/metrics*` с анти-Cache-Flooding `offset <= 200` и `O(1)` versioned invalidation; `15s ± 10%` `telemetry/stats`), `SET NX EX 86400` `helpful` dedup, **`Sorted Sets` Trending Articles Leaderboard** (`GET /api/knowledge/trending`, `views + 5×helpful` + `database-fallback`), маскирование `redactUrlCredentials()` и TLS `rediss://` guard · **Full Auth v2 & MailModule:** `Email + Password` (`crypto.scrypt` async + `timingSafeEqual`), строгая верификация (6-значный OTP + одноразовая ссылка, `maxAttempts: 5`), HTTPS `MailModule` (Brevo / Resend / Dev Console `[DEV MAIL]` / silent prod no-op), `15m` HS256 `HttpOnly` Access JWT (`jti` + `sub` + `sid`, 0 `email` PII) + `7d` opaque `kb_refresh_token` (`Path=/api/auth`, `SHA-256` хэш в `AuthSession`, Lua `ROTATE_REFRESH_TOKEN_LUA_SCRIPT` с Reuse Detection в `Telegram #alerts`/PostHog, Zero-SQL мгновенный отзыв `auth:revoked:<sid>` и `auth:user:revoked_before:<userId>` с fail-closed для `ADMIN`), кросс-девайсная синхронизация `UserOnboardingStep` и безопасный Zero-Setup Dev/Demo auto-seed строго вне `production` · `@Roles(ROLES.ADMIN)` diagnostics + Cloud FinOps + TCP-микросервис телеметрии (`:4001`, SSE лимиты `2/IP`, `50` global, `3m` TTL + `res.once('close')` teardown, `telemetryMode`) · **Observability & Ops (`.agents/architecture/observability.md`):** `@sentry/nestjs@11.21.0` (`node --import ./apps/api/dist/instrument.js`, строго `5xx` + auth/mail key scrubbing), `posthog-node` (`$process_person_profile: false`), `TelegramNotifierService` (`#errors`/`#visitors`/`#alerts` + cooldown) и подписанные fail-closed вебхуки `/api/webhooks/{sentry,posthog}`.
- **Live Cloud Production (`$0/мес`, EU Frankfurt — детали и Troubleshooting Runbook в `.agents/architecture/docker-deploy.md` §5):** **Vercel Hobby (`fra1`, Node `24.x`, native Skip Deployments, Toolbar OFF)** (`https://greatest-workfolio.vercel.app`) ➔ **Render Free Docker (`Build Filters`, `NODE_OPTIONS=--max-old-space-size=384`, `TRUST_PROXY_HOPS=2`, `telemetryMode: "in-process-fallback"`)** (`https://workfolio-api.onrender.com`) ➔ **Neon.tech Free (`PostgreSQL 18`, `0.25–0.5 CU`, `Scale to Zero 5 min`, `History 6h`)** + **Upstash Redis Free (`workfolio-redis`, EU Frankfurt, TLS `rediss://`, Eviction ON, `rateLimiter: "redis"`, `redisCache: true`)** + внешний **`cron-job.org`** (`*/10` на `/api/health` без SQL- и Redis-запросов) + **Sentry EU** (`workfolio-web` + `workfolio-api`) + **PostHog EU** + **Telegram Admin Ops** + Google Search Console / OG-индексация.

---

## 🔥 Приоритетная очередь разработки (Next Up — Инженерно-чистый порядок)

> **Политика ролей (`RoleEnum`):** строго 3 роли доступа — `GUEST` (без куки), `USER` (прошёл auth) и `ADMIN` (владелец портфолио). `VisitorRoleTypeEnum` используется исключительно как бейдж профиля визитора, не как уровень прав.
> **Политика Free-Tier:** все лимиты (rate limiting, SSE, in-memory fallback, пагинация, TTL, V8 heap, Neon CU, Upstash commands) проектируются жёстко, чтобы исключить исчерпание бесплатных квот Vercel Hobby / Render Free / Neon.tech / Upstash.
> **Инвариант `/llms.txt` & `/api/capabilities` (ОБЯЗАТЕЛЬНО после каждого этапа):** после добавления/изменения роутов (включая `/[locale]/lab`), подключения интеграций (`S3/R2`, `MCP`, `Resend`, `Telegram Bot v2`) или роста числа тестов агент **обязан** проверить `apps/web/src/app/llms.txt/route.ts` и `README.md` — публичная спецификация должна на 100% совпадать с живым ответом `GET /api/capabilities`.

---

### Приоритет №1: Редакционный визуальный редизайн + Admin Cloud FinOps Control Plane

> **Почему сейчас:** бэкенд (`Observability v0.11.0` + живой `Upstash Redis & Rotating Refresh v0.12.0`) полностью стабилен и готов питать новые виджеты (`Live System Bento Card`, `Trending Articles`, `Admin Cloud FinOps Control Plane` в `/system-status`), а База Знаний (`/knowledge-base`) остаётся быстрой статической документацией (`0 KB` лишнего JS). Интерактивная лаборатория `/[locale]/lab` вынесена в отдельный **Приоритет №2** (её точка входа сразу заложена как `Lab · Soon` с `aria-disabled="true"` для точной калибровки сетки хедера и Bento Card).

- [x] **Авторский редакционный редизайн Workfolio (Action-First UX) + Feature Discoverability:**
  - **Полная мастер-спецификация (ОБЯЗАТЕЛЬНО прочитать перед стартом!):** `.agents/frontend/editorial-design-spec.md`.
  - **Модель публичного и защищённого доступа (Strict Edge Auth Gate):** публичными и SEO-индексируемыми (`sitemap.ts`, `0` редиректов `307`) остаются строго главная витрина Workfolio (`/`), публичная архитектурная витрина (`/architecture` — Case Studies, 16 ADR Tech Radar, Engineering Backlog) и резюме (`/cv`); **вся** База Знаний (`/knowledge-base` и `/knowledge-base/**`, включая `this-project/**`), `/system-status` и будущий `/[locale]/lab/*` (Приоритет №2) закрыты за Edge Web Crypto JWT (`src/proxy.ts`) + Guest Pass / будущий Full Auth с бесшовным Silent Refresh из `Baseline v0.12.0`.
  - **Интеграция с живым Redis (`v0.12.0`):** `Live System Bento Card` на первом экране отображает живой статус `Redis` (`rateLimiter: "redis"` / Cache-Aside) и компактный блок **Trending Articles (`ZSET` Leaderboard)** с мгновенным Zero-CLS SSR fallback на флагманские статьи `this-project`.
  - **Action-First философия (Guided Exploration):** интерфейс не просто пассивно показывает текст, а ненавязчиво подталкивает рекрутера/техлида **потрогать максимум живых инженерных фич** (`Guest Pass`, `Cmd+K`, `16 ADR`, `/system-status`, `PDF CV`) через точечные интерактивные CTA, компактный прогресс-индикатор исследования (_«Explored 3 / 6 live systems»_ + подсказка следующего шага ➔ фундамент под персональную воронку из Приоритета №3) и быстрый **`Contact Popover`** с `1-click Copy Email` прямо в хедере.
  - Визуально: переход от шаблонного «коробочного» `shadcn/ui` к _Editorial Craft × Linear Precision_ — «Border Diet» (убрать ~70% рамок/бейджей и `<ShieldCheck />` из опыта), чистый 3-зонный хедер без замка и тулбар-шума (с `Lab · Soon` для калибровки сетки и `Contact Popover`), 2-колоночный Statement Hero + `Live System Bento Card`, Hairline Skills Table, 2-колоночный Experience Timeline, Editorial Work Archive, Discoverability-плашка на `/cv`, Colophon-футер с 3 свотчами палитр, выраженный `--brand-accent` (терракота для `Warm Paper`, кобальт для `Graphite`, бордо для `Sepia`), Editorial Serif `Lora` (`italic 400/500`, `latin + cyrillic`), примитивы React 19.2+ (`<Activity>`, `useEffectEvent`), с обязательной синхронизацией `/llms.txt` / `sitemap.ts` / документации после каждого трека и QA на `360px–1440px` (`EN/RU/UK`).
- [x] **Admin Cloud FinOps & Ops Control Plane (табы метрик облачных провайдеров в `/[locale]/system-status` строго для `ADMIN`, `$0/мес`):**
  - **Безопасность и Zero Idle Polling (нулевой фоновый расход квот):**
    - Строго `@UseGuards(JwtRolesGuard)` + `@Roles(ROLES.ADMIN)` на бэкенде; на фронтенде — `enabled: isAdmin` + `data-ph-no-capture="true"` (для `GUEST`/`USER` вкладки не рендерятся и делают `0` HTTP-запросов).
    - **Ноль cron и фоновых запросов:** пока на сайте никого нет или нет активного `ADMIN`, внешние API **вообще не вызываются**. Запрос к провайдеру уходит **строго on-demand** — только когда авторизованный `ADMIN` открыл `/system-status`, активировал конкретную вкладку (**lazy per-tab query**, остальные вкладки спят) **и** истёк серверный **Redis-кэш (`TTL = 15 мин / 900s`)** для этой вкладки (плюс кнопка ручного `Refresh` под жёстким `@Throttle`, напр. `1 req / 60s`).
    - **Устойчивость:** серверный таймаут `AbortSignal.timeout(3000)` на каждый внешний вызов, `Promise.allSettled`, маскирование секретов и **Capability Gating** (если Read-Only токен провайдера не задан в Render Env — таб показывает статус `Not Configured` и делает `0` сетевых вызовов).
  - **Поэтапное подключение (Фаза A ➔ Фаза B):**
    - **Фаза A (`0` новых ключей, 100% бесплатно и сразу):** внутренние табы **`Redis Live`** (прямые `ioredis` команды `DBSIZE`, `INFO memory`, `INFO stats` ➔ ключи, RAM, Cache Hit Ratio) и **`Postgres / App`** (`Prisma` `pg_database_size`, счётчики таблиц `VisitorSession` / `KnowledgeMetric` / `SystemEventLog`, активные SSE-слоты, Node `process.memoryUsage()`).
    - **Фаза B (серверные Read-Only токены в Render Env, строго 15m Redis cache):**

| Вкладка (`Admin Tab`) | Провайдер и API Endpoint                                           | Env-секрет на Render (строго Read-Only)                             | Что выводим в UI                                               | Квота / Цена |
| :-------------------- | :----------------------------------------------------------------- | :------------------------------------------------------------------ | :------------------------------------------------------------- | :----------- |
| `Redis & Upstash`     | `ioredis` (`INFO`/`DBSIZE`) + `api.upstash.com/v2/redis/stats/:id` | `UPSTASH_EMAIL`, `UPSTASH_API_KEY`, `UPSTASH_DB_ID`                 | Ключи, RAM, Hit Ratio, команды/трафик за сутки/месяц           | `$0/мес`     |
| `Neon Postgres`       | `Prisma` + `console.neon.tech/api/v2/projects/:id`                 | `NEON_API_KEY`, `NEON_PROJECT_ID`                                   | CU-часы (из `100 CU-h/мес`), размер БД (`0.5 GB`), Active/Idle | `$0/мес`     |
| `Render API`          | `api.render.com/v1/services/:id/deploys`                           | `RENDER_API_KEY`, `RENDER_SERVICE_ID`                               | Статус сервиса, последние деплои, коммит, uptime               | `$0/мес`     |
| `Vercel Web`          | `api.vercel.com/v6/deployments`                                    | `VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`                             | Последние билды `apps/web`, статус `READY`/`ERROR`, время      | `$0/мес`     |
| `Sentry EU`           | `de.sentry.io/api/0/projects/:org/:proj/issues/`                   | `SENTRY_FINOPS_TOKEN` (`event:read`, `project:read`), `SENTRY_ORG`  | Unresolved issues (`web` + `api`), ошибки за 24ч               | `$0/мес`     |
| `PostHog EU`          | `eu.posthog.com/api/projects/:id/query/` (HogQL)                   | `POSTHOG_PERSONAL_API_KEY` (`phx_`, строго `query:read`), `PH_PROJ` | Уникальные визиторы за 7д, топ-события (`guest_pass`, `cmd_k`) | `$0/мес`     |

- [x] **Обязательная пост-трековая синхронизация (`/llms.txt`, `sitemap.ts`, `opengraph-image.tsx`, `README`, `.agents/*`, `this-project/*`):**
  - Проводится **после каждого трека** (редизайн, затем `Admin Cloud FinOps`), чтобы публичная AI-спецификация, карты дерева файлов и документация всегда на 100% совпадали с живым состоянием репозитория и `GET /api/capabilities`.

---

### Приоритет №2: Интерактивная лаборатория `/[locale]/lab` (Engineering Lab — Full Edge Auth, Wave 1 & Wave 2)

> **Почему вынесено в отдельный приоритет:** после стабилизации редакционного редизайна (где `Lab · Soon` уже откалиброван в сетке хедера и Bento Card) и `Admin Cloud FinOps` лабораторию можно развивать чисто и итеративно в две волны, не перегружая редизайн новыми тяжёлыми пакетами и backend-модулями.
> **Модель доступа:** весь `/[locale]/lab` и `/[locale]/lab/[slug]` **полностью закрыты за Edge Auth** (`apps/web/src/proxy.ts` + `app-routes.ts` allowlist редиректов + Guest Pass / Silent Refresh); в публичный `sitemap.ts` `/lab` не включается.

- [ ] **Новый роут `/[locale]/lab` (Engineering Lab / Interactive Playground):**
  - **Зачем:** отделить тяжёлые интерактивные песочницы от текстовых `.mdx`-статей, получить полноэкранный canvas вместо узкой `prose`-колонки и изолировать бандлы через route-level code-splitting.
  - **Структура (FSD-Modular):** новый слайс `apps/web/src/features/interactive-labs/*` + реестр `entities/interactive-lab/lab-registry.ts` + роуты `apps/web/src/app/[locale]/lab/page.tsx` и `apps/web/src/app/[locale]/lab/[slug]/page.tsx`, активация уже заложенного пункта `Lab` в шапке и Bento Card (`APP_ROUTES.lab`).
  - **Двусторонняя синхронизация `Knowledge Base ↔ Lab` (без ручного дублирования и битых ссылок):**
    - Единый типизированный реестр `LAB_REGISTRY` хранит `slug`, локализованные метаданные, `relatedArticlePaths` (массив `routePath` из Базы Знаний) и `backendCapabilities` (например, `['redisCache']`).
    - **`KB ➔ Lab` (автоматически):** на странице статьи `[...slug]/page.tsx` сервер вызывает `getLabsForArticle(article.routePath)` и автоматически рендерит карточку-переход **«Open Interactive Lab ➔ `/lab/<slug>?from=<routePath>`»** без ручных правок в 3 локалях `.mdx` (плюс опциональная директива `::lab{slug="..."}` для точечной вставки в текст).
    - **`Lab ➔ KB`:** внутри `/lab/[slug]` отображается кнопка возврата `← Back to Article` (из `?from=...`), боковая панель со всеми `relatedArticlePaths`, а в `XYFlow` клик по конкретному узлу открывает карточку со ссылкой на соответствующую статью.
    - **CI-страховка:** unit-тест в Vitest проверяет, что каждый `routePath` из `LAB_REGISTRY` существует среди реальных `.mdx`-файлов (0 битых ссылок при рефакторинге статей).
  - **Волна 1 (MVP — ядро лаборатории):**
    1. **`@xyflow/react` Interactive Node Builder (`/lab/xyflow-architecture`):** drag-and-drop узлы, кастомные edges, валидация циклов, undo/redo, режимы Monorepo / Request Lifecycle / Edge Auth, мини-карта, экспорт JSON + переходы в `/knowledge-base/this-project/*` (живое доказательство опыта с нодовыми конструкторами).
    2. **Redis Rate Limiter, Cache-Aside & Controlled Batch Throughput Lab (`/lab/redis-playground`):** кнопка «Burst 10 requests» (`Cache MISS Postgres ➔ Cache HIT Redis`, `Server-Timing`, реальный `429`) + **Controlled Batch Throughput Benchmark** (отправка 1 сжатого батча из `5 000` синтетических событий в защищённый `@Throttle` NestJS-пайплайн с Token Bucket / Backpressure — замер реальных `events/sec`, `p95` и дельты RAM на бэкенде без 5 000 отдельных HTTP-запросов, которые положили бы Render Free).
  - **Волна 2 (Commercial-Parity Labs — закрытие разрыва с коммерческим резюме):**
    3. **High-Load 10 000+ SKU Storefront & 5 000 events/s Stream Lab (`/lab/high-load-storefront`):** прямой ответ на коммерческий опыт (`50k DAU / 10k SKU` витрины) без DDoS на `$0` облако — генерация 10 000–50 000 SKU в **Web Worker** (0 мс блокировки Main Thread), виртуализация `@tanstack/react-virtual` (60 FPS), фасетная фильтрация + симулятор потока **5 000 обновлений цен/остатков в секунду** через `requestAnimationFrame` + кольцевой буфер с живым сравнением **Naive React (фризы) vs Virtualized + Worker + Batching (60 FPS HUD)**.
    4. **`D3.js` Live Financial / Read-Only Web3 RWA Analytics Lab (`/lab/rwa-onchain-explorer`):** живое доказательство опыта с `D3.js` и RWA-аналитикой **со 100% безопасностью (строго Read-Only)** — публичный read-only RPC/индексатор (Sepolia testnet / публичные DeFi/RWA фиды с кэшем в Redis 60s и Circuit Breaker, **никаких приватных ключей, подписи транзакций и хранения средств**), интерактивный потоковый `D3.js` график с zoom/brush + опциональное демо чистой крипто-верификации подписи **SIWE (EIP-4361)** на NestJS через `viem` (0 транзакций, 0 газа).
    5. **React 19 Compiler & Render Tree Lab (`/lab/react-compiler`):** расширение D3-демо в интерактивную песочницу мемоизации и TanStack Query кэша.
    6. **Stripe Embedded Checkout Sandbox (`/lab/stripe-checkout-sandbox`):** живое доказательство транзакционного опыта со **Stripe Embedded** — **СТРОГО Test Mode** (Zod-регулярка `/^sk_test_/` и `/^pk_test_/` запрещает загрузку live-ключей даже случайно!), NestJS `POST /api/payments/create-checkout-session` с **Idempotency-Key** в Redis/Postgres, HMAC-вебхук `POST /api/webhooks/stripe` поверх уже включённого `req.rawBody` и живой инспектор стейт-машины (`draft ➔ 3DS requires_action ➔ succeeded / failed`) с официальными тестовыми картами Stripe (`4242...`).
    7. _(Опционально)_ сохранение пользовательских пресетов/графов в PostgreSQL (Prisma) для `USER`/`ADMIN`.
  - **Обязательная пост-реализационная синхронизация:** обновить `/llms.txt`, `sitemap.ts` (подтвердить отсутствие protected `/lab`), `README.md`, `.agents/*` и статьи `this-project/*` (`en/ru/uk`).

---

### Приоритет №3: QA & Test Pyramid Expansion (`135+` тестов поверх редизайна + `/lab`) + `S3/R2` & 5 инженерных «Вау-эффектов»

> **Почему расширение тестов стоит СТРОГО ПОСЛЕ редакционного редизайна и `/[locale]/lab` (Приоритеты №1–2):** чтобы не переписывать UI/route-тесты дважды во время смены разметки, кнопок и добавления `/[locale]/lab`.
> **Перед стартом проверить:** `Baseline v0.12.0` (HTTPS, Sentry/PostHog, Upstash Redis), финальный редакционный дизайн (Приоритет №1) и `/[locale]/lab` (Приоритет №2) активны.

- [ ] **Расширение тестовой пирамиды (`133 ➔ 145+` высокоценных тестов, без «воды»):**
  - **Frontend (`apps/web`):** `config/__tests__/security-headers.config.test.ts` (CSP без `unsafe-eval`, HSTS, `/cv/` `SAMEORIGIN` vs `/` `DENY`), `app/llms.txt/__tests__/route.test.ts` (полнота каталога публичных гайдов `this-project`, отсутствие `localhost`, закрытых разделов и расхождений с константами SSE/тестов), `app/__tests__/sitemap.test.ts` (индекс без утечки protected-веток), тесты на `LAB_REGISTRY` (0 битых `routePath`) и обновлённые Playwright E2E-сценарии под редакционный UI + `/[locale]/lab`.
  - **Backend (`apps/api`):** тесты на **Admin Cloud FinOps Control Plane** (15m Redis cache hit/miss, `ADMIN`-only guard, `3s` timeout fallback, `Not Configured` gating) и новые Lab-модули (`Stripe` Test-Mode guard + idempotency, Batch Backpressure, `my-journey` zero-IDOR guard).
  - **Синхронизация метрик:** после выхода на `125+` тестов обновить цифры в `apps/web/src/app/llms.txt/route.ts` и `.agents/tech-debt-backlog.md`.
- [ ] **Фаза 1 — `S3-compatible Object Storage` (`@aws-sdk/client-s3` для `Cloudflare R2` + локальный `MinIO`):**
  - Оформить `StorageModule` через `ConfigurableModuleBuilder` (`forRoot` / `forRootAsync`, DI-токены в `storage.constants.ts`), выделить `StorageService` в `apps/api` (IAM least-privilege, Presigned URLs, проверка MIME/размера) и подключить `minio` в `docker-compose`.
  - Перевести на `StorageService` отдачу PDF-резюме (`/cv/*.pdf`) с graceful fallback на `public/cv/*.pdf`; переключить индикатор `s3ObjectStorage` на `/system-status`.
- [ ] **Вау-эффект №1 — Public Read-Only `@nestjs/mcp` Server (`Streamable HTTP`) + Live MCP Playground (`$0/мес`):**
  - Модуль `apps/api/src/modules/mcp/*` (строго Read-Only): `get_author_cv`, `query_adr_decisions`, `search_public_knowledge` (`this-project` only), `get_system_capabilities`; Zod-лимиты (`limit <= 16`, `query.max(60)`), `@Throttle` (`20 req/min` через Redis), вкладка **MCP Live Inspector** на `/[locale]/system-status`.
- [ ] **Вау-эффект №2 — Real User Monitoring (RUM) Core Web Vitals Pipeline:**
  - `web-vitals` + `navigator.sendBeacon` ➔ `POST /api/telemetry/vitals` (Zod + rate limit) ➔ агрегация p75 (LCP/INP/CLS/TTFB) в Redis/PostgreSQL + live SSE-трансляция на `/system-status`.
- [ ] **Вау-эффект №3 — Interactive Architecture Trace Explorer (`X-Request-Id` + `Server-Timing` Waterfall Drawer):**
  - Заголовок `Server-Timing` (`db;dur=..., tcp;dur=..., total;dur=...`) в `LoggingInterceptor`; кольцевой буфер последних 20 запросов в `apiClient` + Trace Drawer на `/system-status`.
- [ ] **Вау-эффект №4 — Live GitHub Engineering Pulse со Streaming `<Suspense>` + ISR (`revalidateTag`):**
  - Server-only `GITHUB_TOKEN`, `next: { revalidate: 3600 }`, Redis-кэш, **Circuit Breaker** против таймаутов внешнего API и Capability Gating.
- [ ] **Вау-эффект №5 (Киллер-фича Action-First) — Personal Live Visitor Journey & Interactive Session Funnel (`My Session Recap` + Telegram / Email Delivery):**
  - **Идея:** кнопка / drawer **«Моя воронка визита»** (связана с Action-First прогрессом `ExplorationProgress` из `@repo/shared-schemas`) позволяет любому гостю в 1 клик увидеть **живую воронку и таймлайн собственных действий на сайте** (`Landing ➔ Cmd+K / 16 ADR ➔ Guest Pass / Telegram Auth ➔ Protected KB / Lab ➔ System Status ➔ PDF CV`), процент исследованных подсистем (`Edge JWT`, `NestJS + Prisma 7`, `Redis Cache`, `SSE`, `PostHog EU`) и получить красивое персональное саммари визита.
  - **Архитектура `$0/мес` (без PostHog Read API `phx_` ключей и без IDOR):**
    - Для `GUEST`: лёгкий клиентский ring-buffer в `sessionStorage` поверх единого реестра `CLIENT_ANALYTICS_EVENTS` (`@repo/shared-schemas`), работает мгновенно и офлайн.
    - Для `USER` / `ADMIN`: серверный **`GET /api/auth/my-journey`** (`@UseGuards(JwtRolesGuard)`, строго по `sessionProfile.id` из `HttpOnly` JWT — пользователь видит **исключительно свою** сессию) агрегирует реальные факты из PostgreSQL (`VisitorSession` + связанные события по `sessionId`) и склеивает с клиентской воронкой.
  - **Два opt-in канала доставки персонального саммари + PDF CV:**
    1. **Telegram Delivery (синергия с Telegram Bot Фазы 2):** через Deep Link `?start=recap_<nonce>` или напрямую в чат при входе через Telegram Auth — бот `@GreatestWorkfolioBot` присылает карточку пройденной воронки, список изученных фич и PDF CV.
    2. **Email Delivery (`Resend` Free Tier — `3 000` писем/мес, `100/день`, zero-dep `fetch`):** опциональная кнопка _«Отправить мой отчёт + PDF CV на email»_ (`POST /api/auth/send-recap-email`, строго `@Throttle` `2 req/10 min`, Zod-валидация email, capability-gated по `RESEND_API_KEY`, без лишнего хранения email в БД).
- [ ] **Resilience Upgrade — Circuit Breaker для TCP-моста `telemetry-ms` (`apps/api/src/modules/telemetry/`):**
  - Лёгкий Circuit Breaker (`Closed -> Open 30s после 3 ECONNREFUSED/timeout -> Half-Open`) + вынос `TELEMETRY_MS_CLIENT` в `telemetry.constants.ts` ➔ падение задержки fallback с `800ms` до `<1ms`.

---

### Приоритет №4 (Deferred / Paid VPS Track): Full 5-Service Docker Deploy (`Hetzner ~€4` / `Fly.io ~$5`) + Nginx Reverse Proxy & Re-Scoped Postgres KB Index

> **Почему отложено в конец:**
> 1. На `$0/мес` Render Free доступен 1 круглосуточный контейнер (`750 ч/мес`), поэтому `telemetry-ms` работает в `in-process-fallback` (SSE и PostgreSQL `SystemEventLog` полностью живы). Если когда-нибудь понадобится выкатить **все 4 контейнера в проде** (`api` + `telemetry-ms` TCP `:4001` с `telemetryTcpConnected: true` + `redis` + `nginx` без засыпаний и `cron-job.org`), оптимальный апгрейд — **Hetzner Cloud CX22 (~€4/мес, 2 vCPU / 4 GB RAM, Германия)** под готовый `docker-compose.prod.yml` (или `Fly.io ~$5/мес` с приватной WireGuard-сетью `*.internal`).
> 2. Текущие `.mdx` статьи занимают `~430 КБ` на язык (`×3` локали), а Git + Zero-Eval HAST SSG даёт нулевой TTFB, PR-диффы и `$0` инфраструктуры. При росте до 500–1000+ файлов первый шаг — On-Demand ISR; перенос метаданных/поиска в Postgres `tsvector` — только при необходимости поиска по абзацам или серверной фильтрации RBAC.

- [ ] **Nginx Reverse Proxy (`docker-compose.prod.yml` — Self-Hosted / VPS Learning Track):**
  1. **Прямая маршрутизация `/api/*` из Nginx в `api:4000`** (убирает двойной хоп через Next.js `rewrites()`, сохраняет `TRUST_PROXY_HOPS=1` и разгружает сокеты `web` от SSE).
  2. **Удаление хост-портов у `api` и `web` в `docker-compose.prod.yml`** (единственная точка входа — Nginx `80`/`443`).
  3. **Заголовки доверия и защита от спуфинга IP:** `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`, `Host` (без недоверенного `X-Forwarded-Host`).
  4. **Long-Lived SSE (`location = /api/telemetry/stream`):** `proxy_http_version 1.1`, `Connection ''`, `proxy_buffering off`, `proxy_cache off`, `chunked_transfer_encoding off`, `proxy_read_timeout 16m`.
  5. **Порядок старта:** `depends_on` с `condition: service_healthy` для `web` и `api`.
  6. **Дополнительно:** TLS Termination, кэш `/_next/static/`, L7 `limit_req_zone`.
- [ ] **Re-Scoped DB-Backed Knowledge Base Search & Metadata Index (опционально — Фаза 2 CMS):**
  - Прагматичный вариант: `.mdx` в Git/SSG, а в PostgreSQL (`Prisma 7`) синхронизация метаданных/текста с `tsvector` + GIN для `GET /api/knowledge/search` поверх `KnowledgeSearchPayloadSchema`.

---

## 🔧 Инфраструктурный и Архитектурный Бэклог

> Временные `pnpm`-оверрайды и upstream-воркараунды для плановой ежемесячной ревизии вынесены в отдельный файл **`.agents/dependency-maintenance.md`**.

### 1. Security & Auth Extensions (`apps/web`, `apps/api`)

- [x] **Full Auth v2 (Выполнено, Батчи A–E — см. `.agents/architecture/auth-full-spec.md`) — Email + Password Registration, Strict Email Verification (6-digit OTP + Link) & Forgot/Reset Password (`apps/api`, `apps/web`, `PostgreSQL`, `Redis`, `Brevo`/`Resend` HTTPS):**
  1. **Батч A (выполнен):** контракты `@repo/shared-schemas`, Prisma 7 модели `User` (`firstName?`, `@@index([lastLoginAt])`), `AuthSession`, `UserOnboardingStep` (`EXPLORATION_STEPS.ACCOUNT_AUTH`), `AuthToken`, асинхронный `crypto.scrypt` (`N=16384, r=8, p=1, maxmem=32MB`), `seed:admin`, ревизия `ANALYTICS_EVENTS`.
  2. **Батч B (выполнен):** `MailModule` (`ConfigurableModuleBuilder`, строго HTTPS `443` без SMTP: Brevo + Resend + Dev Console fallback + silent prod no-op, EN/RU/UK шаблоны, Sentry key scrubbing).
  3. **Батч C + C.5 (выполнен):** Backend Auth & Onboarding Core (`sub` + `sid` JWT без `email`, `authUserRevokedBefore` в Redis, dummy `scrypt`, `@Throttle`, удаление `ADMIN_SECRET_PASSCODE`, `SENSITIVE_BODY_KEYS`, безопасный dev/demo auto-seed `admin@workfolio.dev` / `demo@workfolio.dev` строго при `nodeEnv === 'development' || isDemoMode`), декомпозиция `PrismaService` на доменные репозитории (`repositories/{auth,knowledge-metrics,system-events}.repository.ts`) и `auth-crypto.util.ts`.
  4. **Батч D (выполнен):** Минималистичный Privacy-First `AuthModal` (переключатель `Sign In / Sign Up`, Privacy & Zero-Spam Notice на `Sign Up`, Zero-CLS 4-сегментный `PasswordStrengthMeter` с анти-повтором, Enterprise form reset, слот `socialAuthSlot`, capability-gated dev/demo подсказка, `Verify Email` OTP + `Forgot Password`), `/[locale]/auth/{verify-email,reset-password}` (`replaceState`, `noindex`, `data-ph-no-capture`), инкрементальный автосинк онбординга, Zero-Flicker Atomic Logout, чистка `/knowledge-base` от замков и декомпозиция `widgets/header/`.
  5. **Батч E (выполнен):** Обновлён Playwright E2E (`auth-modal.page.ts`, `rbac-and-observability.spec.ts`), синхронизированы `SECURITY.md`, корневой `README.md` (таблица локальных dev/demo кредов), `.agents/{backend/security-jwt,frontend/security-auth}.md`, `engineering-roadmap.ts`, `/llms.txt` и статьи `this-project/security/*` (`en/ru/uk`) + подготовлен пошаговый Production Rollout Runbook для Neon (`DROP SCHEMA` ➔ `init_auth` ➔ `prisma:seed` ➔ `seed:admin`) и Render.
  6. _(Отложенный задел на будущее / `deferred` — сейчас НЕ реализуем, пока аккаунтов немного, храним всех пользователей):_ периодическая очистка неактивных `USER`-аккаунтов с `lastLoginAt < now - 6 months` (индекс `@@index([lastLoginAt])` уже заложен в схеме заранее; строго `role = 'USER'`, никогда не трогать `ADMIN`).
- [ ] **Social OAuth 2.0 / OIDC Auth (Google + GitHub — следующая сессия, `$0/мес`):**
  1. **Модель БД (`Prisma 7` + 1 миграция):** таблица `UserOAuthAccount` (`id`, `userId -> User onDelete: Cascade`, `provider: 'GOOGLE' | 'GITHUB' | 'TELEGRAM'`, `providerAccountId`, `email?`, `createdAt`, `@@unique([provider, providerAccountId])`, `@@index([userId])`) + перевод `User.passwordHash` из `String` в опциональный `String?` (для OAuth-only аккаунтов с возможностью задать пароль позже через Reset Password; в `AuthService.login()` аккуратно проверять `if (!user.passwordHash)` + dummy `scrypt`, чтобы не раскрывать способ регистрации).
  2. **Env-переменные, конфиг и эндпоинты (`apps/api` zero-dep `fetch` + `node:crypto`):**
     - Опциональные пары env в `apps/api/src/config/app.config.ts` и `.env.example`: `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID` + `GITHUB_CLIENT_SECRET` (добавить `googleclientsecret` и `githubclientsecret` в `SENSITIVE_BODY_KEYS` в `apps/api/src/instrument.ts`).
     - Единые same-origin маршруты (работают через Next.js `/api/*` rewrites как на `http://localhost:3000`, так и на `https://greatest-workfolio.vercel.app`):
       - `GET /api/auth/oauth/google` & `GET /api/auth/oauth/google/callback`
       - `GET /api/auth/oauth/github` & `GET /api/auth/oauth/github/callback`
     - В Google Cloud Console (OAuth 2.0 Web Client) и GitHub OAuth App регистрируются ровно эти два callback URL (`localhost:3000` + `greatest-workfolio.vercel.app`).
  3. **Безопасность OAuth 2.0 / OIDC (Best Practices):**
     - **Authorization Code Flow + PKCE (`S256`)** строго на бэкенде (никаких сторонних токенов в браузере и никакого Implicit Flow).
     - **CSRF, Replay & Open-Redirect защита:** одноразовые `{ provider, nonce, codeVerifier, redirectPath, locale }` в Redis (`TTL 10m`, атомарный `GETDEL`) + привязка к `HttpOnly, SameSite=Lax` cookie (`auth_oauth_state`, `Path=/api/auth/oauth`); `redirectPath` строго санитизируется (только относительные пути `/` без `//` и внешних URL), а все OAuth-ответы несут `Cache-Control: no-store, private`.
     - **Safe Account Linking (защита от Account Takeover / Pre-Hijacking):** авто-привязка к существующему `User` по `email` допускается **строго** при подтверждённом email с обеих сторон:
       - **Google:** `openid email` + проверка `email_verified === true` и совпадения `aud`/`nonce` в ID Token.
       - **GitHub:** `read:user user:email` + запрос `GET https://api.github.com/user/emails` с выбором строго записи `primary === true && verified === true` (если у GitHub-аккаунта нет подтверждённого email — мягкий редирект `/?authError=oauth_email_unverified` без создания полубитой записи).
       - Привязка к существующему `User` разрешена только при `User.emailVerifiedAt !== null`; OAuth **никогда** не повышает роль до `ADMIN`.
     - **Minimal Scopes & Zero Provider Token Storage:** сторонние access/refresh токены Google/GitHub в БД **не сохраняются** — после верификации сразу выпускается наша стандартная Dual-Token сессия (`kb_access_token` 15m + `kb_refresh_token` 7d + `kb_has_refresh=1`) и редирект на `redirectPath` (с фолбеком на `/knowledge-base`).
     - **Capability Gating в модульном `SocialAuthDivider`:** экспонировать `capabilities.oauthProviders: { google: boolean; github: boolean; telegram: boolean }` в `@repo/shared-schemas` + `GET /api/capabilities`, и подключить напрямую в уже выделенный `apps/web/src/features/auth/ui/social-auth-divider.tsx` (не трогая остальной `AuthModal`) + обработать query-ошибки (`?authError=...`) мягким баннером.
  4. **Email Quota Hardening, Anti-Temp-Mail & OAuth Failover (`$0/мес`, защита квоты Brevo 300/день):**
     - **Суточные квоты в Redis (`INCR` + `EXPIRE`):** `5 писем / сутки` на IP (`mail:quota:ip:<ip>:<YYYY-MM-DD>`), `3 письма / сутки` на email (`mail:quota:email:<sha256>:<YYYY-MM-DD>`) против email-bombing, и глобальный счётчик `mail:quota:global:<YYYY-MM-DD>`.
     - **Priority Quota Reservation (SRE Circuit Breaker):** при `240/300` — алерт в Telegram `#alerts`; после `250/300` — автоматически отключать email-отправку для новых `Sign Up` (переводя новичков в Google/GitHub), оставляя **50 писем в резерве строго для `Forgot Password`** существующих аккаунтов (при этом забытый пароль для Gmail/GitHub-аккаунта дополнительно решается через Safe Account Linking без писем).
     - **Structured `MailModule` Fallback + Telegram `#alerts` (`401`/`403` & `429`/`402`) + UI Warning Banner:** при `401`/`403` от Brevo (включая авто-протухание ключа через **90 дней неактивности**) и при `429`/`402` (исчерпана квота) возвращать структурированный статус (`MAIL_PROVIDER_AUTH_FAILED` / `MAIL_QUOTA_EXCEEDED`), мгновенно слать алерт в Telegram `#alerts` (cooldown 30m) и показывать в `AuthModal` спокойный `Warning`-баннер с предложением мгновенного входа через Google / GitHub.
     - **Disposable / Temp-Mail Blocklist:** локальная проверка домена email на `Sign Up` по компактному списку одноразовых почт (`mailinator.com`, `10minutemail.com`, `yopmail.com` и др.) до вызова `MailModule` (`400` с подсказкой использовать обычный email или OAuth).
     - _(Опционально при ботнет-атаках):_ capability-gated **Cloudflare Turnstile** (`$0/мес`, невидимая проверка) строго на `Sign Up` и `Forgot Password` при заданном `TURNSTILE_SECRET_KEY`.
- [ ] **Telegram Bot — Фаза 2: Персональный Welcome + Беспарольный вход через Deep Link & SSE (`@GreatestWorkfolioBot`, `apps/api`, `PostgreSQL`):**
  1. Переиспользовать того же бота из `Baseline v0.11.0` (`TELEGRAM_BOT_TOKEN`, 32+ символьный `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ADMIN_CHAT_ID`); `grammy` (native ESM) или zero-dep `fetch` + привязка к `User` / `UserOAuthAccount` (`provider = 'TELEGRAM'`) и модели одноразовых токенов в Prisma 7.
  2. **Три сценария Deep Link (обход антиспам-запрета Telegram писать первым по `@username`/телефону):**
     - `?start=welcome_<nonce>`: кнопка _«Получить Welcome и PDF CV в Telegram»_ ➔ пользователь жмёт `Start` ➔ бот присылает персональное приветствие с Inline-кнопками (`PDF CV`, `16 ADR`, `Написать @Kri4evskiy`).
     - `?start=auth_<nonce>`: кнопка **`Continue with Telegram`** прямо в Social Auth слоте `AuthModal` (`POST /api/auth/telegram/init` сохраняет `SHA-256` хэш 24-байтного `nonce` на `10 мин` + открывает `https://t.me/GreatestWorkfolioBot?start=auth_<nonce>` / QR-код для десктопа) ➔ пользователь жмёт `Start` в Telegram ➔ вкладка на сайте **автоматически авторизуется через SSE** (`POST /api/auth/telegram/exchange` ➔ наша стандартная `HttpOnly` JWT-сессия).
     - `?start=recap_<nonce>`: _«Отправить мою воронку визита + PDF CV в Telegram»_ (синергия с Вау-эффектом №5) ➔ бот присылает персональный отчёт по исследованным фичам и пройденным шагам из `UserOnboardingStep`.
  3. Dev: Long Polling (`getUpdates`); Prod: `POST /api/auth/telegram/webhook` с `crypto.timingSafeEqual` по `X-Telegram-Bot-Api-Secret-Token`.
  4. Приватность, строгий `@Throttle`, Capability Gating при отсутствии `TELEGRAM_BOT_TOKEN` и **обязательная подборка ссылок/статей пользователю** для изучения паттерна.

### 2. Observability, SEO & Deployment Extensions

- [ ] **Расширение Capability-Gated UI для новых фич (Admin Cloud FinOps, S3/R2, MCP, GitHub Pulse, Telegram Bot):** показывать фичу `disabled` / `aria-disabled` с локализованной плашкой при отсутствии ключа.
- [ ] **Cross-Domain API Deployment (`NEXT_PUBLIC_API_URL`):** при выносе `apps/api` на отдельный домен добавить `NEXT_PUBLIC_API_URL` в `.env`, `.env.example`, `turbo.json`, пробросить `baseURL` в `apiClient` и `EventSource`, и добавить домен в CSP `connect-src`.
- [ ] **Article-Level OpenGraph Previews (`/knowledge-base/[...slug]/opengraph-image.tsx`):** опциональный генератор превью второго уровня из `title`, `category` и `#tags`.
- [ ] **Опционально — завершить `sameAs` Entity Graph:** добавить боевой URL в About репозитория GitHub и шапку PDF-резюме (`public/cv/*.pdf`) (в LinkedIn `Featured` + `Contact Info` уже добавлен).
- [ ] _(Отложено / `deferred`)_ **Живой агент `@nestjs/ai`:** не нужен, пока поиск закрывает `Cmd+K` и Read-Only MCP за `$0/мес`; при возврате — строго за `@UseGuards(JwtRolesGuard)` с `maxOutputTokens`.

---

## 📚 План наполнения контентом Базы Знаний (Content Expansion)

> Инфраструктура `.mdx` (`Zero-Eval HAST`) и клиентские острова полностью готовы. Тяжёлые песочницы развиваются в `/[locale]/lab` с двусторонними ссылками из статей.

- [ ] **Новые архитектурные статьи в `this-project/` (осталось):**
  1. `this-project/frontend-architecture/system-status-observability-and-offline-query-cache.{en,ru,uk}.mdx` — **System Observability (`/system-status`), Capability-Gated UI, Offline `TanStack Query` + `IndexedDB` Allowlist, `BroadcastChannel` Sync & Native `next/root-params`** (плюс CJS/ESM `Reflector` мост в NestJS 12).
- [ ] **Цикл из 3 профильных статей по безопасности в `others/security/`:**
  1. `frontend-browser-security-playbook.{en,ru,uk}.mdx` — CSP, `HttpOnly`/`__Host-`, DOM/AST-санитизация, Open Redirect, Clickjacking, WebAuthn/Turnstile.
  2. `backend-api-gateway-security-playbook.{en,ru,uk}.mdx` — «7 ошибок JWT на код-ревью», `15m Access + Rotating Refresh`, Redis Rate Limiting, BOLA/IDOR, Race Conditions, Zod против Mass Assignment, MCP sandboxes.
  3. `devops-supply-chain-container-security.{en,ru,uk}.mdx` — Docker isolation, `non-root`/`cap_drop: ALL`/`read_only`, `allowBuilds`/`--ignore-scripts`, GitHub Actions hardening.
- [ ] **Расширение раздела «Архитектура» (`architecture-devops/`):**
  1. `architecture-devops/networking/nginx-reverse-proxy-load-balancing-and-sse.{en,ru,uk}.mdx` — Top 8 NGINX Use Cases & SSE Streaming.
  2. **Новая подтема `architecture-devops/observability-monitoring/`** _(добавить ключ `'observability-monitoring'` в `LOCALIZED_SUBTOPIC_LABELS` в `packages/shared-schemas/src/knowledge.schema.ts` при создании)_: `production-monitoring-sentry-posthog-and-alerting-guide.{en,ru,uk}.mdx` — **Практический полевой гайд по Observability & Monitoring для Senior/DevOps**: три столпа (Errors / Traces / Product Analytics & Replays), как правильно читать Sentry (`Issues`, `Breadcrumbs`, `Tags`, `Traces` водопад `Next.js ➔ NestJS ➔ Prisma`) и PostHog (`Persons`, `Session Replay`, `Funnels`, `HogQL`, расчёт квот), связка **Sentry + PostHog + Telegram Ops** с кодом (склейка `distinctId`, `get_session_replay_url()` в `beforeSend`, подписанные вебхуки и anti-spam cooldown), и чек-лист «когда и какой мониторинг подключать на разных стадиях продукта».
- [ ] **Новая подтема `architecture-devops/performance-profiling/` (Performance, Bundle Analysis & Browser Profiling — добавить ключ `'performance-profiling'` в `LOCALIZED_SUBTOPIC_LABELS` в `packages/shared-schemas/src/knowledge.schema.ts` + реальные скриншоты интерфейсов):**
  1. `architecture-devops/performance-profiling/nextjs-bundle-analyzer-treemap-guide.{en,ru,uk}.mdx` — **Next.js `@next/bundle-analyzer` (`client.html` / `nodejs.html` / `edge.html`)**: обязательный блок с точными командами запуска (PowerShell: `$env:ANALYZE="true"; pnpm --filter @repo/web build`, Bash/macOS/Linux: `ANALYZE=true pnpm --filter @repo/web build`, почему `.next/analyze/` в `.gitignore`), чтение treemap (`Stat` / `Parsed` / `Gzipped`), почему цвета FoamTree случайны, ловушка двух `react-dom` (App Router vs Pages Router `framework`), отличия static-чанков (`-hash.js`) от lazy-чанков (`.hash.js`), поиск дубликатов через `Search modules`, проверка tree-shaking и реальный кейс-стади портфолио (`0 KB` утечек `shiki`/`esprima`/`remark`/`messages`, трейд-офф `axios` `20.3 KB` gzip + `143 KB` `mime-db` на сервере vs нативный `fetch` `0 KB`, `zod` v4 `27.1 KB` gzip в 1 чанке vs `zod/v4-mini`).
  2. `architecture-devops/performance-profiling/react-devtools-profiler-and-performance-tracks.{en,ru,uk}.mdx` — **React DevTools Profiler & React 19 Performance Tracks**: визуальный гид со скриншотами по Flamegraph, Ranked Chart, Timeline, «Why did this render?», Commit-фазам и проверке работы `React Compiler`.
  3. `architecture-devops/performance-profiling/chrome-devtools-performance-memory-network-and-cwv.{en,ru,uk}.mdx` — **Chrome DevTools Deep Dive (не только Core Web Vitals)**: Main Thread Flame Chart и Long Tasks (`>50ms`), Network Waterfall & Priority/Caching, Memory (Heap Snapshots, Allocation Timeline, поиск утечек памяти и Detached DOM), Coverage (Unused JS/CSS), Rendering (Paint Flashing, Layout Shift Regions, Layers) и диагностика LCP/INP/CLS.
- [ ] **Свежие возможности `React 19.2+` в `react/react-19/`:**
  - `react/react-19/react-19-2-activity-effect-event-and-view-transitions.{en,ru,uk}.mdx` — `<Activity>`, `useEffectEvent`, `<ViewTransition>`, `React Performance Tracks`.
- [ ] **Новые инженерные статьи `.mdx` по бэкенду:** `nestjs/` (`DI & Custom Providers`, `Guards / Pipes / Interceptors`, `NestJS Microservices + SSE`).

---

## ☁️ Архитектура боевого Cloud-деплоя (Краткая карта)

> Полная конфигурация env-переменных, лимитов, Build Filters, `cron-job.org` и **Cloud Troubleshooting Runbook** для AI-агентов вынесена в **`.agents/architecture/docker-deploy.md` (Раздел 5)**.

```text
[ Браузер ] ──(1) HTML / RSC / Edge Proxy──────────► [ Vercel Hobby fra1: apps/web ] (rewrites /api/*)
            └─(2) REST / SSE / HttpOnly Cookies────► [ Render Free EU: apps/api ] ──(opt TCP :4001)──► [ telemetry-ms (Docker/VPS) ]
                                                                 ├──DATABASE_URL──► [ Neon.tech Postgres 18 (0.25–0.5 CU) ]
                                                                 └──REDIS_URL─────► [ Upstash Redis EU (Free TLS, Live) ]
```
