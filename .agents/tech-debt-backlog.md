# 🛠️ Tech Debt & Post-MVP Backlog

## 📌 Текущая база (Production Baseline — `v0.11.0`)

Архитектурное ядро, pre-deploy hardening gate, переезд на **Node.js 24 LTS**, живой `$0/мес` EU-деплой, облачные guardrails и **Full-Stack Production Observability (`Sentry v11` + `PostHog EU` + `Telegram Admin Ops`)** завершены и проверены в бою (подробности и 16 ADR — в `.agents/{frontend,backend,architecture}/*` и статьях `this-project/`):

- **Monorepo & DX:** `Node.js 24 LTS` + `pnpm 12.21.0` + `Turborepo 2.11` + `TypeScript 7.0.2` (native Go compiler) + `Biome 2.6.9` (`noImportCycles: error`, TS/JS/JSON/CSS/MD/YAML) + `Lefthook` · `@repo/shared-schemas` (`Zod v4`) + `@repo/ui` (`Tailwind CSS v4.3.5` + `Storybook 10`, 12/12 компонентов) · 3-уровневое QA (`Vitest 5`: **28 файлов / 101 тест** + `V8 coverage` + `Vitest UI :5124`, `Supertest` HTTP E2E, `Playwright` POM) · Multi-stage `Docker` (`node:24-alpine`, `docker-compose.yml` demo + hardened `docker-compose.prod.yml`) + 7-джобный `GitHub Actions CI/CD` (кэшированный `actionlint v1.7.12` с retry, `security-audit.yml`, ручной `api-keep-alive.yml`, `dependabot.yml`).
- **Frontend (`apps/web`):** `Next.js 16.4.6` (`React 19 Compiler`) · `FSD-Modular` · `next-intl` (`EN/UK/RU`, `223` SSG страниц, `pickIntlMessages` slicing) · Hybrid KB Soft-Lock UX (`this-project/**` публично, закрытые ветки за `Edge Web Crypto JWT` + `GuestPassModal`) · `TanStack Table v9` · `Cmd+K` SSG-индекс + `MiniSearch` · `/[locale]/system-status` (с `Admin-Only UI Guard` `enabled: isAdmin` и `data-ph-no-capture="true"`) · `CvDocumentShowcase` Server Island · `robots.ts` + `sitemap.ts` + `/llms.txt` (автокаталог 16 публичных гайдов + прямые PDF/API ссылки) + `JSON-LD` + `opengraph-image.tsx` (`1200×630` + `summary_large_image`) · `Zero-Eval HAST MDX Engine` + `Dual-Theme Shiki v4` · `TanStack Query v5` (`IndexedDB` allowlist `['knowledge']`) · ref-counted `EventSource` SSE · строгий `A+` `CSP` / `HSTS` / `CORP` · **Observability:** `@sentry/nextjs@11.21.0` (`/monitoring` + типизированный `/sentry-tunnel`, автоудаление source maps, PostHog Replay cross-link), `posthog-js` EU (`/ingest`, `identified_only`, `maskAllInputs: true`, `<ObservabilityIdentityBridge />`).
- **Backend (`apps/api` & `apps/telemetry-ms`):** `NestJS 12 ESM` (`rawBody: true`, `CsrfOriginMiddleware`, `Helmet`, `@nestjs/throttler` 60 req/min, `TRUST_PROXY_HOPS`, `enableShutdownHooks()` + `takeUntil(shutdown$)`, `X-Request-Id`, `TimeoutInterceptor` 15s) + `Prisma 7` (`@prisma/adapter-pg` с явными лимитами `pg.Pool` `max: 5` под Render 512 MB / Neon Scale-to-Zero + bounded In-Memory fallback + `KNOWN_KNOWLEDGE_SLUGS` allowlist + UUID dedup) + `1d` HS256 `HttpOnly JWT` + `@Roles('ADMIN')` diagnostics + TCP-микросервис телеметрии (`:4001`, SSE лимиты `2/IP`, `50` global, `3m` TTL + `res.once('close')` teardown, явное поле `telemetryMode`) · **Observability & Ops (`.agents/architecture/observability.md`):** `@sentry/nestjs@11.21.0` (`node --import ./apps/api/dist/instrument.js`, строго `5xx` в `SentryExceptionFilter`), `posthog-node` (`PostHogService` с `shutdown()` и `$process_person_profile: false`), `TelegramNotifierService` (топики `#errors`/`#visitors`/`#alerts` + cooldown) и подписанные fail-closed вебхуки `POST /api/webhooks/sentry` (HMAC-SHA256) + `POST /api/webhooks/posthog` (`timingSafeEqual`).
- **Live Cloud Production (`$0/мес`, EU Frankfurt — детали и Troubleshooting Runbook в `.agents/architecture/docker-deploy.md` §5):** **Vercel Hobby (`fra1`, Node `24.x`, native Skip Deployments, Toolbar OFF)** (`https://greatest-workfolio.vercel.app`) ➔ **Render Free Docker (`Build Filters`, `NODE_OPTIONS=--max-old-space-size=384`, `TRUST_PROXY_HOPS=2`, `telemetryMode: "in-process-fallback"`)** (`https://workfolio-api.onrender.com`) ➔ **Neon.tech Free (`PostgreSQL 18`, `0.25–0.5 CU`, `Scale to Zero 5 min`, `History 6h`)** + внешний **`cron-job.org`** (`*/10` на `/api/health` без SQL-запросов) + **Sentry EU** (`workfolio-web` + `workfolio-api`) + **PostHog EU** + **Telegram Admin Ops** + Google Search Console / OG-индексация.

---

## 🔥 Приоритетная очередь разработки (Next Up — Инженерно-чистый порядок)

> **Политика ролей (`RoleEnum`):** строго 3 роли доступа — `GUEST` (без куки), `USER` (прошёл auth) и `ADMIN` (владелец портфолио). `VisitorRoleTypeEnum` используется исключительно как бейдж профиля визитора, не как уровень прав.
> **Политика Free-Tier:** все лимиты (rate limiting, SSE, in-memory fallback, пагинация, TTL, V8 heap, Neon CU) проектируются жёстко, чтобы исключить исчерпание бесплатных квот Vercel Hobby / Render Free / Neon.tech / Upstash.
> **Инвариант `/llms.txt` & `/api/capabilities` (ОБЯЗАТЕЛЬНО после каждого этапа):** после добавления/изменения роутов (особенно `UI v2` и `/[locale]/lab`), подключения интеграций (`Sentry`, `PostHog`, `Redis`, `S3/R2`) или роста числа тестов агент **обязан** проверить `apps/web/src/app/llms.txt/route.ts` и `README.md` — публичная спецификация должна на 100% совпадать с живым ответом `GET /api/capabilities`.

---

### ✅ Приоритет №1 (Завершено — `v0.11.0`): Production Observability — Live Sentry (`web` + `api`), PostHog & Telegram Admin Ops Bot (Фаза 1)

> **Статус:** Полностью внедрено и подтверждено на живом продакшене (`GET /api/capabilities` возвращает `sentryObservability: true`, `posthogAnalytics: true`, `telegramBotAuth: true`, `telemetryMode: "in-process-fallback"`).

- [x] **Sentry Full-Stack (`@sentry/nextjs@11.21.0` + `@sentry/nestjs@11.21.0`):** `workfolio-web` (`/monitoring` + типизированный `/sentry-tunnel`, автоудаление source maps, кросс-линк PostHog Replay) + `workfolio-api` (`node --import ./apps/api/dist/instrument.js`, строго `5xx` в `SentryExceptionFilter`, scrubbing секретов, `Sentry.close(2000)`).
- [x] **PostHog Full-Stack (`posthog-js` + `posthog-node`):** EU Cloud + `/ingest` reverse proxy (`skipTrailingSlashRedirect: true`), `<ObservabilityIdentityBridge />` (`identify`/`reset` + детект истёкшей 1d-куки), `PostHogService` (`shutdown()`, `$process_person_profile: false`), чёткое разделение фронт/бэк событий и склейка по единому `distinctId = profile.id`.
- [x] **Telegram Admin Ops Channel — Фаза 1 (`TelegramNotifierService` + `WebhooksModule`):** топики `#errors` / `#visitors` / `#alerts`, bounded cooldown 30s, fail-closed `POST /api/webhooks/sentry` (HMAC-SHA256 по `rawBody`) и `POST /api/webhooks/posthog` (`X-PostHog-Webhook-Secret` `timingSafeEqual`).
- [x] **Интеграция в `/system-status` и Admin-Only UI Guard:** `AdminDiagnosticsCard` (`enabled: isAdmin`, ноль `403` запросов, `data-ph-no-capture="true"`, разблокировка на месте без редиректа в `/knowledge-base`; временный smoke-эндпоинт и тестовая кнопка удалены после боевой проверки).
- [x] **Прозрачность `/api/capabilities` и тюнинг `pg.Pool`:** `telemetryMode` + `posthogAnalytics` в `@repo/shared-schemas` и явные лимиты `pg.Pool` (`max: 5`, `idleTimeoutMillis: 30_000`, `connectionTimeoutMillis: 10_000`) под Render 512 MB / Neon Scale-to-Zero.
- [x] **Синхронизация 2 статей-плейбуков (`this-project/observability/*.{en,ru,uk}.mdx`), вынос `.agents/architecture/observability.md`, обновление `AGENTS.md`, `/llms.txt`, `README.md`, `SECURITY.md`, `docker-deploy.md`.**

---

### Приоритет №2: Внедрение Redis (Distributed Rate Limiting, Response Cache & Session Revocation)

> **⛔ Pre-Flight Readiness Gate (проверить ДО написания первой строчки Redis-кода):**
> 1. Боевой HTTPS стабильно работает (`Baseline v0.10.1`: `TRUST_PROXY_HOPS`, fail-closed `edge-jwt.ts`, IndexedDB allowlist, allowlist слагов и лимиты SSE готовы).
> 2. Совместимость с NestJS 12 ESM (`"type": "module"`): вместо CJS-проблемного `@nest-lab/throttler-storage-redis` написать собственный легковесный `RedisThrottlerStorage implements ThrottlerStorage` поверх `ioredis` с атомарным Lua-скриптом (`INCR` + `PEXPIRE`).
> 3. **Не создавать преждевременно `packages/redis`:** подключать `ioredis` напрямую в `apps/api`; выносить в общий пакет только если `apps/telemetry-ms` перейдёт на Redis Pub/Sub.

- [ ] **Архитектурное внедрение Redis (`apps/api`, `apps/web`, `docker-compose.yml`, `docker-compose.prod.yml`):**
  - **Нативный паттерн модуля:** оформить `RedisModule` через `ConfigurableModuleBuilder` (`@nestjs/common`, `setClassMethodName('forRoot')` + `setExtras({ isGlobal: true })`) с выносом DI-токенов в `redis.constants.ts`, fail-fast настройками (`enableOfflineQueue: false`, `maxRetriesPerRequest: 1`), `OnModuleDestroy` ➔ `quit()` и строгой Zod-валидацией `REDIS_URL` (обязательный `rediss://` TLS для внешних prod-хостов, маскирование пароля в логах).
  - **Зачем:**
    1. _Distributed Rate Limiting:_ собственный `RedisThrottlerStorage` с атомарным Lua-скриптом (`INCR` + `PEXPIRE`) и runtime fallback на In-Memory (`POST /api/auth/guest-pass`, `/login`, SSE connect) для Upstash Redis Free Tier / локального `redis:7-alpine`.
    2. _Response Caching (Cache-Aside + TTL Jitter) + `helpful` Dedup + `Sorted Sets` Leaderboard:_ кэширование `GET /api/knowledge/metrics*` и `GET /api/telemetry/stats` с TTL `60s ± 10%` (защита от Cache Stampede, канонические ключи от Cache Flooding, `O(1)` versioned invalidation через `INCR`), перенос `helpfulReactionsBySession` в Redis (`SET NX EX 86400`) и бонусный живой **Trending Articles Leaderboard** на Redis `Sorted Sets` (`ZINCRBY` / `ZREVRANGE`).
    3. _Access (`15m`) + Rotating Refresh (`1d` для Guest Pass) & Session Revocation:_ мгновенный отзыв скомпрометированных сессий в Redis (`auth:revoked:<sid>` + `VisitorSession.refreshTokenHash` / `revokedAt`), Reuse Detection с алертом в Telegram `#alerts`, single-flight `401` refresh очередь в `apiClient.interceptors` (+ межвкладочная синхронизация) и **Gold-Standard Edge Proxy Silent Refresh** в `apps/web/src/proxy.ts` (проактивное клиентское обновление + маркер `kb_has_refresh=1` для бесшовного silent-refresh bounce при прямом входе со спящей вкладки).
    4. _Интеграция с `/system-status` и `0`-command `/api/health`:_ автоматическое переключение `rateLimiter` в `GET /api/capabilities` из `'in-memory'` в `'redis'` по локальному статусу подключения (без `PING` на каждый запрос и `0` Redis-команд в `/api/health`).
  - **Graceful In-Memory Fallback:** при отсутствии `REDIS_URL` (или временном сбое Upstash) автоматический откат на встроенный `In-Memory Throttler`, прямое чтение из БД и резервную проверку `VisitorSession` (fail-closed для `ADMIN`).
  - **Docker:** `redis:7-alpine` (~30 МБ) в `backend-network` (`127.0.0.1:${REDIS_HOST_PORT:-6379}:6379` в `docker-compose.yml`, без хост-порта + `--requirepass` + `read_only: true` в `docker-compose.prod.yml`, healthcheck `redis-cli ping`, `cap_drop: ALL`, `no-new-privileges`).
  - **Спецификация:** `.agents/backend/security-jwt.md` (Секция 5).
- [ ] **Двухстатейная документация по Redis (Public Architecture + Protected Educational Playbook) + пост-релизный чек `/llms.txt`:**
  - **Публичная проектная статья (`apps/web/content/this-project/backend-architecture/redis-rate-limiting-cache-and-session-revocation.{en,ru,uk}.mdx`):** реальная архитектура нашего Redis-слоя, trade-offs, почему `ioredis` + свой Lua-throttler + `ConfigurableModuleBuilder` + `Sorted Sets` + Edge Silent Refresh; **в самом начале статьи — красиво оформленный callout-тизер со ссылкой на углублённую защищённую обучающую статью** (демонстрирует работу Hybrid KB Soft-Lock UX).
  - **Защищённый обучающий плейбук (`apps/web/content/architecture-devops/caching/caching-strategies-and-redis-patterns.{en,ru,uk}.mdx`):** максимально подробное учебное руководство по Redis с примерами кода и сравнительными таблицами — матрица «где Redis нужен / где вреден», структуры данных (`Strings`, `Hashes`, `Sets`, `Sorted Sets`, `Streams`, `Pub/Sub`), `ioredis` vs `node-redis` vs `@upstash/redis`, Upstash vs Redis Cloud vs Docker, стратегии кэширования, security-ловушки (`Cache Flooding`, `allkeys-lru`, `KEYS *`, TLS, Reuse Detection) и ссылки на Redis University.
  - **Single-Locale First Audit:** проаудировать существующие статьи `this-project/` сначала в одной локали (`ru`), обновить только устаревшие во всех 3 локалях (`en`, `ru`, `uk`), а также синхронизировать `apps/web/src/app/llms.txt/route.ts`, `README.md`, `SECURITY.md` и `apps/api/README.md`.

---

### Приоритет №3: Визуальный редизайн (`UI v2`) + Интерактивная лаборатория `/[locale]/lab` (XYFlow & Sandboxes)

> **Почему после Приоритетов №1–№2:** бэкенд (Observability + Redis) уже полностью стабилен и готов питать новые виджеты (`Live System Bento Card`, `/lab/redis-playground`), а База Знаний (`/knowledge-base`) остаётся быстрой статической документацией (0 KB лишнего JS) с выносом тяжёлых песочниц в `/[locale]/lab`.

- [ ] **Авторский редизайн Workfolio (`UI v2` — Action-First UX) + Feature Discoverability:**
  - **Полная мастер-спецификация (ОБЯЗАТЕЛЬНО прочитать перед стартом!):** `.agents/frontend/ui-v2-redesign-spec.md`.
  - **Модель публичного и защищённого доступа в `UI v2`:** главная витрина Workfolio (`/`), резюме (`/cv`) и инженерные статьи о самом проекте (`/knowledge-base/this-project/**`) остаются **полностью открытыми без регистрации**; профильная База Знаний (включая обучающие плейбуки `architecture-devops/**`, `react/**`, `nestjs/**` и т.д.), `/[locale]/lab/*` и расширенные интерактивные фичи закрываются за Auth (Guest Pass / будущий Full Auth v2) с бесшовным Silent Refresh из Приоритета №2.
  - **Интеграция с живым Redis из Приоритета №2:** `Live System Bento Card` на первом экране отображает живой статус `Redis` (`rateLimiter: "redis"` / Cache-Aside) и компактный блок **Trending Articles (`ZSET` Leaderboard)**, а на странице `/knowledge-base` и в `/[locale]/lab` работает `/lab/redis-playground`.
  - **Action-First философия (Guided Exploration):** интерфейс должен не просто пассивно показывать текст, а ненавязчиво подталкивать рекрутера/техлида **потрогать максимум живых инженерных фич** (`Guest Pass / Telegram Auth`, `Cmd+K`, `16 ADR`, `/lab/*`, `/system-status`, `PDF CV`) через точечные интерактивные CTA и компактный прогресс-индикатор исследования (например, _«Explored 3 / 6 live systems»_ ➔ открывает персональную воронку из Приоритета №4).
  - Визуально: переход от шаблонного «коробочного» `shadcn/ui` к _Editorial Craft × Linear Precision_ — «Border Diet» (убрать ~70% рамок/бейджей и `<ShieldCheck />` из опыта), чистый 3-зонный хедер без замка и тулбар-шума, 2-колоночный Statement Hero + `Live System Bento Card`, Hairline Skills Table, 2-колоночный Experience Timeline, Editorial Work Archive, Discoverability-плашка на `/cv`, Colophon-футер, один сдержанный `--brand-accent`, опциональный Editorial Serif, примитивы React 19.2+ (`<Activity>`, `useEffectEvent`, `<ViewTransition>`), поэтапно в 5 батчей с QA на `360px–1440px`.
- [ ] **Новый роут `/[locale]/lab` (Engineering Lab / Interactive Playground):**
  - **Зачем:** отделить тяжёлые интерактивные песочницы от текстовых `.mdx`-статей, получить полноэкранный canvas вместо узкой `prose`-колонки и изолировать бандлы через route-level code-splitting.
  - **Структура (FSD-Modular):** новый слайс `apps/web/src/features/interactive-labs/*` + реестр `entities/interactive-lab/lab-registry.ts` + роуты `apps/web/src/app/[locale]/lab/page.tsx` и `apps/web/src/app/[locale]/lab/[slug]/page.tsx`, кнопка перехода в шапке (`APP_ROUTES.lab`).
  - **Двусторонняя синхронизация `Knowledge Base ↔ Lab` (без ручного дублирования и битых ссылок):**
    - Единый типизированный реестр `LAB_REGISTRY` хранит `slug`, локализованные метаданные, `relatedArticlePaths` (массив `routePath` из Базы Знаний) и `backendCapabilities` (например, `['redisCache']`).
    - **`KB ➔ Lab` (автоматически):** на странице статьи `[...slug]/page.tsx` сервер вызывает `getLabsForArticle(article.routePath)` и автоматически рендерит карточку-переход **«Open Interactive Lab ➔ `/lab/<slug>?from=<routePath>`»** без ручных правок в 3 локалях `.mdx` (плюс опциональная директива `::lab{slug="..."}` для точечной вставки в текст).
    - **`Lab ➔ KB`:** внутри `/lab/[slug]` отображается кнопка возврата `← Back to Article` (из `?from=...`), боковая панель со всеми `relatedArticlePaths`, а в `XYFlow` клик по конкретному узлу открывает карточку со ссылкой на соответствующую статью.
    - **CI-страховка:** unit-тест в Vitest проверяет, что каждый `routePath` из `LAB_REGISTRY` существует среди реальных `.mdx`-файлов (0 битых ссылок при рефакторинге статей).
  - **Связка с бэкендом (`NestJS` + `Redis` + `PostgreSQL` + `SSE`) и закрытие разрыва с коммерческим резюме (Commercial-Parity Labs):**
    - _Клиентские и High-Load лаборатории (работают всегда, без риска DDoS для Render Free / Vercel Hobby):_
      1. **`@xyflow/react` Interactive Node Builder (`/lab/xyflow-architecture`):** drag-and-drop узлы, кастомные edges, валидация циклов, undo/redo, режимы Monorepo / Request Lifecycle / Edge Auth, мини-карта, экспорт JSON + переходы в `/knowledge-base/this-project/*` (живое доказательство опыта с нодовыми конструкторами).
      2. **High-Load 10 000+ SKU Storefront & 5 000 events/s Stream Lab (`/lab/high-load-storefront`):** прямой ответ на коммерческий опыт (`50k DAU / 10k SKU` витрины) без DDoS на `$0` облако — генерация 10 000–50 000 SKU в **Web Worker** (0 мс блокировки Main Thread), виртуализация `@tanstack/react-virtual` (60 FPS), фасетная фильтрация + симулятор потока **5 000 обновлений цен/остатков в секунду** через `requestAnimationFrame` + кольцевой буфер с живым сравнением **Naive React (фризы) vs Virtualized + Worker + Batching (60 FPS HUD)**.
      3. **`D3.js` Live Financial / Read-Only Web3 RWA Analytics Lab (`/lab/rwa-onchain-explorer`):** живое доказательство опыта с `D3.js` и RWA-аналитикой **со 100% безопасностью (строго Read-Only)** — публичный read-only RPC/индексатор (Sepolia testnet / публичные DeFi/RWA фиды с кэшем в Redis 60s и Circuit Breaker, **никаких приватных ключей, подписи транзакций и хранения средств**), интерактивный потоковый `D3.js` график с zoom/brush + опциональное демо чистой крипто-верификации подписи **SIWE (EIP-4361)** на NestJS через `viem` (0 транзакций, 0 газа).
      4. **React 19 Compiler & Render Tree Lab (`/lab/react-compiler`):** расширение D3-демо в интерактивную песочницу мемоизации и TanStack Query кэша.
    - _Full-Stack & Payment лаборатории (поверх Приоритета №2 — Redis):_
      5. **Redis Rate Limiter, Cache-Aside & Controlled Batch Throughput Lab (`/lab/redis-playground`):** кнопка «Burst 10 requests» (`Cache MISS Postgres ➔ Cache HIT Redis`, `Server-Timing`, реальный `429`) + **Controlled Batch Throughput Benchmark** (отправка 1 сжатого батча из `5 000` синтетических событий в защищённый `@Throttle` NestJS-пайплайн с Token Bucket / Backpressure — замер реальных `events/sec`, `p95` и дельты RAM на бэкенде без 5 000 отдельных HTTP-запросов, которые положили бы Render Free).
      6. **Stripe Embedded Checkout Sandbox (`/lab/stripe-checkout-sandbox`):** живое доказательство транзакционного опыта со **Stripe Embedded** — **СТРОГО Test Mode** (Zod-регулярка `/^sk_test_/` и `/^pk_test_/` запрещает загрузку live-ключей даже случайно!), NestJS `POST /api/payments/create-checkout-session` с **Idempotency-Key** в Redis/Postgres, HMAC-вебхук `POST /api/webhooks/stripe` поверх уже включённого `req.rawBody` и живой инспектор стейт-машины (`draft ➔ 3DS requires_action ➔ succeeded / failed`) с официальными тестовыми картами Stripe (`4242...`).
      7. _(Опционально)_ сохранение пользовательских пресетов/графов в PostgreSQL (Prisma) для `USER`/`ADMIN`.
- [ ] **Обязательная пост-редизайн синхронизация (`/llms.txt`, `sitemap.ts`, `opengraph-image.tsx`):**
  - После изменения секций Workfolio, навигации и добавления `/[locale]/lab` (и любых новых роутов) обязательно перепроверить `apps/web/src/app/llms.txt/route.ts`, `apps/web/src/app/sitemap.ts` и `opengraph-image.tsx`, чтобы AI-спецификация отражала все новые публичные маршруты и не вела на старые секции.

---

### Приоритет №4: QA & Test Pyramid Expansion (`125+` тестов поверх `UI v2`) + `S3/R2` & 5 инженерных «Вау-эффектов»

> **Почему расширение тестов стоит СТРОГО ПОСЛЕ `UI v2 Redesign` (Приоритет №3):** чтобы не переписывать UI/route-тесты дважды во время смены разметки, кнопок и добавления `/[locale]/lab`.
> **Перед стартом проверить:** Приоритеты №1–№3 завершены — боевой HTTPS-домен, Sentry/PostHog, Redis и финальный `UI v2` активны.

- [ ] **Расширение тестовой пирамиды (`101 ➔ 125+` высокоценных тестов, без «воды»):**
  - **Frontend (`apps/web`):** `config/__tests__/security-headers.config.test.ts` (CSP без `unsafe-eval`, HSTS, `/cv/` `SAMEORIGIN` vs `/` `DENY`), `app/llms.txt/__tests__/route.test.ts` (полнота каталога публичных гайдов `this-project`, отсутствие `localhost`, закрытых разделов и расхождений с константами SSE/тестов), `app/__tests__/sitemap.test.ts` (Hybrid KB индекс без утечки protected-веток), тесты на `LAB_REGISTRY` (0 битых `routePath`) и обновлённые Playwright E2E-сценарии под `UI v2` + `/[locale]/lab`.
  - **Backend (`apps/api`):** тесты на `RedisThrottlerStorage` и новые Lab-модули (`Stripe` Test-Mode guard + idempotency, Batch Backpressure, `my-journey` zero-IDOR guard).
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
  - **Идея:** кнопка / drawer **«Моя воронка визита»** (связана с Action-First прогрессом из `UI v2`) позволяет любому гостю в 1 клик увидеть **живую воронку и таймлайн собственных действий на сайте** (`Landing ➔ Cmd+K / 16 ADR ➔ Guest Pass / Telegram Auth ➔ Protected KB / Lab ➔ System Status ➔ PDF CV`), процент исследованных подсистем (`Edge JWT`, `NestJS + Prisma 7`, `Redis Cache`, `SSE`, `PostHog EU`) и получить красивое персональное саммари визита.
  - **Архитектура `$0/мес` (без PostHog Read API `phx_` ключей и без IDOR):**
    - Для `GUEST`: лёгкий клиентский ring-buffer в `sessionStorage` поверх единого реестра `CLIENT_ANALYTICS_EVENTS` (`@repo/shared-schemas`), работает мгновенно и офлайн.
    - Для `USER` / `ADMIN`: серверный **`GET /api/auth/my-journey`** (`@UseGuards(JwtRolesGuard)`, строго по `sessionProfile.id` из `HttpOnly` JWT — пользователь видит **исключительно свою** сессию) агрегирует реальные факты из PostgreSQL (`VisitorSession` + связанные события по `sessionId`) и склеивает с клиентской воронкой.
  - **Два opt-in канала доставки персонального саммари + PDF CV:**
    1. **Telegram Delivery (синергия с Telegram Bot Фазы 2):** через Deep Link `?start=recap_<nonce>` или напрямую в чат при входе через Telegram Auth — бот `@GreatestWorkfolioBot` присылает карточку пройденной воронки, список изученных фич и PDF CV.
    2. **Email Delivery (`Resend` Free Tier — `3 000` писем/мес, `100/день`, zero-dep `fetch`):** опциональная кнопка _«Отправить мой отчёт + PDF CV на email»_ (`POST /api/auth/send-recap-email`, строго `@Throttle` `2 req/10 min`, Zod-валидация email, capability-gated по `RESEND_API_KEY`, без лишнего хранения email в БД).
- [ ] **Resilience Upgrade — Circuit Breaker для TCP-моста `telemetry-ms` (`apps/api/src/modules/telemetry/`):**
  - Лёгкий Circuit Breaker (`Closed -> Open 30s после 3 ECONNREFUSED/timeout -> Half-Open`) + вынос `TELEMETRY_MS_CLIENT` в `telemetry.constants.ts` ➔ падение задержки fallback с `800ms` до `<1ms`.

---

### Приоритет №5 (Deferred / Paid VPS Track): Full 4-Service Docker Deploy (`Hetzner ~€4` / `Fly.io ~$5`) + Nginx Reverse Proxy & Re-Scoped Postgres KB Index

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

- [ ] **Full Auth v2 (Post-Redesign) — Email + Password Registration, Email Verification & Forgot/Reset Password (`apps/api`, `apps/web`, `PostgreSQL`, `Redis`, `Resend`):**
  1. Строится **поверх готового Auth-ядра из Приоритета №2** (`Access 15m` + `Rotating Refresh 1d/7d` + Redis Session Revocation + Reuse Detection + Edge Silent Refresh — без переписывания JWT/сессий), дополняя быстрый 1-click Guest Pass и Telegram Auth.
  2. **Регистрация и логин (`Email + Password`):** модель `UserAccount` в Prisma 7 (связанная с `VisitorSession`), хэширование паролей нативным `crypto.scrypt` (или `argon2id`) с per-user солью и `timingSafeEqual`, нормализация email, строгая защита от User Enumeration (единое время и нейтральные ответы при `login` / `forgot-password`).
  3. **Подтверждение Email и `Forgot / Reset Password` (`Resend` Free Tier — `3 000` писем/мес + Redis TTL):** одноразовые криптостойкие токены (`32` байта), хранимые в Redis строго как `SHA-256` хэш с TTL `15m`, жёсткий Redis `@Throttle` на отправку писем, и **глобальный отзыв всех активных сессий пользователя** в Redis/БД сразу после смены пароля.
  4. **Гибкий UX:** рекрутеры по-прежнему могут пройти за 1 клик через Guest Pass (сессия `24h`) или Telegram Deep Link, а постоянные читатели Базы Знаний / Лаборатории — завести аккаунт с Email + Password (`7d` Refresh) и восстановлением доступа.
- [ ] **Telegram Bot — Фаза 2: Персональный Welcome + Беспарольный вход через Deep Link & SSE (`@GreatestWorkfolioBot`, `apps/api`, `PostgreSQL`):**
  1. Переиспользовать того же бота из Приоритета №1 (`TELEGRAM_BOT_TOKEN`, 32+ символьный `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ADMIN_CHAT_ID`); `grammy` (native ESM) или zero-dep `fetch` + модели одноразовых токенов в Prisma 7.
  2. **Три сценария Deep Link (обход антиспам-запрета Telegram писать первым по `@username`/телефону):**
     - `?start=welcome_<nonce>`: кнопка _«Получить Welcome и PDF CV в Telegram»_ ➔ пользователь жмёт `Start` ➔ бот присылает персональное приветствие по имени из `VisitorSession` с Inline-кнопками (`PDF CV`, `16 ADR`, `Написать @Kri4evskiy`).
     - `?start=auth_<nonce>`: _«Войти в 1 клик через Telegram»_ (`POST /api/auth/telegram/init` сохраняет `SHA-256` хэш 24-байтного `nonce` на `10 мин` + QR-код) ➔ пользователь жмёт `Start` ➔ бот шлёт Welcome, а вкладка на сайте **автоматически разблокируется через SSE** (`POST /api/auth/telegram/exchange` ➔ `HttpOnly` JWT) + резервный одноразовый invite-код для рекрутеров без Telegram.
     - `?start=recap_<nonce>`: _«Отправить мою воронку визита + PDF CV в Telegram»_ (синергия с Вау-эффектом №5) ➔ бот присылает персональный отчёт по исследованным фичам и пройденным шагам из `VisitorSession`.
  3. Dev: Long Polling (`getUpdates`); Prod: `POST /api/auth/telegram/webhook` с `crypto.timingSafeEqual` по `X-Telegram-Bot-Api-Secret-Token`.
  4. Приватность, строгий `@Throttle`, Capability Gating при отсутствии `TELEGRAM_BOT_TOKEN` и **обязательная подборка ссылок/статей пользователю** для изучения паттерна.

### 2. Observability, SEO & Deployment Extensions

- [ ] **Расширение Capability-Gated UI для новых фич (Redis, S3/R2, MCP, GitHub Pulse, Telegram Bot):** показывать фичу `disabled` / `aria-disabled` с локализованной плашкой при отсутствии ключа.
- [ ] **Cross-Domain API Deployment (`NEXT_PUBLIC_API_URL`):** при выносе `apps/api` на отдельный домен добавить `NEXT_PUBLIC_API_URL` в `.env`, `.env.example`, `turbo.json`, пробросить `baseURL` в `apiClient` и `EventSource`, и добавить домен в CSP `connect-src`.
- [ ] **Article-Level OpenGraph Previews (`/knowledge-base/[...slug]/opengraph-image.tsx`):** опциональный генератор превью второго уровня из `title`, `category` и `#tags`.
- [ ] **Опционально — завершить `sameAs` Entity Graph:** добавить боевой URL в About репозитория GitHub и шапку PDF-резюме (`public/cv/*.pdf`) (в LinkedIn `Featured` + `Contact Info` уже добавлен).
- [ ] _(Отложено / `deferred`)_ **Живой агент `@nestjs/ai`:** не нужен, пока поиск закрывает `Cmd+K` и Read-Only MCP за `$0/мес`; при возврате — строго за `@UseGuards(JwtRolesGuard)` с `maxOutputTokens`.

---

## 📚 План наполнения контентом Базы Знаний (Content Expansion)

> Инфраструктура `.mdx` (`Zero-Eval HAST`) и клиентские острова полностью готовы. Тяжёлые песочницы развиваются в `/[locale]/lab` с двусторонними ссылками из статей.

- [ ] **Новые архитектурные статьи в `this-project/`:**
  1. `this-project/backend-architecture/redis-rate-limiting-cache-and-session-revocation.{en,ru,uk}.mdx` — **Redis & Pre-Flight Readiness Checklist** (создаётся в Приоритете №2).
  2. `this-project/frontend-architecture/system-status-observability-and-offline-query-cache.{en,ru,uk}.mdx` — **System Observability (`/system-status`), Capability-Gated UI, Offline `TanStack Query` + `IndexedDB` Allowlist, `BroadcastChannel` Sync & Native `next/root-params`** (плюс CJS/ESM `Reflector` мост в NestJS 12).
- [ ] **Цикл из 3 профильных статей по безопасности в `others/security/`:**
  1. `frontend-browser-security-playbook.{en,ru,uk}.mdx` — CSP, `HttpOnly`/`__Host-`, DOM/AST-санитизация, Open Redirect, Clickjacking, WebAuthn/Turnstile.
  2. `backend-api-gateway-security-playbook.{en,ru,uk}.mdx` — «7 ошибок JWT на код-ревью», `15m Access + Rotating Refresh`, Redis Rate Limiting, BOLA/IDOR, Race Conditions, Zod против Mass Assignment, MCP sandboxes.
  3. `devops-supply-chain-container-security.{en,ru,uk}.mdx` — Docker isolation, `non-root`/`cap_drop: ALL`/`read_only`, `allowBuilds`/`--ignore-scripts`, GitHub Actions hardening.
- [ ] **Расширение раздела «Архитектура» (`architecture-devops/`):**
  1. `architecture-devops/caching/caching-strategies-and-redis-patterns.{en,ru,uk}.mdx` — **Глубокий защищённый обучающий плейбук по Redis & Caching Strategies** (создаётся в Приоритете №2 в связке с публичной статьёй `this-project/backend-architecture/redis-rate-limiting-cache-and-session-revocation`).
  2. `architecture-devops/networking/nginx-reverse-proxy-load-balancing-and-sse.{en,ru,uk}.mdx` — Top 8 NGINX Use Cases & SSE Streaming.
  3. **Новая подтема `architecture-devops/observability-monitoring/`** _(добавить ключ `'observability-monitoring'` в `LOCALIZED_SUBTOPIC_LABELS` в `packages/shared-schemas/src/knowledge.schema.ts` при создании)_: `production-monitoring-sentry-posthog-and-alerting-guide.{en,ru,uk}.mdx` — **Практический полевой гайд по Observability & Monitoring для Senior/DevOps**: три столпа (Errors / Traces / Product Analytics & Replays), как правильно читать Sentry (`Issues`, `Breadcrumbs`, `Tags`, `Traces` водопад `Next.js ➔ NestJS ➔ Prisma`) и PostHog (`Persons`, `Session Replay`, `Funnels`, `HogQL`, расчёт квот), связка **Sentry + PostHog + Telegram Ops** с кодом (склейка `distinctId`, `get_session_replay_url()` в `beforeSend`, подписанные вебхуки и anti-spam cooldown), и чек-лист «когда и какой мониторинг подключать на разных стадиях продукта».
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
                                                                 └──REDIS_URL─────► [ Upstash Redis (Приоритет №2) ]
```
