# 🛠️ Tech Debt & Post-MVP Backlog

## 📌 Текущая база (Production Baseline — `v0.10.1`)

Архитектурное ядро, pre-deploy hardening gate, переезд на **Node.js 24 LTS**, живой `$0/мес` EU-деплой и облачные guardrails завершены (подробности и 16 ADR — в `.agents/{frontend,backend,architecture}/*` и статьях `this-project/`):

- **Monorepo & DX:** `Node.js 24 LTS` + `pnpm 12.21.0` + `Turborepo 2.11` + `TypeScript 7.0.2` (native Go compiler) + `Biome 2.6.9` (`noImportCycles: error`, TS/JS/JSON/CSS/MD/YAML) + `Lefthook` · `@repo/shared-schemas` (`Zod v4`) + `@repo/ui` (`Tailwind CSS v4.3.5` + `Storybook 10`, 12/12 компонентов) · 3-уровневое QA (`Vitest 5`: 18 файлов / 72 теста + `V8 coverage` + `Vitest UI :5124`, `Supertest` HTTP E2E, `Playwright` POM) · Multi-stage `Docker` (`node:24-alpine`, `docker-compose.yml` demo + hardened `docker-compose.prod.yml`) + 7-джобный `GitHub Actions CI/CD` (кэшированный `actionlint v1.7.12` с retry, `security-audit.yml`, ручной `api-keep-alive.yml`, `dependabot.yml`).
- **Frontend (`apps/web`):** `Next.js 16.4.6` (`React 19 Compiler`) · `FSD-Modular` · `next-intl` (`EN/UK/RU`, `223` SSG страниц, `pickIntlMessages` slicing) · Hybrid KB Soft-Lock UX (`this-project/**` публично, закрытые ветки за `Edge Web Crypto JWT` + `GuestPassModal`) · `TanStack Table v9` · `Cmd+K` SSG-индекс + `MiniSearch` · `/[locale]/system-status` · `CvDocumentShowcase` Server Island · `robots.ts` + `sitemap.ts` + `/llms.txt` (автокаталог 16 публичных гайдов + прямые PDF/API ссылки) + `JSON-LD` + `opengraph-image.tsx` (`1200×630` + `summary_large_image`) · `Zero-Eval HAST MDX Engine` + `Dual-Theme Shiki v4` · `TanStack Query v5` (`IndexedDB` allowlist `['knowledge']`) · ref-counted `EventSource` SSE · строгий `A+` `CSP` / `HSTS` / `CORP`.
- **Backend (`apps/api` & `apps/telemetry-ms`):** `NestJS 12 ESM` (`CsrfOriginMiddleware`, `Helmet`, `@nestjs/throttler` 60 req/min, `TRUST_PROXY_HOPS`, `enableShutdownHooks()` + `takeUntil(shutdown$)`, `X-Request-Id`, `TimeoutInterceptor` 15s) + `Prisma 7` (`@prisma/adapter-pg` + bounded In-Memory fallback + `KNOWN_KNOWLEDGE_SLUGS` allowlist + UUID dedup) + `1d` HS256 `HttpOnly JWT` + `@Roles('ADMIN')` diagnostics + TCP-микросервис телеметрии (`:4001`, SSE лимиты `2/IP`, `50` global, `15m` TTL).
- **Live Cloud Production (`$0/мес`, EU Frankfurt — детали и Troubleshooting Runbook в `.agents/architecture/docker-deploy.md` §5):** **Vercel Hobby (`fra1`, Node `24.x`, native Skip Deployments, Toolbar OFF)** (`https://greatest-workfolio.vercel.app`) ➔ **Render Free Docker (`Build Filters`, `NODE_OPTIONS=--max-old-space-size=384`, `TRUST_PROXY_HOPS=2`, graceful in-process telemetry mode)** (`https://workfolio-api.onrender.com`) ➔ **Neon.tech Free (`PostgreSQL 18`, `0.25–0.5 CU`, `Scale to Zero 5 min`, `History 6h`)** + внешний **`cron-job.org`** (`*/10` на `/api/health` без SQL-запросов) + Google Search Console / OG-индексация.

---

## 🔥 Приоритетная очередь разработки (Next Up — Инженерно-чистый порядок)

> **Политика ролей (`RoleEnum`):** строго 3 роли доступа — `GUEST` (без куки), `USER` (прошёл auth) и `ADMIN` (владелец портфолио). `VisitorRoleTypeEnum` используется исключительно как бейдж профиля визитора, не как уровень прав.
> **Политика Free-Tier:** все лимиты (rate limiting, SSE, in-memory fallback, пагинация, TTL, V8 heap, Neon CU) проектируются жёстко, чтобы исключить исчерпание бесплатных квот Vercel Hobby / Render Free / Neon.tech / Upstash.
> **Инвариант `/llms.txt` & `/api/capabilities` (ОБЯЗАТЕЛЬНО после каждого этапа):** после добавления/изменения роутов (особенно `UI v2` и `/[locale]/lab`), подключения интеграций (`Sentry`, `PostHog`, `Redis`, `S3/R2`) или роста числа тестов агент **обязан** проверить `apps/web/src/app/llms.txt/route.ts` и `README.md` — публичная спецификация должна на 100% совпадать с живым ответом `GET /api/capabilities`.

---

### Приоритет №1: Production Observability — Live Sentry (`web` + `api`), PostHog & Telegram Admin Ops Bot (Фаза 1)

> **Почему строго №1:** закрывает главное реальное расхождение на живом проде (`sentryObservability: false` в `/api/capabilities`), не зависит от визуального редизайна и даст живые ошибки + Session Replays прямо во время и после `UI v2`.
> - **Sentry Free (Developer Plan):** 1 организация, 1 seat, **несколько проектов** (`workfolio-web` + `workfolio-api` с двумя отдельными DSN), общий пул `5 000` errors/мес, `5M` performance spans/мес, `50` replays/мес, 30 дней хранения (hard-cap).
> - **PostHog Free:** 1 проект (продуктовая аналитика + Session Replays), `1 000 000` events/мес, `5 000` web replays/мес, `1 000 000` feature flags/мес, 1 год хранения (hard-cap).
> - **Telegram Bot API (`@GreatestWorkfolioBot`, 1 бот на всё):** 100% бесплатно; Фаза 1 — приватный Admin Ops канал (`TELEGRAM_ADMIN_CHAT_ID`), Фаза 2 — персональный Welcome и беспарольный вход для гостей через Deep Link (`?start=welcome_<nonce>` / `?start=auth_<nonce>`).
> - **📚 Обязательное напоминание для ИИ-агента при старте Приоритета №1 (и Telegram Фазы 2):** в начале реализации обязательно скинуть пользователю подборку ссылок (официальная документация Telegram Bot API Deep Linking `t.me/<bot>?start=<payload>` и `secret_token` webhooks, Sentry/PostHog Webhooks, а также проверенные инженерные статьи/разборы про паттерн _Passwordless Telegram Deep Link Auth + SSE tab unlock_), чтобы пользователь мог спокойно изучить механику.

- [ ] **Sentry Full-Stack (`@sentry/nextjs` + `@sentry/nestjs`):**
  - Подключить два проекта в одной бесплатной организации Sentry: `workfolio-web` (`NEXT_PUBLIC_SENTRY_DSN`) и `workfolio-api` (`SENTRY_DSN`).
  - **Frontend (`apps/web`):** `tunnelRoute: '/monitoring'` (обязательно исключить `monitoring` в `apps/web/src/proxy.ts` `config.matcher`!) — сохраняет `'self'` в CSP и не теряет ~70% ошибок от разработчиков с uBlock/Brave; `ignoreErrors` + `denyUrls` (отсекать `chrome-extension://`, `ResizeObserver`, `AbortError`, сетевой шум); `tracesSampleRate: 0.2` (`0` в `dev`); `replaysSessionSampleRate: 0` + `replaysOnErrorSampleRate: 1.0` (или отключение `Sentry.replayIntegration()` ради экономии ~30 KB + кросс-линк `posthog.get_session_replay_url()` в `beforeSend`); `sourcemaps: { deleteSourcemapsAfterUpload: true }`; `tracePropagationTargets` для сквозной трассировки `Next.js ➔ NestJS`.
  - **Backend (`apps/api`, NestJS 12 ESM + `apps/telemetry-ms`):**
    - Вынести раннюю инициализацию в `apps/api/src/instrument.ts` (импорт первой строкой `main.ts` + запуск в `docker/api.Dockerfile` через `node --import ./dist/instrument.js dist/main.js`) + `SentryModule.forRoot()` в `AppModule` + `Sentry.prismaIntegration()`.
    - В `beforeSend` на бэкенде вырезать `cookies`, `authorization`, `x-telegram-bot-api-secret-token`, `sentry-hook-signature` и `adminPasscode` (`sendDefaultPii: false`).
    - В `apps/api/src/common/filters/sentry-exception.filter.ts` отправлять в Sentry **строго `status >= 500`** (никогда не вешать голый `@SentryExceptionCaptured()` поверх `@Catch()`, чтобы `4xx` не сожгли квоту!), с `scope.setTag('requestId', requestId)` + `req.user`, сохраняя guard `if (response.headersSent) return` для SSE.
    - Graceful shutdown: `await Sentry.close(2000)` в `OnApplicationShutdown` и в `bootstrap().catch(...)`; при деплое `apps/telemetry-ms` в Docker/VPS — тот же `instrument.ts` с тегом `service: 'telemetry-ms'` + `RpcExceptionFilter`.
  - Автоматически переключить индикатор `sentryObservability` в `/system-status` на активный при заданном `SENTRY_DSN`.
- [ ] **PostHog Full-Stack (`posthog-js` в `apps/web` + `posthog-node` в `apps/api`):**
  - **Frontend (`apps/web` — EU Cloud + Reverse Proxy `/ingest`):** добавить в `next.config.ts` `rewrites()` для `/ingest/static/:path*` и `/ingest/:path*`, задать `api_host: '/ingest'`, `ui_host: 'https://eu.posthog.com'` и исключить `ingest` в `apps/web/src/proxy.ts` `config.matcher`; SPA-переходы (`capture_pageview: false` + `<PostHogPageView />`), `person_profiles: 'identified_only'`, `session_recording: { maskAllInputs: true }` + `data-ph-no-capture`.
  - **Единый `<ObservabilityIdentityBridge />` (`app/[locale]/layout.tsx`):** при появлении `profile.id && profile.role !== 'GUEST'` вызывает `posthog.identify(profile.id, { name, visitorType, role })` и `Sentry.setUser(...)`; при выходе (`role === 'GUEST'`) обязательно вызывает `posthog.reset()` и `Sentry.setUser(null)`.
  - **Backend (`apps/api` — `posthog-node`):**
    - Добавить опциональные `POSTHOG_API_KEY` (Project Key `phc_...`) и `POSTHOG_HOST` (`https://eu.i.posthog.com`) в `apps/api/src/config/app.config.ts` (graceful no-op без ключа).
    - Реализовать `PostHogService implements OnModuleDestroy` (`apps/api/src/common/observability/posthog.service.ts`) с батчингом для долгоживущего NestJS (`flushAt: 20`, `flushInterval: 10_000`), неблокирующим fire-and-forget `capture()` и обязательным `await this.client.shutdown()` в `onModuleDestroy()` (работает вместе с `app.enableShutdownHooks()`).
    - Чёткое разделение событий без дублей: фронт шлёт UI/Replays (`$pageview`, `command_palette_*`, `cv_pdf_downloaded`), бэкенд шлёт гарантированные бизнес- и security-события (`guest_pass_issued`, `admin_escalation_succeeded`, `admin_escalation_failed`, `article_helpful_recorded`, `rate_limit_triggered`, `telegram_bot_linked`).
    - Использовать единый `distinctId: profile.id` для автоматической склейки серверных и браузерных событий в одну карточку в `People ➔ Persons`, а для анонимных security-событий передавать `distinctId: 'system:anonymous'` + `$process_person_profile: false` (чтобы боты не создавали мусорные профили).
  - Перевести существующий хелпер `apps/web/src/shared/lib/analytics.ts` (`trackEvent`) на реальный `posthog.capture(...)` с graceful no-op без `NEXT_PUBLIC_POSTHOG_KEY`.
- [ ] **Telegram Admin Ops Channel — Фаза 1 (`TelegramNotifierService` в `apps/api`, zero-dep `fetch`):**
  - Один бот `@GreatestWorkfolioBot` (`TELEGRAM_BOT_TOKEN` + `TELEGRAM_ADMIN_CHAT_ID`, опционально `message_thread_id` для топиков `#errors` / `#visitors` / `#alerts`), graceful no-op без токена + in-memory cooldown/dedup против флуда одинаковых ошибок.
  - Отправлять в приватный канал: новые входы визиторов (`GuestPass`), `ADMIN_ESCALATION_FAILED`, реакции `ARTICLE_HELPFUL`, а также входящие вебхуки **Sentry (`POST /api/webhooks/sentry` с проверкой HMAC-SHA256 `Sentry-Hook-Signature` и кнопкой `[Open in Sentry]`)** и **PostHog Alerts (`POST /api/webhooks/posthog`)**.
- [ ] **Интеграция в `/system-status` и Admin-Only UI Guard:**
  - _(Опционально, через серверные Read-Only ключи с кэшем 5–10 мин)_ добавить в `apps/api` безопасный агрегатор: публичная сводка на `/system-status` (`unresolvedIssues24h` без стектрейсов и PII + агрегированные счётчики), а детальный список ошибок/профилей, `GET /api/telemetry/admin-diagnostics` и прямые deep-links в Sentry/PostHog — строго под `@Roles('ADMIN')`.
  - **Admin-Only UI Guard на `/system-status`:** на клиенте запрашивать приватные админ-метрики строго при `enabled: profile?.role === 'ADMIN'` (для `GUEST` и `USER` запросы вообще не отправляются — ноль лишних `403` в Network), а вместо данных показывать заблюренную плашку (`Admin-Only Diagnostics`) с кнопкой открытия `GuestPassModal` для входа по `ADMIN_SECRET_PASSCODE`.
- [ ] **Прозрачность `/api/capabilities` и тюнинг `pg.Pool` под Neon Scale-to-Zero (`apps/api` + `@repo/shared-schemas`):**
  - Добавить явное поле `telemetryMode: 'tcp-microservice' | 'in-process-fallback'` (и статус `posthogAnalytics`) в `SystemCapabilitiesSchema` и `AppController`, чтобы внешний инспектор и `/system-status` чётко отличали осознанный single-container fallback на Render Free от аварии микросервиса.
  - Задать в `apps/api/src/prisma/prisma.service.ts` явные лимиты `pg.Pool` под Render 512 MB + Neon Scale-to-Zero (`max: 5`, `idleTimeoutMillis: 30_000`, `connectionTimeoutMillis: 10_000`).
- [ ] **Синхронизация 2 статей-плейбуков в `this-project/observability/` + `/llms.txt` & `README.md`:**
  1. `this-project/observability/sentry-modern-ui-and-fullstack-tracing.{en,ru,uk}.mdx` — перевести из Blueprint в Shipped после внедрения.
  2. `this-project/observability/posthog-modern-ui-identification-and-replays.{en,ru,uk}.mdx` — перевести из Blueprint в Shipped после внедрения.
  3. **Пост-релизный чек:** обновить `apps/web/src/app/llms.txt/route.ts` и `README.md` — подтвердить `sentryObservability: true`, `posthogAnalytics: true` и `telemetryMode` в живом `/api/capabilities`.

---

### Приоритет №2: Внедрение Redis (Distributed Rate Limiting, Response Cache & Session Revocation)

> **⛔ Pre-Flight Readiness Gate (проверить ДО написания первой строчки Redis-кода):**
> 1. Боевой HTTPS стабильно работает (`Baseline v0.10.1`: `TRUST_PROXY_HOPS`, fail-closed `edge-jwt.ts`, IndexedDB allowlist, allowlist слагов и лимиты SSE готовы).
> 2. Совместимость с NestJS 12 ESM (`"type": "module"`): вместо CJS-проблемного `@nest-lab/throttler-storage-redis` написать собственный легковесный `RedisThrottlerStorage implements ThrottlerStorage` поверх `ioredis` с атомарным Lua-скриптом (`INCR` + `PEXPIRE`).
> 3. **Не создавать преждевременно `packages/redis`:** подключать `ioredis` напрямую в `apps/api`; выносить в общий пакет только если `apps/telemetry-ms` перейдёт на Redis Pub/Sub.

- [ ] **Архитектурное внедрение Redis (`apps/api`, `docker-compose.yml`, `docker-compose.prod.yml`):**
  - **Нативный паттерн модуля:** оформить `RedisModule` через `ConfigurableModuleBuilder` (`@nestjs/common`, `setClassMethodName('forRoot')` + `setExtras({ isGlobal: true })`) с выносом DI-токенов в `redis.constants.ts`.
  - **Зачем:**
    1. _Distributed Rate Limiting:_ масштабирование защиты от брутфорса (`POST /api/auth/guest-pass`, SSE connect) при нескольких репликах API (Upstash Redis на Free Tier / локальный `redis:7-alpine`).
    2. _Response Caching (Cache-Aside + TTL Jitter):_ кэширование `GET /api/knowledge/metrics/paginated` и `GET /api/telemetry/stats` с TTL `60s ± 10%` (защита от Cache Stampede), снижающее нагрузку на Neon.tech PostgreSQL на ~95%.
    3. _Access (`15m`) + Rotating Refresh (`1d`/`7d`) & Session Revocation:_ мгновенный отзыв скомпрометированных сессий в Redis (`VisitorSession` + revocation set) и single-flight `401` refresh очередь в `apiClient.interceptors`.
    4. _Интеграция с `/system-status`:_ автоматическое переключение `rateLimiter` в `GET /api/capabilities` из `'in-memory'` в `'redis'`.
  - **Graceful In-Memory Fallback:** при отсутствии `REDIS_URL` автоматический откат на встроенный `In-Memory Throttler` и прямое чтение из БД.
  - **Docker:** `redis:7-alpine` (~30 МБ) в `backend-network` (`127.0.0.1:${REDIS_HOST_PORT:-6379}:6379` в `docker-compose.yml`, без хост-порта в `docker-compose.prod.yml`, healthcheck `redis-cli ping`, `cap_drop: ALL`, `no-new-privileges`).
  - **Спецификация:** `.agents/backend/security-jwt.md` (Секция 5).
- [ ] **Обязательная статья в `this-project` (`apps/web/content/this-project/backend-architecture/redis-rate-limiting-cache-and-session-revocation.{en,ru,uk}.mdx`) + пост-релизный чек `/llms.txt`:**
  - Раздел **«Pre-Flight Readiness Checklist: что проверить ДО внедрения Redis»** + разбор реализации `RedisModule`, Lua rate-limiter, Cache-Aside + TTL Jitter и `maxmemory-policy allkeys-lru`.
  - Обновить `apps/web/src/app/llms.txt/route.ts` и `README.md` (активный `Upstash / Docker Redis`, `rateLimiter: "redis"` в `/api/capabilities`).

---

### Приоритет №3: Визуальный редизайн (`UI v2`) + Интерактивная лаборатория `/[locale]/lab` (XYFlow & Sandboxes)

> **Почему после Приоритетов №1–№2:** бэкенд (Observability + Redis) уже полностью стабилен и готов питать новые виджеты (`Live System Bento Card`, `/lab/redis-playground`), а База Знаний (`/knowledge-base`) остаётся быстрой статической документацией (0 KB лишнего JS) с выносом тяжёлых песочниц в `/[locale]/lab`.

- [ ] **Авторский редизайн Workfolio (`UI v2`) + Feature Discoverability UX:**
  - **Полная мастер-спецификация (ОБЯЗАТЕЛЬНО прочитать перед стартом!):** `.agents/frontend/ui-v2-redesign-spec.md`.
  - Кратко: переход от шаблонного «коробочного» `shadcn/ui` к _Editorial Craft × Linear Precision_ — «Border Diet» (убрать ~70% рамок/бейджей и `<ShieldCheck />` из опыта), чистый 3-зонный хедер без замка и тулбар-шума, 2-колоночный Statement Hero + `Live System Bento Card`, Hairline Skills Table, 2-колоночный Experience Timeline, Editorial Work Archive, Discoverability-плашка на `/cv`, Colophon-футер, один сдержанный `--brand-accent`, опциональный Editorial Serif, примитивы React 19.2+ (`<Activity>`, `useEffectEvent`, `<ViewTransition>`), поэтапно в 5 батчей с QA на `360px–1440px`.
- [ ] **Новый роут `/[locale]/lab` (Engineering Lab / Interactive Playground):**
  - **Зачем:** отделить тяжёлые интерактивные песочницы от текстовых `.mdx`-статей, получить полноэкранный canvas вместо узкой `prose`-колонки и изолировать бандлы через route-level code-splitting.
  - **Структура (FSD-Modular):** новый слайс `apps/web/src/features/interactive-labs/*` + реестр `entities/interactive-lab/lab-registry.ts` + роуты `apps/web/src/app/[locale]/lab/page.tsx` и `apps/web/src/app/[locale]/lab/[slug]/page.tsx`, кнопка перехода в шапке (`APP_ROUTES.lab`).
  - **Двусторонняя синхронизация `Knowledge Base ↔ Lab` (без ручного дублирования и битых ссылок):**
    - Единый типизированный реестр `LAB_REGISTRY` хранит `slug`, локализованные метаданные, `relatedArticlePaths` (массив `routePath` из Базы Знаний) и `backendCapabilities` (например, `['redisCache']`).
    - **`KB ➔ Lab` (автоматически):** на странице статьи `[...slug]/page.tsx` сервер вызывает `getLabsForArticle(article.routePath)` и автоматически рендерит карточку-переход **«Open Interactive Lab ➔ `/lab/<slug>?from=<routePath>`»** без ручных правок в 3 локалях `.mdx` (плюс опциональная директива `::lab{slug="..."}` для точечной вставки в текст).
    - **`Lab ➔ KB`:** внутри `/lab/[slug]` отображается кнопка возврата `← Back to Article` (из `?from=...`), боковая панель со всеми `relatedArticlePaths`, а в `XYFlow` клик по конкретному узлу открывает карточку со ссылкой на соответствующую статью.
    - **CI-страховка:** unit-тест в Vitest проверяет, что каждый `routePath` из `LAB_REGISTRY` существует среди реальных `.mdx`-файлов (0 битых ссылок при рефакторинге статей).
  - **Связка с бэкендом (`NestJS` + `Redis` + `PostgreSQL` + `SSE`) и Capability Gating:**
    - _Клиентские лаборатории (работают всегда, включая offline/demo):_
      1. `@xyflow/react` Interactive Architecture Canvas — drag-and-drop узлы, кастомные edges, режимы Monorepo / Request Lifecycle / Edge Auth, мини-карта, экспорт графа + переходы в `/knowledge-base/this-project/*`.
      2. React 19 Compiler & Render Tree Lab — расширение D3-демо в интерактивную песочницу мемоизации и TanStack Query кэша.
    - _Full-Stack лаборатории (поверх Приоритета №2 — Redis):_
      3. **Redis Rate Limiter & Cache-Aside Sandbox (`/lab/redis-playground`):** кнопка «Burst 10 requests» в песочный эндпоинт NestJS — в UI в реальном времени видны `Cache MISS (PostgreSQL)` ➔ `Cache HIT (Redis)` через `Server-Timing`, остаток окна лимитера, реальный `429 Too Many Requests` и живые события в SSE-логе (с graceful fallback в `In-Memory Simulation Mode` по `/api/capabilities`, если `REDIS_URL` не задан).
      4. _(Опционально)_ сохранение пользовательских пресетов/графов в PostgreSQL (Prisma) для `USER`/`ADMIN`.
- [ ] **Обязательная пост-редизайн синхронизация (`/llms.txt`, `sitemap.ts`, `opengraph-image.tsx`):**
  - После изменения секций Workfolio, навигации и добавления `/[locale]/lab` (и любых новых роутов) обязательно перепроверить `apps/web/src/app/llms.txt/route.ts`, `apps/web/src/app/sitemap.ts` и `opengraph-image.tsx`, чтобы AI-спецификация отражала все новые публичные маршруты и не вела на старые секции.

---

### Приоритет №4: QA & Test Pyramid Expansion (`100+` тестов поверх `UI v2`) + `S3/R2` & 4 инженерных «Вау-эффекта»

> **Почему расширение тестов стоит СТРОГО ПОСЛЕ `UI v2 Redesign` (Приоритет №3):** чтобы не переписывать UI/route-тесты дважды во время смены разметки, кнопок и добавления `/[locale]/lab`.
> **Перед стартом проверить:** Приоритеты №1–№3 завершены — боевой HTTPS-домен, Sentry/PostHog, Redis и финальный `UI v2` активны.

- [ ] **Расширение тестовой пирамиды (`72 ➔ 100+` высокоценных тестов, без «воды»):**
  - **Frontend (`apps/web`):** `config/__tests__/security-headers.config.test.ts` (CSP без `unsafe-eval`, HSTS, `/cv/` `SAMEORIGIN` vs `/` `DENY`), `app/llms.txt/__tests__/route.test.ts` (полнота каталога публичных гайдов `this-project`, отсутствие `localhost` и закрытых разделов), `app/__tests__/sitemap.test.ts` (Hybrid KB индекс без утечки protected-веток), тесты на `LAB_REGISTRY` (0 битых `routePath`) и обновлённые Playwright E2E-сценарии под `UI v2` + `/[locale]/lab`.
  - **Backend (`apps/api`):** `app.controller.spec.ts` (гарантия отсутствия SQL-запросов в `GET /api/health` и корректный контракт `/api/capabilities` с `telemetryMode`), `telemetry.service.spec.ts` (лимиты SSE `50 global / 2 per IP` и graceful shutdown), а также тесты на `SentryExceptionFilter`, `PostHogService` и `RedisThrottlerStorage`.
  - **Синхронизация метрик:** после выхода на `100+` тестов обновить цифры в `apps/web/src/app/llms.txt/route.ts` и `README.md`.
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

- [ ] **Telegram Bot — Фаза 2: Персональный Welcome + Беспарольный вход через Deep Link & SSE (`@GreatestWorkfolioBot`, `apps/api`, `PostgreSQL`):**
  1. Переиспользовать того же бота из Приоритета №1 (`TELEGRAM_BOT_TOKEN`, 32+ символьный `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ADMIN_CHAT_ID`); `grammy` (native ESM) или zero-dep `fetch` + модели одноразовых токенов в Prisma 7.
  2. **Два сценария Deep Link (обход антиспам-запрета Telegram писать первым по `@username`/телефону):**
     - `?start=welcome_<nonce>`: кнопка _«Получить Welcome и PDF CV в Telegram»_ ➔ пользователь жмёт `Start` ➔ бот присылает персональное приветствие по имени из `VisitorSession` с Inline-кнопками (`PDF CV`, `16 ADR`, `Написать @Kri4evskiy`).
     - `?start=auth_<nonce>`: _«Войти в 1 клик через Telegram»_ (`POST /api/auth/telegram/init` сохраняет `SHA-256` хэш 24-байтного `nonce` на `10 мин` + QR-код) ➔ пользователь жмёт `Start` ➔ бот шлёт Welcome, а вкладка на сайте **автоматически разблокируется через SSE** (`POST /api/auth/telegram/exchange` ➔ `HttpOnly` JWT) + резервный одноразовый invite-код для рекрутеров без Telegram.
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
  1. `architecture-devops/caching/caching-strategies-and-redis-patterns.{en,ru,uk}.mdx` — Top 5 Caching Strategies & Redis Patterns.
  2. `architecture-devops/networking/nginx-reverse-proxy-load-balancing-and-sse.{en,ru,uk}.mdx` — Top 8 NGINX Use Cases & SSE Streaming.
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
