# ⚙️ `@repo/api` — Основной бэкенд (NestJS 12 ESM)

Основное HTTP/SSE API портфолио и инженерной базы знаний. Приложение построено на **NestJS 12 (Native ESM)**, **Prisma 7 ORM (`@prisma/adapter-pg` + PostgreSQL + In-Memory fallback)**, **Zod v4 (`@repo/shared-schemas`)** и **TCP-клиенте к микросервису телеметрии (`apps/telemetry-ms`)**.

---

## 1. Архитектура: 4-компонентный Enterprise-стандарт

Исходный код в `src/` разделён на чёткие слои по ответственности (`common/` — сквозные механизмы фреймворка, `config/` — Zod env, `prisma/` + `redis/` + `mail/` — глобальные инфраструктурные адаптеры без HTTP-контроллеров, `modules/*` — изолированные бизнес-домены с HTTP/SSE эндпоинтами):

```text
apps/api/
├── vitest.base.ts              # Общая база Vitest + unplugin-swc + ESM (.js->.ts) + SWC_NATIVE_BINDING_CACHE
├── vitest.config.ts            # Конфигурация unit-тестов (src/**/*.spec.ts)
├── vitest.e2e.config.ts        # Конфигурация HTTP E2E-тестов (test/*.e2e-spec.ts)
├── vitest.integration.config.ts # Интеграционная конфигурация для живых PostgreSQL + Redis (test/*.integration-spec.ts)
├── vitest.setup.ts             # reflect-metadata для декораторов NestJS
├── load-tests/
│   ├── storefront-smoke.k6.js      # Воспроизводимый k6 smoke-скрипт для локального Docker (guard против vercel.app/onrender.com)
│   └── README.md                   # Инструкция запуска k6 на Windows PowerShell и Linux/macOS
├── test/
│   ├── ai.e2e-spec.ts                        # HTTP E2E AI Gateway (/api/ai/config, CSRF, Turnstile/limits, SSE, kb_ai_guest_id, bonus quota)
│   ├── auth-and-observability.e2e-spec.ts    # Full AppModule + Supertest E2E (через общий configureApp)
│   └── postgres-redis.integration-spec.ts    # Live PostgreSQL + Redis Integration E2E (миграции, P2002/P2025, OTP FOR UPDATE, ZSET, webhooks)
│
└── src/
    ├── instrument.ts               # Sentry v11 + OpenTelemetry preload entrypoint (node --import ./dist/instrument.js, prismaIntegration, PII scrubbing) + __tests__/instrument.spec.ts
    ├── app.bootstrap.ts            # Общий configureApp(app): 100kb JSON parser, Helmet (strict CSP), CORS, CookieParser, TRUST_PROXY_HOPS, Filters, Interceptors, enableShutdownHooks()
    ├── main.ts                     # Bootstrap: ранний import instrument.js, create(..., { bodyParser: false, rawBody: true }), configureApp(app), Sentry flush on fatal crash
    ├── app.module.ts               # Root Module: SentryModule.forRoot(), ObservabilityModule, RedisModule.forRoot(), MailModule.forRoot(), ThrottlerModule.forRootAsync (Lua RedisThrottlerStorage + In-Memory fallback), APP_GUARD, APP_INTERCEPTOR, LoggingMiddleware + CsrfOriginMiddleware
    ├── app.controller.ts           # Healthcheck (GET /api/health — 0 SQL / 0 Redis) и матрица возможностей (GET /api/capabilities с rateLimiter & telemetryMode) + __tests__/app.controller.spec.ts
    │
    ├── common/                     # Сквозные механизмы фреймворка (Cross-Cutting Concerns)
    │   ├── decorators/             # @Public() и @SkipTimeout()
    │   ├── dto/                    # PaginationQuerySchema / PaginationQueryDto (заготовка под пагинацию логов и MCP)
    │   ├── filters/                # SentryExceptionFilter (5xx-only захват в Sentry + requestId/sessionProfile + guard headersSent для SSE + __tests__/sentry-exception.filter.spec.ts)
    │   ├── guards/                 # Директория для общих гардов (.gitkeep)
    │   ├── interceptors/           # LoggingInterceptor (пропуск SSE heartbeats + 4xx/5xx error logging + __tests__) и TimeoutInterceptor (15s с обходом SSE)
    │   ├── middleware/             # LoggingMiddleware + CsrfOriginMiddleware (JSON Content-Type даже при Content-Length: 0 + Origin/Sec-Fetch-Site + requestId/path + __tests__)
    │   ├── observability/          # ObservabilityModule (Sentry.close(2000) при SIGTERM + PostHogService + TelegramNotifierService zero-dep fetch/cooldown + __tests__)
    │   ├── pipes/                  # ZodValidationPipe (точечная валидация через схемы @repo/shared-schemas)
    │   └── utils/                  # bounded-ttl-store.util.ts (+ __tests__), crypto.util.ts (sha256Hex, timingSafeHexEqual), request-id.util.ts, log-sanitizer.util.ts (+ normalizeUserAgent <=256 & bare AI key redaction), express-request.util.ts, prisma-error.util.ts, uuid.util.ts, password.util.ts (async scrypt + __tests__)
    │
    ├── config/                     # Типизированная Fail-Fast конфигурация (Zod)
    │   ├── __tests__/              # app.config.spec.ts
    │   ├── app.config.ts           # PORT, TRUST_PROXY_HOPS, WEB_ORIGIN, WORKFOLIO_DEMO_MODE, JWT_SECRET, MAIL_* (Brevo HTTPS), TELEMETRY_MS_*, SENTRY_DSN, FinOps, integration flags
    │   └── database.config.ts      # DATABASE_URL, DIRECT_URL, парсер ?schema=
    │
    ├── generated/prisma/           # Автогенерируемый ESM-клиент Prisma 7 (игнорируется Git и Biome)
    │
    ├── migrations/                 # Слой управления сидированием БД
    │   └── scripts/
    │       ├── seed-admin.ts       # Идемпотентный CLI-скрипт создания/повышения ADMIN (`pnpm --filter @repo/api seed:admin`)
    │       ├── seed-data.ts        # Единый источник INITIAL_ARTICLE_SEEDS (10 слагов) + KNOWN_KNOWLEDGE_SLUGS allowlist (40 слагов)
    │       └── seed.ts             # Идемпотентный CLI-скрипт (Pool + PrismaPg, upsert в ArticleMetrics)
    │
    ├── mail/                       # Транзакционная почта строго по HTTPS 443 (@Global() ConfigurableModuleBuilder; Render Free блокирует SMTP)
    │   ├── __tests__/              # mail.service.spec.ts (Brevo/Dev Console/Prod No-Op, XSS-экранирование, redaction)
    │   ├── mail.constants.ts       # Таймауты (5s), эндпоинт Brevo и типы опций
    │   ├── mail.module-definition.ts # ConfigurableModuleBuilder (forRoot + isGlobal: true)
    │   ├── mail.module.ts          # Глобальный MailModule
    │   ├── mail.service.ts         # Zero-dep fetch (Brevo HTTPS), dev console preview, silent prod no-op без утечки OTP/токенов
    │   └── mail-templates.ts       # Адаптивные HTML + text шаблоны (EN/RU/UK) для верификации email и сброса пароля
    │
    ├── prisma/                     # Доступ к данным (@Global() PrismaModule + доменные репозитории + retention housekeeping)
    │   ├── __tests__/              # prisma.service.spec.ts, database-housekeeping.service.spec.ts
    │   ├── repositories/           # Изолированные доменные репозитории с 100% Postgres + In-Memory паритетом
    │   │   ├── __tests__/          # auth.repository.spec.ts, knowledge-metrics.repository.spec.ts, system-events.repository.spec.ts
    │   │   ├── auth.repository.ts  # User, AuthSession, UserOnboardingStep, AuthToken + dev/demo auto-seed + pruneExpiredAuthRecords
    │   │   ├── knowledge-metrics.repository.ts # ArticleMetrics, пагинация и счётчики просмотров/лайков
    │   │   └── system-events.repository.ts     # SystemEventLog (cap 200 / pruneSystemEvents) и курсорная пагинация
    │   ├── database-housekeeping.service.ts # Периодическая (6ч) очистка БД под Redis-локом (tokens>24h, sessions>7d, unverified USER>3d, logs>7d/5k)
    │   ├── prisma.module.ts
    │   ├── prisma.types.ts         # Типы доменных моделей, formatUserDisplayName(), toSessionProfile() без passwordHash
    │   └── prisma.service.ts       # Lifecycle PrismaClient + @prisma/adapter-pg + троттлируемый tryReconnect() + фасад над repositories/*
    │
    ├── redis/                      # Распределённый кэш, Rate Limiting и сессии (@Global() ConfigurableModuleBuilder)
    │   ├── redis-keys.ts           # Единый реестр namespace (`workfolio:`) и строителей ключей (throttle, kb, telemetry, auth, authMailCooldown, dbHousekeepingLock, ai*)
    │   ├── redis.constants.ts      # Таймауты, реэкспорт namespace и интерфейс RedisModuleOptions
    │   ├── redis.module-definition.ts # ConfigurableModuleBuilder (forRoot + isGlobal: true)
    │   ├── redis.module.ts         # Глобальный RedisModule
    │   ├── redis.service.ts        # Клиент ioredis (fail-fast enableOfflineQueue: false, keepAlive, quit() shutdown, fallback)
    │   └── redis-throttler.storage.ts # Собственный ThrottlerStorage с атомарным Lua-скриптом (INCR + PEXPIRE) + In-Memory fallback
    │
    └── modules/                    # Изолированные доменные модули (Domain Modules)
        ├── ai/                         # Provider-Agnostic AI Gateway (Wave 0 Local + Waves 1-4 OpenAI-compatible adapters, Turnstile, 6-key Lua quota, Single-Flight cache, KV-prefix context builder, SSE)
        ├── auth/                   # Full Auth v2 (Email+Password scrypt, Strict Verification OTP/Link, Forgot/Reset, 15m Access + 7d Rotating Refresh, Google OIDC PKCE, Onboarding Sync)
        │   ├── __tests__/          # auth.service.spec.ts, auth.controller.spec.ts, jwt-roles.guard.spec.ts
        │   ├── decorators/         # @Roles(...)
        │   ├── dto/                # Реэкспорт схем/типов из @repo/shared-schemas
        │   ├── guards/             # JwtRolesGuard
        │   ├── oauth/              # Social OAuth 2.0 / OIDC: google-oauth.service.ts, github-oauth.service.ts, oauth-flow.helper.ts, oauth.controller.ts, oauth.util.ts (+ __tests__)
        │   ├── auth-crypto.util.ts # Чистые крипто/токен хелперы (SHA-256, HMAC-SHA256 OTP, Lua refresh script, localized URL)
        │   ├── auth.controller.ts
        │   ├── auth.service.ts
        │   ├── auth.module.ts
        │   └── users-onboarding.controller.ts # POST /api/users/me/onboarding/sync
        ├── finops/                 # Admin Cloud FinOps Control Plane (ADMIN-only, 15m Redis cache, 60s refresh cooldown, 3s timeout, 0 idle polling)
        │   ├── dto/                # finops.dto.ts (реэкспорт схем/типов из @repo/shared-schemas)
        │   ├── __tests__/          # finops.service.spec.ts
        │   ├── cloud-finops-providers.service.ts
        │   ├── finops.controller.ts
        │   ├── finops.module.ts
        │   ├── finops.service.ts
        │   └── finops.types.ts
        ├── knowledge/              # Метрики и реакции статей Базы Знаний (slug allowlist + helpful dedup)
        │   ├── dto/                # Реэкспорт схем/типов из @repo/shared-schemas
        │   ├── knowledge.controller.ts
        │   ├── knowledge.service.ts
        │   └── knowledge.module.ts
        ├── lab/                    # Engineering Lab backend: Redis probe (6/15s), 5k Batch Benchmark (3/30s), Single-Flight Stampede probe (4/30s), Read-Only RWA Market Analytics (60s Redis cache + Circuit Breaker)
        │   ├── __tests__/          # lab.service.spec.ts, rwa-lab.service.spec.ts
        │   ├── lab.controller.ts
        │   ├── lab.service.ts
        │   ├── rwa-lab.service.ts
        │   └── lab.module.ts
        ├── telemetry/              # Прокси к apps/telemetry-ms (TCP :4001) + Cursor-лог + SSE-стрим (2/IP, 50 global, 3m TTL, res.once('close')) + ADMIN diagnostics
        │   ├── __tests__/          # telemetry.service.spec.ts
        │   ├── dto/                # telemetry.dto.ts (SystemEventsQuerySchema)
        │   ├── telemetry.controller.ts
        │   ├── telemetry.service.ts
        │   └── telemetry.module.ts
        └── webhooks/               # Входящие подписанные вебхуки Sentry (HMAC-SHA256 по rawBody) и PostHog (X-PostHog-Webhook-Secret) ➔ Telegram Ops
            ├── __tests__/          # webhooks.service.spec.ts
            ├── webhooks.controller.ts
            ├── webhooks.service.ts
            └── webhooks.module.ts
```

---

## 2. Жизненный цикл HTTP-запроса (Request Lifecycle)

Порядок прохождения запроса в `apps/api`:

```text
Входящий HTTP-запрос
  │
  ▼ 1. Express Middleware (main.ts + AppModule.configure)
       helmet() ➔ cookieParser() ➔ CORS ➔ LoggingMiddleware + CsrfOriginMiddleware ('{*path}')
  │
  ▼ 2. Guards (глобальный APP_GUARD ➔ контроллерный @UseGuards)
       ThrottlerGuard (60 req/min глобально, общий 5 req/min на auth, 15 req/min на SSE handshake)
       ➔ JwtRolesGuard (читает HttpOnly cookie kb_access_token, проверяет @Public() и @Roles())
  │
  ▼ 3. Interceptors (Before)
       LoggingInterceptor (старт таймера)
       ➔ TimeoutInterceptor (15s таймаут; автоматически пропускает @Sse() и @SkipTimeout())
  │
  ▼ 4. Pipes
       ZodValidationPipe(Schema) — валидация Body / Param / Query по схеме из @repo/shared-schemas
  │
  ▼ 5. Controller ➔ Service ➔ PrismaService / TelemetryService (TCP :4001)
  │
  ▼ 6. Interceptors (After) или Exception Filters
       Успех: LoggingInterceptor (время ответа) ➔ JSON / SSE
       Ошибка: SentryExceptionFilter (@Catch() — 5xx логирует и отдаёт безопасный ответ без stack trace)
```

### Почему выбраны именно такие решения

1. **`LoggingMiddleware` (`X-Request-Id` Correlation ID) vs `LoggingInterceptor`:**
   - `LoggingMiddleware` работает на уровне Express **до** гардов и роутинга — поэтому он видит **все** запросы, включая `404`, `403` (отбитые `JwtRolesGuard`) и `429` (отбитые `ThrottlerGuard`). Генерирует или валидирует заголовок `X-Request-Id` (`SAFE_REQUEST_ID_REGEX = /^[A-Za-z0-9_-]{8,64}$/` для защиты от Log Injection), прокидывает его в ответ и `SentryExceptionFilter`, и использует named wildcard `'{*path}'` (требование `path-to-regexp` в NestJS 12 / Express 5 вместо устаревшего `'*'`).
   - `LoggingInterceptor` работает **после** гардов вокруг контроллера через RxJS `tap()` и имеет доступ к NestJS `ExecutionContext`.
2. **Глобальный `TimeoutInterceptor` + защита SSE и `Graceful Shutdown` (`enableShutdownHooks`):**
   - В `AppModule` подключён `TimeoutInterceptor` (15 секунд — запас под cold start Serverless PostgreSQL в Neon.tech).
   - Чтобы он не обрывал долгоживущий SSE-стрим каждые 15 секунд, `TimeoutInterceptor` инжектирует `Reflector` и автоматически пропускает любой метод с метаданными `@Sse()` (`'__sse__'`), а также маршруты с явным `@SkipTimeout()`.
   - В `main.ts` (`apps/api` и `apps/telemetry-ms`) активирован `app.enableShutdownHooks()`, а в `TelemetryService.onModuleDestroy()` поток SSE обернут в `takeUntil(this.shutdown$)` с закрытием `telemetryClient.close()`, чтобы при `SIGTERM` в Docker/Render активные `interval(15000)` SSE-стримы и `pg.Pool` закрывались за `< 200 мс` без зависания контейнера до `SIGKILL`.
3. **Почему нет `app.useGlobalPipes(new ValidationPipe())`:**
   - Вместо дублирования DTO-классов с `class-validator`, монорепозиторий использует **единый контракт на базе `Zod v4`** в пакете `@repo/shared-schemas`.
   - TypeScript-типы `z.infer<...>` стираются после компиляции, поэтому `reflect-metadata` не видит схему в runtime. Для этого наш `ZodValidationPipe` принимает конкретную Zod-схему точечно в параметре (`@Body(new ZodValidationPipe(LoginSchema))`), а файлы `modules/*/dto/*.dto.ts` служат доменными реэкспортами из `@repo/shared-schemas`.
4. **Мост для `@nestjs/throttler` в `AppModule`:**
   - `@nestjs/core@12` работает на нативном ESM, тогда как `@nestjs/throttler@6.8.0` публикуется как CommonJS. В `AppModule` добавлен явный мост токена `Reflector` через `Reflect.getMetadata('design:paramtypes', ThrottlerGuard)?.[2]`, чтобы DI работал одинаково и в `tsx watch`, и в скомпилированном `dist/`.

---

## 3. Безопасность и Fail-Fast конфигурация

1. **Zod-валидация окружения при старте (`src/config/app.config.ts`):**
   - В `development`/`test` допускаются безопасные дефолты для быстрого локального старта.
   - В `NODE_ENV === 'production'` при `WORKFOLIO_DEMO_MODE !== 'true'` (`docker-compose.prod.yml`) запуск процесса **принудительно падает (Fail-Fast)**, если `JWT_SECRET` не задан, короче 32 символов или равен dev-значению (или если внешний `REDIS_URL` без `rediss://` TLS).
   - В режиме локальной разработки (`NODE_ENV === 'development'`) или локального ревьюер-демо (`WORKFOLIO_DEMO_MODE === 'true'`) автоматически засеваются два верифицированных аккаунта (`admin@workfolio.dev` / `demo@workfolio.dev`) и выставляется `secure: false` на auth-куках для работы по `http://localhost:3000`. В боевом cloud-продакшене (`NODE_ENV=production`, `WORKFOLIO_DEMO_MODE=false`) автосид физически отключён, а `ADMIN` создаётся исключительно через CLI `pnpm --filter @repo/api seed:admin`.
2. **Хранение сессий и защита от атак:**
   - JWT хранится исключительно в `HttpOnly`, `SameSite=Lax` (`Secure` в production при `!isDemoMode`) cookie `kb_access_token` (`sub` + `sid`, **без `email` PII**) — никаких токенов в `LocalStorage`.
   - Пароли хэшируются строго асинхронным `crypto.scrypt` (`N=16384, r=8, p=1, maxmem=32MB`, `timingSafeEqual`) с dummy `scrypt` при неизвестном email; 6-значные OTP хранятся как `HMAC-SHA256` с авто-блокировкой после 5 попыток; смена пароля мгновенно отзывает все сессии через `auth:user:revoked-before:<uid>` (`0` SQL-запросов в Neon).
   - В `production` включён `app.set('trust proxy', appConfig.trustProxyHops)` для корректного определения IP клиента в `ThrottlerGuard` за Vercel Edge / Render / Nginx.
   - На `/api/auth/register`, `/api/auth/login`, `/api/auth/reset-password`, `/api/auth/logout-all` стоит лимит `5 req / 60s`, на `/api/auth/resend-verification` и `/api/auth/forgot-password` — `3 req / 60s` (+ серверный 60s cooldown).

---

## 4. База данных, In-Memory Fallback и Сидирование

- **PostgreSQL + Prisma 7 (`prisma.config.ts` + `src/prisma/prisma.service.ts`):** генератор `prisma-client` (Rust-free Wasm, Native ESM в `src/generated/prisma/`), драйверный адаптер `@prisma/adapter-pg` + `pg.Pool`, модели `User`, `AuthSession`, `UserOAuthAccount`, `UserOnboardingStep`, `AuthToken`, `ArticleMetrics`, `SystemEventLog`. Конфиг `prisma.config.ts` использует `DIRECT_URL` (или `DATABASE_URL` с безопасным placeholder для автономного `prisma generate`).
- **Resilient In-Memory Fallback:** если `DATABASE_URL` не задан или проверка `SELECT 1` при старте в `onModuleInit` обнаруживает недоступность PostgreSQL, `PrismaService` корректно закрывает пул и автоматически переключается на встроенное хранилище в памяти (`Map`), используя те же начальные данные `INITIAL_ARTICLE_SEEDS`. Это позволяет поднимать 100% функционала API локально без внешней БД.
- **Сидирование реальной БД (`src/migrations/scripts/seed.ts`):** standalone CLI-скрипт (через `pnpm --filter @repo/api prisma:seed` или `prisma db seed`), который при старте сервера **не** запускается, а вызывается вручную или на этапе деплоя для идемпотентного `upsert` начальных записей `ArticleMetrics`.

---

## 5. Эндпоинты API (префикс `/api`)

| Метод и путь                              | Доступ / Лимит                                                  | Назначение                                                                                                                       |
| :---------------------------------------- | :-------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                         | Public (`@SkipThrottle()`, 0 SQL / 0 Redis)                     | Проверка состояния сервиса и кэшированного статуса PostgreSQL (Render / `cron-job.org`)                                          |
| `GET /api/capabilities`                   | Public (`60/min`)                                               | Безопасная матрица возможностей системы (`SystemCapabilities`, без секретов)                                                     |
| `GET /api/ai/config`                      | Public (`60/min`, `no-store`)                                   | Публичная конфигурация AI-ассистента (6 провайдеров, лимиты, статус Turnstile и квота гостя/пользователя)                        |
| `POST /api/ai/chat`                       | Public + Optional JWT (`20/min`, `@SkipTimeout()`, SSE)         | Потоковый Read-Only AI-шлюз (`kb_ai_guest_id`, Turnstile, 6-key Lua, Tier 0/1 cache, Single-Flight, failover)                    |
| `POST /api/auth/register`                 | Public (`5/min`)                                                | Регистрация `Email + Password` (`scrypt`), нейтральный ответ, отправка OTP + ссылки (`MailModule`), без выдачи кук               |
| `POST /api/auth/verify-email`             | Public (`10/min`)                                               | Подтверждение Email (6-значный OTP `HMAC-SHA256` с блокировкой после 5 попыток или 32B URL-токен) ➔ авто-логин `7d`              |
| `POST /api/auth/resend-verification`      | Public (`3/min`, 60s server cooldown)                           | Повторная отправка письма подтверждения (нейтральный ответ против User Enumeration)                                              |
| `POST /api/auth/login`                    | Public (`5/min`)                                                | Вход `Email + Password` (dummy `scrypt`, `403 EMAIL_NOT_VERIFIED` для неверифицированных, `15m` Access + `7d` Refresh)           |
| `POST /api/auth/forgot-password`          | Public (`3/min`, 60s server cooldown)                           | Запрос одноразовой ссылки сброса пароля (`15m` TTL, нейтральный ответ)                                                           |
| `POST /api/auth/reset-password`           | Public (`5/min`)                                                | Сброс пароля по одноразовому токену ➔ мгновенный отзыв всех сессий пользователя (`auth:user:revoked-before`)                     |
| `POST /api/auth/refresh`                  | Public (`15/min`, `kb_refresh_token` cookie)                    | Атомарная ротация `7d` refresh-токена (Lua / Prisma CAS) + Reuse Detection (отзыв семьи + Telegram `#alerts`)                    |
| `GET /api/auth/me`                        | Public (`60/min`)                                               | Профиль пользователя + онбординг (`GUEST` без сессии; `401` при протухшем `15m` access и активном `kb_has_refresh=1`)            |
| `POST /api/auth/logout`                   | Public (`60/min`, CSRF Origin guard)                            | Мгновенный отзыв текущей сессии в Redis/БД (`auth:revoked:<sid>`) и очистка всех 3 auth-кук                                      |
| `POST /api/auth/logout-all`               | `@Roles('USER', 'ADMIN')` (`5/min`)                             | Мгновенный отзыв всех устройств пользователя (`auth:user:revoked-before:<uid>` + очистка всех `auth:rt:<sid>`)                   |
| `GET /api/auth/oauth/google`              | Public (`10/min`)                                               | Старт Google OIDC Authorization Code + PKCE `S256` (state в Redis/cookie `auth_oauth_state`)                                     |
| `GET /api/auth/oauth/google/callback`     | Public (`10/min`, CSRF state cookie)                            | Обмен `code` на ID Token, проверка `iss/aud/exp/nonce` + `email_verified`, Safe Account Linking ➔ `HttpOnly` куки                |
| `GET /api/auth/oauth/github`              | Public (`10/min`)                                               | Старт GitHub OAuth 2.0 Authorization Code + PKCE `S256` (`scope=user:email`, state в Redis/cookie `auth_oauth_state`)            |
| `GET /api/auth/oauth/github/callback`     | Public (`10/min`, CSRF state cookie)                            | Обмен `code` на токен, проверка primary verified email (`/user` + `/user/emails`), Safe Account Linking ➔ `HttpOnly`             |
| `POST /api/users/me/onboarding/sync`      | `@Roles('USER', 'ADMIN')` (`30/min`)                            | Идемпотентный мердж 6 шагов онбординга с серверным clamping таймстемпов и расчётом `onboardingCompletedAt`                       |
| `GET /api/knowledge/metrics`              | Public (`60/min`, Read-Only, Redis Cache-Aside `60s ± 10%`)     | Список метрик статей Базы Знаний (`O(1)` versioned invalidation)                                                                 |
| `GET /api/knowledge/metrics/paginated`    | Public (`60/min`, Read-Only, `offset <= 500`, cache `<= 200`)   | Offset-пагинация рейтинга статей (`limit`, `offset`, `category`, `sortBy`)                                                       |
| `GET /api/knowledge/trending`             | Public (`60/min`, Read-Only, Redis `Sorted Sets` `ZSET`)        | Топ популярных статей в реальном времени (`limit: 1..20`, `views + 5×helpful`, DB fallback)                                      |
| `POST /api/knowledge/:slug/view`          | `@Roles('USER', 'ADMIN')` + slug allowlist                      | Атомарный инкремент просмотров (`404` для неизвестных слагов), `ZINCRBY` + событие в телеметрию                                  |
| `POST /api/knowledge/:slug/helpful`       | `@Roles('USER', 'ADMIN')` + slug allowlist + Redis `SET NX EX`  | Атомарный инкремент «полезно» (распределённая дедупликация 24h), `ZINCRBY` + событие в телеметрию                                |
| `GET /api/telemetry/stream`               | `15/min` handshake, `@SkipTimeout()`                            | SSE-поток событий телеметрии (макс. `2`/IP, `50` глобально, TTL `3 мин`, `res.once('close')`)                                    |
| `GET /api/telemetry/events`               | `USER \| ADMIN` (`JwtRolesGuard`, `60/min`)                     | Cursor-пагинация системных событий (`limit`, `cursor`, `eventType`)                                                              |
| `GET /api/telemetry/stats`                | `USER \| ADMIN` (`JwtRolesGuard`, `60/min`, Redis `15s ± 10%`)  | Статистика из TCP-микросервиса `apps/telemetry-ms` (сброс кэша при `publishEvent`)                                               |
| `GET /api/telemetry/admin-diagnostics`    | `@Roles('ADMIN')`                                               | Диагностика SSE-слотов, in-memory буферов и БД (заготовка прав `ADMIN`)                                                          |
| `GET /api/admin/finops/:provider`         | `@Roles('ADMIN')`, `20/min`, 15m Redis cache, 60s refresh lock  | On-demand Cloud FinOps метрики (`redis`, `postgres`, `render`, `vercel`, `sentry`, `posthog`), 0 idle polling                    |
| `GET /api/lab/redis/probe`                | `@Roles('USER', 'ADMIN')`, `@Throttle` `6/15s`, `Server-Timing` | Cache-Aside MISS/HIT проба для `/lab/redis-playground` (`bypassCache`, Redis + bounded In-Memory fallback)                       |
| `POST /api/lab/redis/batch-benchmark`     | `@Roles('USER', 'ADMIN')`, `@Throttle` `3/30s`, `Server-Timing` | Controlled Batch Throughput Benchmark (до `5 000` синтетических событий через Token Bucket / Backpressure, 1 запрос)             |
| `POST /api/lab/storefront/stampede-probe` | `@Roles('USER', 'ADMIN')`, `@Throttle` `4/30s`, `Server-Timing` | Free-Tier-safe Cache Stampede vs Single-Flight Promise coalescing зонд (`pg.Pool(max=5)` семафор, 0 SQL, ≤1 Redis write)         |
| `GET /api/lab/rwa/metrics`                | `@Roles('USER', 'ADMIN')`, `20/min`, 60s Redis cache + CB       | Строго Read-Only рыночные пары (Binance Vision klines + 3-state Circuit Breaker + `bypassCache`) для `/lab/rwa-onchain-explorer` |
| `POST /api/webhooks/sentry`               | HMAC-SHA256 `Sentry-Hook-Signature`, `30/min`                   | Верификация `rawBody` подписи Sentry и отправка алерта с `[Open in Sentry]` в Telegram                                           |
| `POST /api/webhooks/posthog`              | `X-PostHog-Webhook-Secret`, `30/min`                            | Верификация секрета PostHog и форвард в Telegram (`cv_pdf_downloaded` ➔ `#visitors` silent, прочие ➔ `#alerts`)                  |

---

## 6. Команды разработки

```bash
# Запуск в dev-режиме (из корня монорепозитория или apps/api)
pnpm --filter @repo/api dev

# Проверка типов, линтер Biome и тесты (Vitest Unit + Supertest HTTP E2E)
pnpm --filter @repo/api typecheck
pnpm --filter @repo/api lint
pnpm --filter @repo/api test
pnpm --filter @repo/api test:coverage
pnpm --filter @repo/api test:e2e

# Сборка (prisma generate + tsc -p tsconfig.build.json)
pnpm --filter @repo/api build

# Работа с Prisma и сидирование PostgreSQL
pnpm --filter @repo/api prisma:push
pnpm --filter @repo/api prisma:seed
```
