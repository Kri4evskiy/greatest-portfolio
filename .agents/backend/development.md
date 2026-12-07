# ⚙️ Архитектура основного бэкенда NestJS (`apps/api`)

Этот документ описывает правила разработки в приложении `apps/api` по 4-компонентному Enterprise-стандарту (`common`, `config`, `migrations`, `modules`).

## 1. Структура слоёв (`apps/api/src`)

1. **`common/` — Сквозные компоненты фреймворка (Cross-Cutting Concerns):**
   - `decorators/`: `public.decorator.ts` (`@Public()`), `skip-timeout.decorator.ts` (`@SkipTimeout()`).
   - `dto/`: `pagination-query.dto.ts` (реэкспорт `OffsetPaginationQuerySchema` и `CursorPaginationQuerySchema` из `@repo/shared-schemas`).
   - `filters/`: `sentry-exception.filter.ts` (глобальный фильтр 5xx и необработанных исключений с возвратом `requestId`).
   - `interceptors/`: `logging.interceptor.ts` (глобальное логирование HTTP-времени ответа и `4xx`/`5xx` с `requestId`; подавляет шум покадровых SSE-событий `/telemetry/stream`), `timeout.interceptor.ts` (глобальный таймаут 15с через `APP_INTERCEPTOR` с `408 Request Timeout`; автоматически пропускает `@Sse()` и `@SkipTimeout()`).
   - `middleware/`: `logging.middleware.ts` (подключён в `AppModule.configure()` для всех маршрутов `'{*path}'`, прокидывает `X-Request-Id`), `csrf-origin.middleware.ts` (строгий JSON `Content-Type` включая `Content-Length: 0`, проверка `Origin`/`Sec-Fetch-Site`, возврат `requestId` и `path` при 415/403).
   - `pipes/`: `zod-validation.pipe.ts` (сквозная валидация через схемы из `@repo/shared-schemas`).
   - `utils/`: `request-id.util.ts` (`resolveCorrelationRequestId` с защитой `X-Request-Id` от CRLF / Log Injection), `log-sanitizer.util.ts` (`sanitizeLogValue`, `normalizeUserAgent` <= 256 символов, redaction учётных данных).
2. **`config/` — Централизованная типизированная конфигурация:**
   - `app.config.ts`: Zod-валидация env-переменных при старте процесса (`PORT`, `WEB_ORIGIN`, `WORKFOLIO_DEMO_MODE`, `JWT_SECRET`, `ADMIN_SECRET_PASSCODE`, `TELEMETRY_MS_HOST/PORT`, `SENTRY_DSN`, а также опциональные ключи интеграций `REDIS_URL`, `S3_*`, `TELEGRAM_BOT_TOKEN`, преобразуемые в булевы флаги `integrations` для `GET /api/capabilities`). В режиме `NODE_ENV === 'production'` (при `WORKFOLIO_DEMO_MODE !== 'true'`) запуск блокируется, если `JWT_SECRET` (`< 32` символов) или `ADMIN_SECRET_PASSCODE` не переопределены.
   - `database.config.ts`: валидация `DATABASE_URL` и `DIRECT_URL` (допускает пустые значения для In-Memory fallback).
3. **`migrations/` — Слой управления миграциями и сидированием БД:**
   - `scripts/seed-data.ts`: единый источник начальных метрик статей (переиспользуется и в `seed.ts`, и в In-Memory fallback `PrismaService`).
   - `scripts/seed.ts`: идемпотентный CLI-скрипт сидирования `ArticleMetrics` в PostgreSQL.
4. **`prisma/` — Доступ к данным (`@Global()` `PrismaModule`, `PrismaService`):**
   - Управляет жизненным циклом соединения с PostgreSQL (`Neon.tech` / локальный Docker Postgres) и автоматическим In-Memory fallback.
5. **`redis/` — Распределённый кэш и Rate Limiting (`@Global()` `RedisModule`, `RedisService`, `RedisThrottlerStorage`):**
   - Оформлен через `ConfigurableModuleBuilder` (`forRoot`, `isGlobal: true`) поверх `ioredis` (fail-fast `enableOfflineQueue: false`, `keepAlive`, `OnModuleDestroy` ➔ `quit()`, TLS `rediss://` guard в `app.config.ts`) и собственного Lua `RedisThrottlerStorage` с автоматическим In-Memory fallback.
6. **`modules/` — Изолированные доменные модули (Domain-Driven NestJS Modules):**
   - `auth/` (`guards/jwt-roles.guard.ts`, `decorators/roles.decorator.ts`, `dto/auth.dto.ts`, `auth.controller.ts`, `auth.service.ts`, `auth.module.ts`): Выпуск и верификация `JWT` в `HttpOnly Cookies`, управление гостевыми сессиями (`VisitorSession`) и `RBAC`.
   - `finops/` (`dto/finops.dto.ts`, `finops.controller.ts`, `finops.service.ts`, `cloud-finops-providers.service.ts`, `finops.types.ts`, `finops.module.ts`): Строго `@Roles(ROLES.ADMIN)` Cloud FinOps Control Plane (`GET /api/admin/finops/:provider`, `20/min`, 15m Redis-кэш для `ok` / 60s negative cache для `degraded`, 0 Redis-команд и 0 сетевых вызовов для неконфигурированных облачных табов, 60s cooldown на ручной refresh, single-flight дедупликация и `3s` таймаут).
   - `knowledge/` (`dto/knowledge.dto.ts`, `knowledge.controller.ts`, `knowledge.service.ts`, `knowledge.module.ts`): Управление метриками статей Базы Знаний — публичное чтение `GET /api/knowledge/metrics`, `GET /api/knowledge/metrics/paginated` (Redis Cache-Aside `60s ± 10%` + `O(1)` versioned invalidation + анти-Cache-Flooding лимит `offset <= 200`), `GET /api/knowledge/trending` (Redis `Sorted Sets` Leaderboard `views + 5×helpful` с DB fallback) и защищённые `@Roles('USER', 'ADMIN')` мутации (`POST /api/knowledge/:slug/view`, `POST /api/knowledge/:slug/helpful` с распределённой дедупликацией `SET NX EX 86400`).
   - `telemetry/` (`dto/telemetry.dto.ts`, `telemetry.controller.ts`, `telemetry.service.ts`, `telemetry.module.ts`): Проксирование событий в микросервис `apps/telemetry-ms` (`:4001`), проверка TCP-доступности для `GET /api/capabilities`, короткий Redis-кэш (`15s ± 10%`) на `GET /api/telemetry/stats`, Cursor-пагинация логов (`GET /api/telemetry/events` с фильтром `eventType`) и раздача реального времени клиентам через `@Sse('/api/telemetry/stream')` с чистым завершением потоков через `takeUntil(this.shutdown$)` в `onModuleDestroy()`.

## 2. Сквозная валидация через `ZodValidationPipe`

- Вместо дублирования классов с `class-validator`, все входящие `Body`, `Query` и `Params` валидируются кастомным `ZodValidationPipe`, который принимает схемы напрямую из `@repo/shared-schemas` (через доменные реэкспорты в `modules/*/dto/`).
- При ошибке валидации возвращается структурированный `400 Bad Request` со списком полей `issues`.

## 3. Стандарты контроллеров и сервисов

- Никакой бизнес-логики в контроллерах или корневом `AppModule`.
- Глобальный префикс API: `/api`, лимит тела запроса `100kb` (`json` и `urlencoded`), активирован `app.enableShutdownHooks()`.
- Включен `cookie-parser`, `LoggingInterceptor`, `LoggingMiddleware` и строгий `CORS` с `credentials: true` и `exposedHeaders: ['X-Request-Id']`, разрешающий обмен `HttpOnly` куками с `apps/web`.
- Все исключения проходят через `SentryExceptionFilter` (с возвратом `requestId` и интеграцией в `Sentry`).
- **Никаких magic strings и самописных валидаторов:** роли бери строго из `ROLES` (`@repo/shared-schemas`), ключи Redis — из `src/redis/redis-keys.ts`, а внутренние проверки форматов (UUID, URL) делегируй `Zod v4` (`isValidUuid(unknown)`) вместо дублируемых регулярок.
- **Параллельный IO:** независимые вызовы к Redis / PostgreSQL (например, инвалидация версии кэша + `ZINCRBY`, либо отзыв ключей + апдейт БД) объединяй через `Promise.all(...)`, чтобы не удваивать сетевую задержку до облачных сервисов (Upstash / Neon).
- **Free-Tier Redis FinOps Guardrail (`@SkipThrottle()` на healthcheck):** инфраструктурные liveness/health эндпоинты (`GET /api/health` в `AppController`) **ОБЯЗАНЫ** иметь `@SkipThrottle()` и выполнять **0 SQL + 0 Redis команд** — облачные оркестраторы (Render Health Check каждые 5с, Docker/K8s probes, `cron-job.org`) без `@SkipThrottle()` сжигают `~1.6M` Redis Lua-команд/мес, мгновенно исчерпывая `500k` квоту Upstash Free. Аналогично, `THROTTLER_LUA_SCRIPT` не должен вызывать `PTTL blockKey`, если `blockDurationMs == 0`.
- **Defense-in-Depth Secret Scrubbing:** при добавлении новых кук, токенов, заголовков вебхуков или `*_URL` секретов обязательно обновлять `apps/api/src/instrument.ts` (`sanitizeSentryEvent`), `src/__tests__/instrument.spec.ts` и чек-лист `Global Sensitive Fields` в `.agents/architecture/observability.md`.

## 4. Тестирование (`Vitest` + `unplugin-swc` + `Supertest`)

- Colocated unit-тесты лежат в `src/**/__tests__/*.spec.ts` (`__tests__/{app.controller,instrument}.spec.ts`, `common/interceptors/__tests__/logging.interceptor.spec.ts`, `common/middleware/__tests__/csrf-origin.middleware.spec.ts`, `common/utils/__tests__/request-id.util.spec.ts`, `config/__tests__/app.config.spec.ts`, `prisma/__tests__/prisma.service.spec.ts`, `redis/__tests__/redis-throttler.storage.spec.ts`, `modules/auth/__tests__/{auth.service,auth.controller,jwt-roles.guard}.spec.ts`, `modules/finops/__tests__/finops.service.spec.ts`), HTTP E2E через общий `configureApp` — в `test/auth-and-observability.e2e-spec.ts`, а интеграционный контур против живых PostgreSQL + Redis — в `test/postgres-redis.integration-spec.ts` (`pnpm --filter @repo/api test:integration`).
- Правила компиляции ESM + `emitDecoratorMetadata` через `unplugin-swc` и `vitest.base.ts` (включая `SWC_NATIVE_BINDING_CACHE`) описаны в `.agents/testing/testing-strategy.md`.
