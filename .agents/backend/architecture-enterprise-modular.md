# 📐 Архитектура файловой структуры бэкенда: Enterprise Modules (`apps/api`, NestJS 12)

Этот документ описывает стандарт организации файлов и папок в `apps/api/src` по 4-компонентному Enterprise-паттерну (`common`, `config`, `migrations`, `modules`).

---

## 1. Структура `apps/api/src`

```text
apps/api/
├── vitest.base.ts              # Общая база Vitest + unplugin-swc + ESM (.js->.ts) + SWC_NATIVE_BINDING_CACHE
├── vitest.config.ts            # Конфигурация unit-тестов (src/**/*.spec.ts)
├── vitest.e2e.config.ts        # Конфигурация HTTP E2E-тестов (test/*.e2e-spec.ts)
├── vitest.integration.config.ts # Конфигурация Integration E2E против живых PostgreSQL + Redis (test/*.integration-spec.ts)
├── vitest.setup.ts             # reflect-metadata для декораторов NestJS
├── load-tests/
│   ├── storefront-smoke.k6.js      # Воспроизводимый k6 smoke-скрипт для локального Docker (guard против prod Free-Tier)
│   └── README.md                   # Runbook запуска k6
├── test/
│   ├── auth-and-observability.e2e-spec.ts    # Full AppModule + Supertest E2E (через общий configureApp)
│   └── postgres-redis.integration-spec.ts    # Live PostgreSQL + Redis Integration E2E
│
└── src/
    ├── instrument.ts               # Sentry v11 + OpenTelemetry preload entrypoint (node --import ./dist/instrument.js) + __tests__/instrument.spec.ts
    ├── app.bootstrap.ts            # Общий configureApp(app): 100kb JSON parser, Helmet, CORS, CookieParser, TRUST_PROXY_HOPS, Filters, Interceptors
    ├── main.ts                     # Bootstrap: ранний import instrument.js + вызов configureApp(app)
    ├── app.module.ts               # Root Module: SentryModule.forRoot(), ObservabilityModule, RedisModule.forRoot(), MailModule.forRoot(), ThrottlerModule.forRootAsync (RedisThrottlerStorage), TimeoutInterceptor, LoggingMiddleware
    ├── app.controller.ts           # Healthcheck (/api/health — 0 SQL / 0 Redis) и матрица возможностей (/api/capabilities с rateLimiter & telemetryMode) + __tests__/app.controller.spec.ts
    │
    ├── common/                     # Общий код фреймворка (Cross-Cutting Concerns)
    │   ├── decorators/             # public.decorator.ts (@Public), skip-timeout.decorator.ts (@SkipTimeout)
    │   ├── dto/                    # pagination-query.dto.ts
    │   ├── filters/                # sentry-exception.filter.ts (5xx-only Sentry + headersSent guard + __tests__/sentry-exception.filter.spec.ts)
    │   ├── interceptors/           # logging.interceptor.ts (фильтр SSE + 4xx/5xx + __tests__), timeout.interceptor.ts
    │   ├── middleware/             # logging.middleware.ts, csrf-origin.middleware.ts (+ __tests__)
    │   ├── observability/          # observability.module.ts, posthog.service.ts, telegram-notifier.service.ts (+ __tests__)
    │   ├── pipes/                  # zod-validation.pipe.ts
    │   └── utils/                  # bounded-ttl-store.util.ts (+ __tests__), request-id.util.ts, log-sanitizer.util.ts (+ normalizeUserAgent <=256), express-request.util.ts, prisma-error.util.ts, uuid.util.ts, password.util.ts (async scrypt + __tests__)
    │
    ├── config/                     # Типизированная конфигурация окружения (Zod)
    │   ├── __tests__/              # app.config.spec.ts
    │   ├── app.config.ts           # Порты, TRUST_PROXY_HOPS, URL-ы, MAIL_* (Brevo HTTPS), FinOps и секреты с production-проверкой JWT_SECRET (>=32)
    │   └── database.config.ts      # DATABASE_URL / DIRECT_URL
    │
    ├── migrations/                 # Слой управления миграциями и сидированием БД
    │   └── scripts/                # seed-admin.ts, seed-data.ts (INITIAL_ARTICLE_SEEDS + KNOWN_KNOWLEDGE_SLUGS), seed.ts (pnpm --filter @repo/api prisma:seed)
    │
    ├── mail/                       # Транзакционная почта строго по HTTPS 443 (ConfigurableModuleBuilder: Brevo / Dev Console / Prod No-Op)
    │   ├── __tests__/              # mail.service.spec.ts
    │   ├── mail.constants.ts
    │   ├── mail.module-definition.ts
    │   ├── mail.module.ts
    │   ├── mail.service.ts
    │   └── mail-templates.ts
    │
    ├── prisma/                     # Слой доступа к данным (Database Persistence + доменные репозитории + retention housekeeping)
    │   ├── __tests__/              # prisma.service.spec.ts, database-housekeeping.service.spec.ts
    │   ├── repositories/           # auth.repository.ts, knowledge-metrics.repository.ts, system-events.repository.ts (+ __tests__/*)
    │   ├── database-housekeeping.service.ts # Периодическая (6ч) очистка БД под Redis-локом (Free-Tier retention)
    │   ├── prisma.module.ts
    │   ├── prisma.types.ts
    │   └── prisma.service.ts       # Lifecycle PrismaClient + @prisma/adapter-pg + tryReconnect() + фасад над repositories/*
    │
    ├── redis/                      # Слой Redis (ioredis, ConfigurableModuleBuilder, единый redis-keys.ts включая authMailCooldown и dbHousekeepingLock, Lua ThrottlerStorage)
    │   ├── redis-keys.ts
    │   ├── redis.constants.ts
    │   ├── redis.module-definition.ts
    │   ├── redis.module.ts
    │   ├── redis.service.ts
    │   └── redis-throttler.storage.ts
    │
    └── modules/                    # Доменные модули (Domain Modules)
        │
        ├── auth/                   # Модуль Full Auth v2 (Email+Password scrypt, Strict Verification, Reset Password, 15m Access + 7d Rotating Refresh, Google OIDC PKCE, Onboarding Sync)
        │   ├── __tests__/          # auth.service.spec.ts, auth.controller.spec.ts, jwt-roles.guard.spec.ts
        │   ├── guards/             # jwt-roles.guard.ts
        │   ├── decorators/         # roles.decorator.ts (@Roles)
        │   ├── dto/                # auth.dto.ts (реэкспорт из @repo/shared-schemas)
        │   ├── oauth/              # google-oauth.service.ts, github-oauth.service.ts, oauth-flow.helper.ts, oauth.controller.ts, oauth.util.ts (+ __tests__)
        │   ├── auth-crypto.util.ts # Чистые крипто/токен хелперы (SHA-256, HMAC-SHA256 OTP, Lua refresh script)
        │   ├── auth.controller.ts
        │   ├── auth.service.ts
        │   ├── auth.module.ts
        │   └── users-onboarding.controller.ts # POST /api/users/me/onboarding/sync
        │
        ├── finops/                 # Admin Cloud FinOps Control Plane (ADMIN-only, 15m Redis cache, 60s cooldown, 3s timeout, 0 idle polling)
        │   ├── dto/                # finops.dto.ts (реэкспорт схем/типов из @repo/shared-schemas)
        │   ├── __tests__/          # finops.service.spec.ts
        │   ├── cloud-finops-providers.service.ts
        │   ├── finops.controller.ts
        │   ├── finops.module.ts
        │   ├── finops.service.ts
        │   └── finops.types.ts
        │
        ├── knowledge/              # Модуль Базы Знаний и метрик (allowlist + helpful dedup)
        │   ├── dto/                # knowledge.dto.ts (реэкспорт из @repo/shared-schemas)
        │   ├── knowledge.controller.ts
        │   ├── knowledge.service.ts
        │   └── knowledge.module.ts
        │
        ├── lab/                    # Engineering Lab backend (Redis probe, Batch Benchmark, Single-Flight Stampede probe, RWA Circuit Breaker)
        │   ├── __tests__/          # lab.service.spec.ts, rwa-lab.service.spec.ts
        │   ├── lab.controller.ts
        │   ├── lab.service.ts
        │   ├── rwa-lab.service.ts
        │   └── lab.module.ts
        │
        ├── telemetry/              # Модуль телеметрии, SSE (2/IP, 50 global, 3m TTL, res.once('close')) и ADMIN diagnostics
        │   ├── __tests__/          # telemetry.service.spec.ts
        │   ├── dto/                # telemetry.dto.ts (SystemEventsQuerySchema из @repo/shared-schemas)
        │   ├── telemetry.controller.ts
        │   ├── telemetry.service.ts
        │   └── telemetry.module.ts
        │
        └── webhooks/               # Подписанные вебхуки Sentry (HMAC-SHA256 rawBody) и PostHog ➔ Telegram Ops
            ├── __tests__/          # webhooks.service.spec.ts
            ├── webhooks.controller.ts
            ├── webhooks.service.ts
            └── webhooks.module.ts
```

---

## 2. Границы ответственности слоёв и запрет горизонтальных связей

1. **`common/`** — переиспользуемые сквозные механизмы NestJS (гарды, пайпы, фильтры, интерцепторы, middleware, общие декораторы, DTO и `utils`), не привязанные к конкретному бизнес-домену.
   - **Правило изоляции внутри `common/`:** соседние инфраструктурные папки (`filters/`, `middleware/`, `interceptors/`, `guards/`, `pipes/`) **НЕ должны импортировать друг друга напрямую**. Любые общие типы запроса (например, `RequestWithCorrelationId`), константы заголовков (`REQUEST_ID_HEADER`) и чистые функции-валидаторы выносятся в `common/utils/*` (`request-id.util.ts`).
2. **`config/`** — единая точка чтения и Zod-валидации `process.env` при старте процесса. Прямое чтение `process.env` внутри сервисов и модулей запрещено.
3. **`migrations/`** — скрипты сидирования и версионирования данных БД (`pnpm --filter @repo/api prisma:seed`, `seed:admin`).
4. **Инфраструктурные `@Global()` адаптеры (`prisma/`, `redis/`, `mail/`, будущий `storage/`):** технические клиенты и адаптеры к внешним сервисам (БД, кэш/брокер, HTTPS-почта, S3) **без собственных HTTP-контроллеров и бизнес-правил** — подключаются в `AppModule` через `ConfigurableModuleBuilder` (`forRoot`) и инжектятся в любой доменный модуль.
5. **`modules/<domain>/`** — изолированные бизнес-домены со своими HTTP/SSE-контроллерами, бизнес-логикой, гардами, декораторами и DTO (`modules/auth/*`, `modules/knowledge/*`, `modules/telemetry/*`, `modules/finops/*`, `modules/webhooks/*`).
6. **Правило `Graceful Shutdown` для потоков и сокетов:** любой сервис, создающий бесконечные RxJS-потоки (`@Sse`, `interval`, `Subject`) или внешние пулы/TCP-клиенты, обязан реализовывать `OnModuleDestroy` и завершать потоки через `takeUntil(this.shutdown$)`, чтобы при `SIGTERM` контейнер останавливался за `< 200 мс`.

---

## 3. Чеклист при добавлении новых модулей

1. Размещай доменную логику в `modules/<domain>/`, сквозные механизмы — в `common/`, а чистые переиспользуемые хелперы — в `common/utils/`.
2. **DI-токены и конфигурируемые модули:**
   - Выноси DI-токены (`Symbol(...)` / строковые константы) в отдельный `<domain>.constants.ts` (избегая циклических импортов между `*.module.ts` и `*.service.ts`).
   - Для динамических инфраструктурных модулей (`RedisModule`, `StorageModule` и т.п.) используй нативный `ConfigurableModuleBuilder` из `@nestjs/common` (`forRoot` / `forRootAsync` + `setExtras({ isGlobal: true })`) вместо ручного boilerplate.
   - Внешние/нестабильные зависимости (TCP-мост к микросервисам, внешние HTTP API) защищай паттерном **Circuit Breaker** (fast-fail вместо повторных таймаутов на каждый запрос).
   - Сервисы держи синглтонами (`Scope.DEFAULT`) — избегай `Scope.REQUEST` / `ContextId` для сквозного трейсинга (при необходимости неявного request-контекста использовать `AsyncLocalStorage`).
3. Новые env-переменные добавляй в Zod-схему в `config/app.config.ts` или `config/database.config.ts`.
4. **Синхронизация документации:** при изменении структуры папок или эндпоинтов сразу обновляй `apps/api/README.md`, `.agents/backend/development.md` и этот файл.
5. Верификация: `pnpm biome check --write .`, `pnpm turbo typecheck`, `pnpm --filter @repo/api test`, `pnpm --filter @repo/api test:e2e` и `pnpm turbo build --filter=@repo/api` (подробности NestJS + `SWC` + `Vitest` см. в `.agents/testing/testing-strategy.md`).
