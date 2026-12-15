# 🛠️ Tech Debt & Post-MVP Backlog

## 📌 Текущая база (Production Baseline — `v1.0.0`)

Архитектурное ядро, pre-deploy hardening gate, переезд на **Node.js 24 LTS**, живой `$0/мес` EU-деплой, **Full-Stack Production Observability (`Sentry v11` + `PostHog EU` + `Telegram Admin Ops`)**, **Production Redis (`Upstash Redis EU`)**, **Editorial Redesign**, **Admin Cloud FinOps**, **Full Auth + Social OAuth (`Google` & `GitHub` PKCE)** и **Storybook 11** завершены и проверены в бою (подробности и 17 ADR — в `.agents/{frontend,backend,architecture}/*` и статьях `this-project/`):

- **Monorepo & DX:** `Node.js 24 LTS` + `pnpm 12.29.0` + `Turborepo 2.11` + `TypeScript 7.0.2` (native Go compiler) + `Biome 2.6.10` (`noImportCycles: error`, TS/JS/JSON/CSS/MD/YAML) + `Lefthook` · `@repo/shared-schemas` (`Zod v4`) + `@repo/ui` (`Tailwind CSS v4.3.5` + `Storybook 11`, 18/18 компонентов + Pattern Recipes) · 4-уровневое QA (`Vitest 5`: **61 файл / 233 теста** + `V8 coverage` + `Vitest UI :5124`, `Supertest` HTTP E2E, live Postgres/Redis `db-integration`, `Playwright` POM) · Multi-stage `Docker` (`node:24-alpine`, `docker-compose.yml` demo + hardened `docker-compose.prod.yml` с `redis:7-alpine`, `init: true`, `read_only: true`, `cap_drop: ALL`, `chmod 600` `/tmp/redis.conf` + AOF + `noeviction`) + 8-джобный `GitHub Actions CI/CD` (кэшированный `actionlint v1.7.12` с retry, `security-audit.yml`, ручной `api-keep-alive.yml`, `dependabot.yml`).
- **Frontend (`apps/web`):** `Next.js 16.5.1` (`React 19 Compiler`) · `FSD-Modular` · `next-intl` (`EN/UK/RU`, SSG, `pickIntlMessages` slicing) · Strict Edge Auth Gate (`/` + `/architecture` + `/cv` публично; `/knowledge-base**` и `/system-status*` за `Edge Web Crypto JWT` + минималистичный Privacy-First `AuthModal` с 4-сегментным `PasswordStrengthMeter`, `/auth/{verify-email,reset-password}` с `replaceState` + `noindex`, Zero-Flicker Atomic Logout и **Gold-Standard Edge Proxy Silent Refresh** через `kb_has_refresh=1`, `auth-refresh-coordinator.ts` с `navigator.locks` и single-flight `401`, проактивный `12m` refresh) · `TanStack Table v9` · `Cmd+K` SSG-индекс + `MiniSearch` · `/[locale]/system-status` (с `Admin-Only UI Guard` `enabled: isAdmin`, `data-ph-no-capture="true"` и скрытием внешних дашбордов в dev/demo) · `CvDocumentShowcase` Server Island · `robots.ts` + `sitemap.ts` + `/llms.txt` + `JSON-LD` + `opengraph-image.tsx` (`1200×630` + `summary_large_image`) · `Zero-Eval HAST MDX Engine` + `Dual-Theme Shiki v4` · `TanStack Query v5` (`IndexedDB` allowlist `['knowledge']`) · ref-counted `EventSource` SSE · строгий `A+` `CSP` / `HSTS` / `CORP` · **Observability:** `@sentry/nextjs@11.23.0` (`/monitoring` + типизированный `/sentry-tunnel`, автоудаление source maps, PostHog Replay cross-link), `posthog-js` EU (`/ingest`, `identified_only`, `maskAllInputs: true`, `<ObservabilityIdentityBridge />`).
- **Backend (`apps/api` & `apps/telemetry-ms`):** `NestJS 12 ESM` (`rawBody: true`, `CsrfOriginMiddleware`, `Helmet`, `TRUST_PROXY_HOPS`, `enableShutdownHooks()` + `takeUntil(shutdown$)`, `X-Request-Id`, `TimeoutInterceptor` 15s) + `Prisma 7` (доменные репозитории `repositories/{auth,knowledge-metrics,system-events}.repository.ts`, `@prisma/adapter-pg` с лимитами `pg.Pool` `max: 5` под Render 512 MB / Neon Scale-to-Zero + bounded In-Memory fallback + `KNOWN_KNOWLEDGE_SLUGS` allowlist + UUID dedup) + **Redis Layer (`RedisModule` поверх `ioredis`):** атомарный Lua `RedisThrottlerStorage` с In-Memory fallback, Cache-Aside + TTL Jitter (`60s ± 10%` `knowledge/metrics*` с анти-Cache-Flooding `offset <= 200` и `O(1)` versioned invalidation; `15s ± 10%` `telemetry/stats`), `SET NX EX 86400` `helpful` dedup, **`Sorted Sets` Trending Articles Leaderboard** (`GET /api/knowledge/trending`, `views + 5×helpful` + `database-fallback`), маскирование `redactUrlCredentials()` и TLS `rediss://` guard · **Full Auth v2 & MailModule:** `Email + Password` (`crypto.scrypt` async + `timingSafeEqual`), строгая верификация (6-значный OTP + одноразовая ссылка, `maxAttempts: 5`), HTTPS `MailModule` (Brevo / Resend / Dev Console `[DEV MAIL]` / silent prod no-op), `15m` HS256 `HttpOnly` Access JWT (`jti` + `sub` + `sid`, 0 `email` PII) + `7d` opaque `kb_refresh_token` (`Path=/api/auth`, `SHA-256` хэш в `AuthSession`, Lua `ROTATE_REFRESH_TOKEN_LUA_SCRIPT` с Reuse Detection в `Telegram #alerts`/PostHog, Zero-SQL мгновенный отзыв `auth:revoked:<sid>` и `auth:user:revoked-before:<userId>` с fail-closed для `ADMIN`), кросс-девайсная синхронизация `UserOnboardingStep` и безопасный Zero-Setup Dev/Demo auto-seed строго вне `production` · `@Roles(ROLES.ADMIN)` diagnostics + Cloud FinOps + TCP-микросервис телеметрии (`:4001`, SSE лимиты `2/IP`, `50` global, `3m` TTL + `res.once('close')` teardown, `telemetryMode`) · **Observability & Ops (`.agents/architecture/observability.md`):** `@sentry/nestjs@11.23.0` (`node --import ./apps/api/dist/instrument.js`, строго `5xx` + auth/mail key scrubbing), `posthog-node` (`$process_person_profile: false`), `TelegramNotifierService` (`#errors`/`#visitors`/`#alerts` + cooldown) и подписанные fail-closed вебхуки `/api/webhooks/{sentry,posthog}`.
- **Live Cloud Production (`$0/мес`, EU Frankfurt — детали и Troubleshooting Runbook в `.agents/architecture/docker-deploy.md` §5):** **Vercel Hobby (`fra1`, Node `24.x`, native Skip Deployments, Toolbar OFF)** (`https://greatest-workfolio.vercel.app`) ➔ **Render Free Docker (`Build Filters`, `NODE_OPTIONS=--max-old-space-size=384`, `TRUST_PROXY_HOPS=2`, `telemetryMode: "in-process-fallback"`)** (`https://workfolio-api.onrender.com`) ➔ **Neon.tech Free (`PostgreSQL 18`, `0.25–0.5 CU`, `Scale to Zero 5 min`, `History 6h`)** + **Upstash Redis Free (`workfolio-redis`, EU Frankfurt, TLS `rediss://`, Eviction ON, `rateLimiter: "redis"`, `redisCache: true`)** + внешний **`cron-job.org`** (`*/10` на `/api/health` без SQL- и Redis-запросов) + **Sentry EU** (`workfolio-web` + `workfolio-api`) + **PostHog EU** + **Telegram Admin Ops** + Google Search Console / OG-индексация.

---

## 🔥 Приоритетная очередь разработки (Next Up — Инженерно-чистый порядок)

> **Политика ролей (`RoleEnum`):** строго 3 роли доступа — `GUEST` (без куки), `USER` (прошёл auth) и `ADMIN` (владелец портфолио). `VisitorRoleTypeEnum` используется исключительно как бейдж профиля визитора, не как уровень прав.
> **Политика Free-Tier:** все лимиты (rate limiting, SSE, in-memory fallback, пагинация, TTL, V8 heap, Neon CU, Upstash commands) проектируются жёстко, чтобы исключить исчерпание бесплатных квот Vercel Hobby / Render Free / Neon.tech / Upstash.
> **Инвариант `/llms.txt` & `/api/capabilities` (ОБЯЗАТЕЛЬНО после каждого этапа):** после добавления/изменения роутов (включая `/[locale]/lab`), подключения интеграций (`S3/R2`, `MCP`, `Resend`, `Telegram Bot v2`) или роста числа тестов агент **обязан** проверить `apps/web/src/app/llms.txt/route.ts` и `README.md` — публичная спецификация должна на 100% совпадать с живым ответом `GET /api/capabilities`.

---

### Приоритет №1: Интерактивная лаборатория `/[locale]/lab` (Engineering Lab — Full Edge Auth, Wave 1 & Wave 2)

> **Почему сейчас:** редакционный редизайн (где `Lab · Soon` уже откалиброван в сетке хедера и Bento Card) и `Admin Cloud FinOps` завершены в `Baseline v1.0.0`. Лабораторию можно развивать чисто и итеративно в две волны с route-level code-splitting (`0 KB` лишнего JS в `/knowledge-base`), опираясь на 3-уровневую таксономию песочниц из `.agents/architecture/enterprise-infrastructure-roadmap.md` §3 (`tier: 'client-island' | 'live-backend'`).
> **Модель доступа:** весь `/[locale]/lab` и `/[locale]/lab/[slug]` **полностью закрыты за Edge Auth** (`apps/web/src/proxy.ts` + `app-routes.ts` allowlist редиректов + Full Auth / Silent Refresh); в публичный `sitemap.ts` `/lab` не включается.

- [x] **Новый роут `/[locale]/lab` (Engineering Lab / Interactive Playground — 5 живых стендов, Приоритет №1 завершён ✅):**
  - **Зачем:** отделить тяжёлые интерактивные песочницы от текстовых `.mdx`-статей, получить полноэкранный canvas вместо узкой `prose`-колонки и изолировать бандлы через route-level code-splitting.
  - **Структура (FSD-Modular):** новый слайс `apps/web/src/features/interactive-labs/*` + реестр `entities/interactive-lab/lab-registry.ts` + роуты `apps/web/src/app/[locale]/lab/page.tsx` и `apps/web/src/app/[locale]/lab/[slug]/page.tsx`, активация уже заложенного пункта `Lab` в шапке и Bento Card (`APP_ROUTES.lab`).
  - **Двусторонняя синхронизация `Knowledge Base ↔ Lab` (без ручного дублирования и битых ссылок):**
    - Единый типизированный реестр `LAB_REGISTRY` хранит `slug`, `tier` (`'client-island' | 'live-backend'`), `wave` (`1 | 2`), локализованные метаданные (`en`/`ru`/`uk`), `relatedArticlePaths` (массив `routePath` из Базы Знаний) и `backendCapabilities` (например, `['redisCache']`).
    - **`KB ➔ Lab` (автоматически):** на странице статьи `[...slug]/page.tsx` сервер вызывает `getLabsForArticle(article.routePath)` и автоматически рендерит карточку-переход **«Open Interactive Lab ➔ `/lab/<slug>?from=<routePath>`»** без ручных правок в 3 локалях `.mdx` (плюс опциональная директива `::lab{slug="..."}` для точечной вставки в текст).
    - **`Lab ➔ KB`:** внутри `/lab/[slug]` отображается кнопка возврата `← Back to Article` (из `?from=...`), боковая панель со всеми `relatedArticlePaths`, а в `XYFlow` клик по конкретному узлу открывает карточку со ссылкой на соответствующую статью.
    - **CI-страховка:** unit-тест в Vitest проверяет, что каждый `routePath` из `LAB_REGISTRY` существует среди реальных `.mdx`-файлов (0 битых ссылок при рефакторинге статей).
  - **Волна 1 (MVP — ядро лаборатории, Батчи 1–4):**
    1. **Батч 1 (`✅ выполнен`) — Каркас `/[locale]/lab` + Edge Auth + `KB ↔ Lab` + раздел `technologies/xyflow`:** `LAB_REGISTRY`, защита в `proxy.ts` + `app-routes.ts`, хаб `/lab` и shell `/lab/[slug]`, активация `Lab` в хедере и Bento Card, автоматическая карточка `KB ➔ Lab` в статьях, гайд `technologies/xyflow/react-flow-controlled-vs-uncontrolled-guide.{en,ru,uk}.mdx` и CI-тест валидности `routePath`.
    2. **Батч 2 (`✅ выполнен`) — `@xyflow/react` Interactive Node Builder (`/lab/xyflow-architecture`, `tier: 'client-island'`):** переключатель Controlled vs Uncontrolled режимов, drag-and-drop узлы, валидация циклов (BFS DAG guard), undo/redo, пресеты Monorepo / Edge Auth / Flow Basics, мини-карта, экспорт JSON + клик по узлу ➔ переход в связанную статью Knowledge Base.
    3. **Батч 3 (`✅ выполнен`) — Redis Rate Limiter, Cache-Aside & Controlled Batch Throughput Lab (`/lab/redis-playground`, `tier: 'live-backend'`):** `LabModule` (`GET /api/lab/redis/probe` с `@Throttle 6/15s` + `Server-Timing` и `POST /api/lab/redis/batch-benchmark` с `@Throttle 3/30s` на 5 000 событий через Token Bucket / Backpressure), `RedisPlaygroundLab` («Burst 10 requests» `MISS ➔ HIT ➔ 429` + Batch Benchmark HUD) и unit-тесты `lab.service.spec.ts`.
    4. **Батч 4 (`✅ выполнен`) — Синхронизация Волны 1:** доработан UX `/lab/redis-playground` (живой предпросмотр Token Bucket, визуальная шкала Backpressure, empty-state), синхронизированы `README.md`, `/llms.txt`, `sitemap.ts` (подтверждено отсутствие `/lab`), `apps/{web,api}/README.md`, `.agents/*`, статья `redis-rate-limiting-cache-and-session-revocation.{en,ru,uk}.mdx` и полный прогон Vitest.
  - **Волна 2 (Commercial-Parity Labs — закрытие разрыва с коммерческим резюме, Батчи 5–8):**
    5. **Батч 5 (`✅ выполнен`) — High-Load 10 000+ SKU Storefront & 5 000 events/s Stream Lab (`/lab/high-load-storefront`, `tier: 'client-island'`):** прямой ответ на коммерческий опыт (`50k DAU / 10k SKU` витрины) без DDoS на `$0` облако — генерация 10 000–50 000 SKU и фасетная фильтрация/сортировка в **Web Worker** (`sku-catalog.worker.ts`, 0 мс блокировки Main Thread), виртуализация `@tanstack/react-virtual` (60 FPS) + симулятор потока **1 000 / 5 000 / 10 000 обновлений цен/остатков в секунду** через `requestAnimationFrame` + кольцевой буфер `RingTickBuffer` с живым сравнением **Optimized (Virtual + Worker + rAF) vs Naive React (Direct DOM)** и Live FPS HUD (+ `sku-catalog-engine.test.ts`).
    6. **Батч 6 (`✅ выполнен`) — `D3.js` Live Financial & Read-Only RWA Market Analytics Lab (`/lab/rwa-onchain-explorer`, `tier: 'live-backend'`):** живое доказательство опыта с `D3.js` и финансовой аналитикой **со 100% безопасностью (строго Read-Only)** — `RwaLabService` (`GET /api/lab/rwa/metrics` поверх ~3 КБ Binance Vision klines для `PAXG/USDT`, `ONDO/USDT`, `ETH/USDT`, `BTC/USDT`, 60s Redis Cache-Aside с `bypassCache`, 3-state Circuit Breaker `CLOSED`/`OPEN`/`HALF_OPEN` + synthetic fallback, **0 кошельков, 0 приватных ключей и 0 транзакций**), tree-shaken `D3.js v7` график с **Volume Bar Histogram**, **SMA-7/20** оверлеем, `d3.brushX()` зумом и crosshair-бисектором (+ `rwa-lab.service.spec.ts`, `rwa-format.test.ts`).
    7. **Батч 7 (`✅ выполнен`) — React 19 Compiler & Render Tree Lab (`/lab/react-compiler`, `tier: 'client-island'`):** интерактивный визуализатор 6-узлового дерева рендеров с живыми счётчиками коммитов (`React 19 Compiler` auto-memoization vs `Legacy (No Memo)` vs точечный `"use no memo"` opt-out + локальная инвалидация `TanStack Query`), двусторонней связкой с 3 профильными статьями KB (`react/compiler/*`, `react-compiler-config-boundaries`) и unit-тестами `react-compiler-engine.test.ts`.
  - _(Расширения лаборатории — **Stripe Embedded Checkout Sandbox** и сохранение пользовательских пресетов в PostgreSQL — вынесены ниже в отдельный раздел **«Дополнительные идеи для Engineering Lab»**.)_

---

### Приоритет №2: QA & Self-Verifying Docs (`210 ➔ 230+` тестов поверх `/lab`) + `S3/R2` & Enterprise «Вау-эффекты»

> **Почему стоит СТРОГО ПОСЛЕ `/[locale]/lab` (Приоритет №1):** чтобы не переписывать UI/route-тесты дважды во время добавления `/[locale]/lab`, а затем закрыть всю тестовую пирамиду и системные вау-фичи за один проход.

- [ ] **Расширение тестовой пирамиды (`210 ➔ 230+` высокоценных тестов, без «воды») + Self-Verifying Docs-as-Code:**
  - **Build-Time AST Doc Verifier & `::code-ref` Directive (`mdx-ast-parser.ts`):**
    - Расширить `apps/web/src/entities/knowledge-content/lib/mdx-ast-parser.ts` серверной директивой `::code-ref{file="..." symbol="..."}` (`0 KB` клиентского JS — подтягивает актуальный фрагмент исходника на RSC/build-time с подсветкой `Shiki` и ссылкой на файл/строку).
    - Добавить CI Vitest-тест `docs-truth-check.test.ts`, который парсит `this-project/**/*.en.mdx`, проверяет существование каждого упомянутого пути файла и экспортируемого символа в монорепозитории и роняет PR при дрейфе документации от кода.
  - **Frontend (`apps/web`):** `config/__tests__/security-headers.config.test.ts` (CSP без `unsafe-eval`, HSTS, `/cv/` `SAMEORIGIN` vs `/` `DENY`), `app/llms.txt/__tests__/route.test.ts` (полнота каталога публичных гайдов `this-project`, отсутствие `localhost`, закрытых разделов и расхождений с константами SSE/тестов), `app/__tests__/sitemap.test.ts` (индекс без утечки protected-веток `/knowledge-base`, `/system-status`, `/lab`), и обновлённые Playwright E2E-сценарии под `/[locale]/lab`.
  - **Backend (`apps/api`):** тесты на **Admin Cloud FinOps Control Plane** (15m Redis cache hit/miss, `ADMIN`-only guard, `3s` timeout fallback, `Not Configured` gating) и новые Lab-модули (`Stripe` Test-Mode guard + idempotency, Batch Backpressure, `my-journey` zero-IDOR guard).
  - **Синхронизация метрик:** после расширения обновить счётчик тестов в `apps/web/src/app/llms.txt/route.ts` и `.agents/tech-debt-backlog.md`.
- [ ] **Фаза 1 — `S3-compatible Object Storage` (`@aws-sdk/client-s3` для `Cloudflare R2` + локальный `MinIO`):**
  - Оформить `StorageModule` через `ConfigurableModuleBuilder` (`forRoot` / `forRootAsync`, DI-токены в `storage.constants.ts`), выделить `StorageService` в `apps/api` (IAM least-privilege, Presigned URLs, проверка MIME/размера) и подключить `minio` в `docker-compose`.
  - Перевести на `StorageService` отдачу PDF-резюме (`/cv/*.pdf`) с graceful fallback на `public/cv/*.pdf`; переключить индикатор `s3ObjectStorage` на `/system-status`.
- [ ] **Вау-эффект №1 — Multi-Device Security & Active Sessions Control Center (`/[locale]/account/security`) с SSE Force-Revoke:**
  - Закрывает заглушку `Settings · Soon` в `header-session-menu.tsx` поверх уже существующей Prisma-модели `AuthSession` (`ip`, `userAgent`, `createdAt`, `lastUsedAt`, `revokedAt`) и Redis `auth:revoked:<sid>`.
  - Эндпоинты `GET /api/auth/sessions` и `DELETE /api/auth/sessions/:id` (строгая проверка владельца `userId`, zero-dep парсер `User-Agent` браузер/ОС, маскированный IP, бейдж `Current session`).
  - **Мгновенный Force-Revoke (`< 100 ms`):** при отзыве сессии на устройстве A бэкенд пушит `session.revoked` в authenticated SSE-канал устройства B (локальный bus + опциональный Redis Pub/Sub при multi-replica), вкладка B мгновенно чистит клиентский кэш/сторы и переходит на экран входа.
- [ ] **Вау-эффект №2 — Live Security & Architecture Invariant Verifier на `/system-status` (`8/8 Invariants Verified`):**
  - Read-only эндпоинт `GET /api/telemetry/invariants` (Redis-кэш `60s`, `@Throttle(5/min)`), выполняющий 8 детерминированных проверок без раскрытия секретов: (1) `Zero-PII Cookie Contract` (`HttpOnly`/`SameSite`/`Secure`), (2) `Prisma Schema Parity` (`to_regclass()` для всех таблиц `User`, `AuthSession`, `AuthToken`, `UserOAuthAccount`, `UserOnboardingStep`, `KnowledgeMetric`, `SystemEventLog` + ключевые индексы), (3) `Redis ZSET Integrity` (`ZCARD knowledge:leaderboard` vs `COUNT(KnowledgeMetric)`), (4) `Demo Mode Fail-Closed` (`WORKFOLIO_DEMO_MODE === false` в `production`), (5) `TCP Microservice Circuit Breaker` (`CLOSED`/`HALF_OPEN`/`OPEN` + p95 RTT), (6) `Edge vs API JWT Algorithm Pinning` (`HS256` + энтропия `>= 32 bytes`), (7) `CSP & Security Headers Grade`, (8) `Retention Housekeeping Health` (timestamp последнего прогона очистки `SystemEventLog`/`AuthToken`).
  - Лаконичная матрица `8/8 Invariants Verified` на `/system-status` с раскрытием деталей строго для `ADMIN`.
- [ ] **Вау-эффект №3 — Distributed Redis Streams Event Bus + SSE Time-Travel Replay (`Last-Event-ID`) + Circuit Breaker для `telemetry-ms`:**
  - **Redis Streams (`$0/мес` Free-Tier safe):** при каждом событии `XADD telemetry:stream MAXLEN ~ 500 * ...` + присвоение SSE `id: <stream-entry-id>`. Live-доставка остаётся через локальный `Subject` (**без** бесконечного `XREAD BLOCK` polling на Upstash); при реконнекте браузера сервер читает HTTP-заголовок `Last-Event-ID` и через `XRANGE` доигрывает ровно пропущенные события без дублей. На `/system-status` — компактный контрол «Replay last 50 events» с индикатором `Replayed from Redis Stream`.
  - **Resilience Upgrade (`apps/api/src/modules/telemetry/`):** лёгкий Circuit Breaker (`Closed -> Open 30s после 3 ECONNREFUSED/timeout -> Half-Open`) + вынос `TELEMETRY_MS_CLIENT` в `telemetry.constants.ts` ➔ падение задержки fallback с `800ms` до `<1ms`.
- [ ] **Вау-эффект №4 — Public Read-Only `@nestjs/mcp` Server (`Streamable HTTP`) + Live MCP Playground (`$0/мес`):**
  - Модуль `apps/api/src/modules/mcp/*` (строго Read-Only): `get_author_cv`, `query_adr_decisions`, `search_public_knowledge` (`this-project` only), `get_system_capabilities`; Zod-лимиты (`limit <= 17`, `query.max(60)`), `@Throttle` (`20 req/min` через Redis), вкладка **MCP Live Inspector** на `/[locale]/system-status`.
- [ ] **Вау-эффект №5 — Real User Monitoring (RUM) Core Web Vitals Pipeline:**
  - `web-vitals` + `navigator.sendBeacon` ➔ `POST /api/telemetry/vitals` (Zod + rate limit) ➔ агрегация p75 (LCP/INP/CLS/TTFB) в Redis/PostgreSQL + live SSE-трансляция на `/system-status`.
- [ ] **Вау-эффект №6 — Interactive Architecture Trace Explorer (`X-Request-Id` + `Server-Timing` Waterfall Drawer):**
  - Заголовок `Server-Timing` (`db;dur=..., tcp;dur=..., total;dur=...`) в `LoggingInterceptor`; кольцевой буфер последних 20 запросов в `apiClient` + Trace Drawer на `/system-status`.
- [ ] **Вау-эффект №7 — Live GitHub Engineering Pulse со Streaming `<Suspense>` + ISR (`revalidateTag`):**
  - Server-only `GITHUB_TOKEN`, `next: { revalidate: 3600 }`, Redis-кэш, **Circuit Breaker** против таймаутов внешнего API и Capability Gating.
- [ ] **Вау-эффект №8 (Action-First) — Personal Live Visitor Journey & Interactive Session Funnel (`My Session Recap` + Telegram / Email Delivery):**
  - **Идея:** кнопка / drawer **«Моя воронка визита»** (связана с Action-First прогрессом `ExplorationProgress` из `@repo/shared-schemas`) позволяет любому гостю в 1 клик увидеть **живую воронку и таймлайн собственных действий на сайте** (`Landing ➔ Cmd+K / 17 ADR ➔ AuthModal / OAuth ➔ Protected KB / Lab ➔ System Status ➔ PDF CV`), процент исследованных подсистем (`Edge JWT`, `NestJS + Prisma 7`, `Redis Cache`, `SSE`, `PostHog EU`) и получить персональное саммари визита.
  - **Архитектура `$0/мес` (без PostHog Read API `phx_` ключей и без IDOR):**
    - Для `GUEST`: лёгкий клиентский ring-buffer в `sessionStorage` поверх единого реестра `CLIENT_ANALYTICS_EVENTS` (`@repo/shared-schemas`), работает мгновенно и офлайн.
    - Для `USER` / `ADMIN`: серверный **`GET /api/auth/my-journey`** (`@UseGuards(JwtRolesGuard)`, строго по `sub` / `sid` из `HttpOnly` JWT — пользователь видит **исключительно свою** сессию) агрегирует реальные факты из PostgreSQL (`AuthSession` + `UserOnboardingStep` + связанные события по `sessionId`) и склеивает с клиентской воронкой.
  - **Два opt-in канала доставки персонального саммари + PDF CV:**
    1. **Telegram Delivery (синергия с Telegram Bot Фазы 2):** через Deep Link `?start=recap_<nonce>` или напрямую в чат при входе через Telegram Auth — бот `@GreatestWorkfolioBot` присылает карточку пройденной воронки, список изученных фич и PDF CV.
    2. **Email Delivery (`Resend` / `Brevo` Free Tier, zero-dep `fetch`):** опциональная кнопка _«Отправить мой отчёт + PDF CV на email»_ (`POST /api/auth/send-recap-email`, строго `@Throttle` `2 req/10 min`, Zod-валидация email, capability-gated, без лишнего хранения email в БД).

---

### Приоритет №3 (Deferred / Paid VPS Track): Full 5-Service Docker Deploy (`Hetzner ~€4` / `Fly.io ~$5`) + Nginx Reverse Proxy & Re-Scoped Postgres KB Index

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

- [ ] **Email Quota Hardening, Anti-Temp-Mail & OAuth Failover (защита квоты Brevo `300/день`, `$0/мес`):**
  - **Суточные квоты в Redis (`INCR` + `EXPIRE`):** `5 писем / сутки` на IP (`mail:quota:ip:<ip>:<YYYY-MM-DD>`), `3 письма / сутки` на email (`mail:quota:email:<sha256>:<YYYY-MM-DD>`) против email-bombing, и глобальный счётчик `mail:quota:global:<YYYY-MM-DD>`.
  - **Priority Quota Reservation (SRE Circuit Breaker):** при `240/300` — алерт в Telegram `#alerts`; после `250/300` — автоматически отключать email-отправку для новых `Sign Up` (переводя новичков в Google/GitHub), оставляя **50 писем в резерве строго для `Forgot Password`** существующих аккаунтов (при этом забытый пароль для Gmail/GitHub-аккаунта дополнительно решается через Safe Account Linking без писем).
  - **Structured `MailModule` Fallback + Telegram `#alerts` (`401`/`403` & `429`/`402`) + UI Warning Banner:** при `401`/`403` от Brevo (включая авто-протухание ключа через **90 дней неактивности**) и при `429`/`402` (исчерпана квота) возвращать структурированный статус (`MAIL_PROVIDER_AUTH_FAILED` / `MAIL_QUOTA_EXCEEDED`), мгновенно слать алерт в Telegram `#alerts` (cooldown 30m) и показывать в `AuthModal` спокойный `Warning`-баннер с предложением мгновенного входа через Google / GitHub.
  - **Disposable / Temp-Mail Blocklist:** локальная проверка домена email на `Sign Up` по компактному списку одноразовых почт (`mailinator.com`, `10minutemail.com`, `yopmail.com` и др.) до вызова `MailModule` (`400` с подсказкой использовать обычный email или OAuth).
  - _(Опционально при ботнет-атаках):_ capability-gated **Cloudflare Turnstile** (`$0/мес`, невидимая проверка) строго на `Sign Up` и `Forgot Password` при заданном `TURNSTILE_SECRET_KEY`.
- [ ] _(Отложено / `deferred`)_ **Периодическая очистка неактивных `USER`-аккаунтов (`lastLoginAt < now - 6 months`):** индекс `@@index([lastLoginAt])` уже заложен в Prisma-схеме заранее; строго `role = 'USER'`, никогда не трогать `ADMIN`.
- [ ] **Admin-Only `Security` Knowledge Base Pillar + Minimal Admin RBAC Panel (Персональная лаборатория изучения Security & Управление ролями):**
  1. **Закрытая ветка Базы Знаний `apps/web/content/security/` (`ADMIN`-only RBAC):**
     - **UX и многоуровневый доступ:** новая верхнеуровневая тема **`Security`** отображается в сайдбаре `/knowledge-base` для обычных авторизованных `USER` как **заблокированный раздел** (иконка замка + бейдж `Admin Only` — живая демонстрация RBAC поверх контента), но физически недоступна для чтения никому, кроме `ADMIN` (и пользователей с явно выданной привилегией из админки ниже).
     - **Defense-in-Depth защита контента:**
       - `apps/web/src/proxy.ts` (Edge Proxy): для `/knowledge-base/security*` проверяет не только валидность `HS256` подписи, но и `payload.role === 'ADMIN'` (при отсутствии прав — редирект на `/knowledge-base` с баннером доступа).
       - Server Component `[...slug]/page.tsx`: повторная серверная проверка роли перед чтением `.mdx` с диска (`notFound()` / `403` state).
       - `GET /search-index/[locale]`, `sitemap.ts` и `/llms.txt`: полное исключение статей `security/**` для `GUEST` и обычных `USER` (0 утечек заголовков, тегов и summary).
     - **Учебная программа (Frontend / Backend / DevOps Security — наполняется по мере изучения):**
       - _Frontend / Browser Security:_ XSS (Reflected / Stored / DOM), CSP Level 3 (nonces, `strict-dynamic`, Trusted Types), Clickjacking (`frame-ancestors`), CSRF & `SameSite`, CORS / CORP / COOP / COEP, Open Redirect, Client Storage vs `HttpOnly` Cookies, SRI & Supply Chain.
       - _Backend / API Security:_ OWASP API Top 10 (BOLA/IDOR, BFLA, Mass Assignment), JWT & Session pitfalls (`alg: none`, refresh reuse, timing attacks, scrypt/argon2), SQLi / SSRF / Path Traversal, Rate Limiting & DoS, HMAC Webhooks, Secrets Management.
       - _DevOps / Infra Security:_ Docker Hardening (`non-root`, `read_only`, `cap_drop: ALL`, `no-new-privileges`), Reverse Proxy & Header Spoofing (`X-Forwarded-For`, TLS/mTLS), CI/CD Supply Chain (`persist-credentials: false`, `allowBuilds`, pinned actions), Cloud IAM Least-Privilege.
  2. **Минималистичная Admin RBAC Panel (`/[locale]/system-status` ➔ вкладка `Users & Roles` или `/[locale]/admin`, строго `ADMIN`):**
     - **Backend (`apps/api`):** защищённые `@Roles(ROLES.ADMIN)` эндпоинты `GET /api/admin/users` (пагинация + фильтр по email/роли), `PATCH /api/admin/users/:id/role` (назначение/снятие `ADMIN` с защитой от само-понижения + мгновенная запись `auth:user:revoked-before:<userId>` в Redis, чтобы изменение прав применялось немедленно) и задел под гранулярные привилегии (`UserPermission` / флаги вроде `security_kb:read`, чтобы можно было открыть ветку `Security` доверенному человеку без выдачи полных прав `ADMIN`).
     - **Frontend (`apps/web`):** компактная CRM-таблица пользователей на `TanStack Table` (`data-ph-no-capture="true"`), модалка подтверждения смены роли/привилегий, запись каждого действия в `SystemEventLog` + уведомление в Telegram `#alerts`.
- [ ] **Telegram Bot — Фаза 2: Персональный Welcome + Беспарольный вход через Deep Link & SSE (`@GreatestWorkfolioBot`, `apps/api`, `PostgreSQL`):**
  1. Переиспользовать того же бота из `Baseline v0.11.0` (`TELEGRAM_BOT_TOKEN`, 32+ символьный `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ADMIN_CHAT_ID`); `grammy` (native ESM) или zero-dep `fetch` + привязка к `User` / `UserOAuthAccount` (`provider = 'TELEGRAM'`) и модели одноразовых токенов в Prisma 7.
  2. **Три сценария Deep Link (обход антиспам-запрета Telegram писать первым по `@username`/телефону):**
     - `?start=welcome_<nonce>`: кнопка _«Получить Welcome и PDF CV в Telegram»_ ➔ пользователь жмёт `Start` ➔ бот присылает персональное приветствие с Inline-кнопками (`PDF CV`, `17 ADR`, `Написать @Kri4evskiy`).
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

### 3. Дополнительные идеи для Engineering Lab (Optional Lab Extensions)

> Ядро `/[locale]/lab` (5 живых стендов, `entities/interactive-lab/catalog/*.ts`, `LabGuideAccordion`, `packages/shared-schemas/src/lab/*`) уже завершено. Новые песочницы из этого списка добавляются автономно без ломки существующих роутов.

- [ ] **Stripe Embedded Checkout Sandbox (`/lab/stripe-checkout-sandbox`, `tier: 'live-backend'`):**
  - **Ценность:** живое доказательство транзакционного опыта со **Stripe Embedded** и идемпотентностью платежей.
  - **Контракты и безопасность:** новый файл схем `packages/shared-schemas/src/lab/stripe-lab.schema.ts` + **СТРОГИЙ Test-Mode Zod Guard** (`/^sk_test_/` и `/^pk_test_/` — физически запрещает загрузку live-ключей даже случайно!).
  - **Backend (`apps/api/src/modules/payments/`):** `POST /api/payments/create-checkout-session` с **`Idempotency-Key`** в Redis (`REDIS_KEYS`), подписанный HMAC-вебхук `POST /api/webhooks/stripe` поверх уже включённого `req.rawBody` и capability-флаг `stripeSandbox` в `GET /api/capabilities` (graceful sandbox/disabled state без ключа).
  - **Frontend (`apps/web`):** описание стенда в `entities/interactive-lab/catalog/stripe-checkout-sandbox.ts` (с `LabGuideAccordion`), lazy-модуль `StripeCheckoutSandboxLab` через `next/dynamic(..., { ssr: false })` на примитивах `@repo/ui` и живой инспектор стейт-машины (`draft ➔ 3DS requires_action ➔ succeeded / failed`) с официальными тестовыми картами Stripe (`4242...`).
- [ ] **Персональные пресеты лабораторий в PostgreSQL (`USER` / `ADMIN`):** сохранение пользовательских графов `XYFlow` и пресетов фильтров в Prisma с квотой на пользователя и строгой проверкой владельца (`userId`).

### 4. Strategic Product R&D: Automated Curated Tech & AI News Hub (Micro-Frontend Track)

- [ ] **Automated Tech & AI News / Pulse Hub (`/[locale]/news` или отдельный микрофронтенд `apps/news-mfe`, бюджет не ограничен `$0/мес`):**
  - **Продуктовая идея:** живая лента свежих инженерных новостей и релизов (_Next.js / React / TypeScript_, _AI / LLMs_, _Backend / Security / DevOps_, опционально _Crypto / FinTech_), которая наполняется автоматически, но **строго по твоим редакционным стандартам** — не сырой RSS-агрегатор, а структурированные карточки: краткий TL;DR, «Что изменилось», «Инженерный вывод для продакшена», оценка релевантности (`score >= 7/10`) и ссылка на первоисточник.
  - **Архитектура Ingestion ➔ AI Curation ➔ Publish:**
    1. **Легальные источники (0 хрупкого скрапинга):** GitHub Releases Atom feeds (`vercel/next.js`, `facebook/react`, `nestjs/nest`, `biomejs/biome`, `python/cpython`), официальные блоги (RSS), Hacker News Algolia API, Security Advisories (GHSA / NVD).
    2. **Фоновый Ingestion & LLM-воркер (вне Free-Tier ограничений):** выделенный сервис/воркер (`Cloudflare Workers Cron` / `Trigger.dev` / отдельный Docker-воркер на VPS) каждые 6–12 часов собирает новые записи, дедуплицирует по `canonicalUrlHash` в PostgreSQL (`NewsItem`) и прогоняет через **AI Curation Pipeline** (строгий Structured Output по Zod-схеме: `relevanceScore`, `topic`, `tags`, локализованные `title`/`summary`/`takeaway`, фильтр кликбейта и дублей).
    3. **Редакционный контроль (Human-in-the-Loop):** официальные релизы (GitHub Releases) могут публиковаться автоматически; новости и аналитика — попадать в `draft` с 1-клик модерацией (`Approve` / `Reject`) прямо через Telegram-бота `@GreatestWorkfolioBot`.
  - **Почему это идеальный кейс под Micro-Frontend (`apps/news-mfe`):**
    - Полностью независимый домен с собственным циклом релизов и фоновым AI-воркером — идеален как отдельный микрофронтенд в монорепозитории, переиспользующий `@repo/ui` и `@repo/shared-schemas`.
    - **Вариант 1 (Рекомендуемый для Next.js 16 — Multi-Zones):** `apps/news-mfe` деплоится автономно и бесшовно монтируется на `/news/*` через `rewrites()` в `apps/web/next.config.ts`, разделяя ту же same-origin `HttpOnly` JWT-сессию.
    - **Вариант 2 (Runtime Composition — Module Federation / Web Components):** альтернатива, если цель — отработать runtime-композицию микрофронтендов без перезагрузки документа.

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
