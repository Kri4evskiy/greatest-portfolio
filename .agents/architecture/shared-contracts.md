# 📦 Общие контракты и Zod-схемы (`packages/shared-schemas`)

Этот документ регламентирует работу с пакетом `@repo/shared-schemas` (`packages/shared-schemas`), который является **единым источником истины (Single Source of Truth)** для валидации и типов между `apps/web` (Next.js) и `apps/api` / `apps/telemetry-ms` (NestJS).

## 🎯 Архитектурные правила

1. **Запрет на дублирование типов:** Никогда не создавай ручные интерфейсы DTO на фронтенде или бэкенде, если эти данные пересекают границу сети (HTTP / SSE / Microservice).
2. **Схема первична, тип вторичен:** Сначала описывается `Zod`-схема, затем из неё выводится тип через `z.infer<typeof Schema>`.
3. **Zero Runtime Dependencies (кроме `zod`):** В `packages/shared-schemas` не должно быть зависимостей от React, Next.js, NestJS или Prisma.

## 🧱 Обязательные схемы пакета

### 1. Роли и RBAC (`roles.schema.ts`)

- `RoleEnum = z.enum(['GUEST', 'USER', 'ADMIN'])`
- `VisitorRoleType = z.enum(['TEAM_LEAD', 'RECRUITER', 'DEVELOPER', 'FOUNDER', 'OTHER'])`

### 2. Контракты аутентификации и профиля (`auth.schema.ts`)

- `RegisterSchema`, `LoginSchema`, `VerifyEmailSchema`, `ResendVerificationSchema`, `ForgotPasswordSchema`, `ResetPasswordSchema`:
  - `email`: `NormalizedEmailSchema` (`trim().toLowerCase().max(254)` + `z.email()`).
  - `password` / `newPassword`: `PasswordSchema` (`min(5).max(128)`), `code`: `OtpCodeSchema` (`/^\d{6}$/`).
  - `onboarding`: опциональный `OnboardingSyncInputSchema` для бесшовного `pre_signup_merge`.
- `SessionProfileSchema`:
  - `id`: `z.uuid().nullable()`
  - `displayName`: `z.string().nullable()`
  - `role`: `RoleEnum` (`GUEST` | `USER` | `ADMIN`)
  - `expiresAt`: `z.iso.datetime().nullable()`

### 3. Метаданные Базы Знаний (`knowledge.schema.ts`)

- `KnowledgeCategoryEnum = z.enum(['this-project', 'react', 'nextjs', 'typescript', 'nestjs', 'nestjs-prisma', 'architecture-devops', 'databases-sql', 'testing', 'system-design', 'others'])`
- `getKnowledgeCategoryLabel(category, locale)` и `formatKnowledgeSegmentLabel(segment, locale)` — локализованные названия корневых разделов и вложенных подпапок любой глубины.
- `ArticleMetaSchema`:
  - `slug`: `z.string().min(1)`
  - `category`: `KnowledgeCategoryEnum`
  - `viewsCount`: `z.number().int().nonnegative()`
  - `helpfulCount`: `z.number().int().nonnegative()`
  - `updatedAt`: `z.iso.datetime()`
- `KnowledgeSearchItemSchema` и `KnowledgeSearchPayloadSchema` — единый контракт ответа `/search-index/[locale]` и клиентского `Cmd+K` (`items`, `topTags`, без дублирования локальных Zod-схем в `apps/web`).

### 4. События телеметрии и SSE (`telemetry.schema.ts`)

- `TelemetryEventTypeEnum = z.enum(['GUEST_PASS_ISSUED', 'ARTICLE_VIEWED', 'ARTICLE_HELPFUL', 'SYSTEM_HEARTBEAT'])`
- `TelemetryEventSchema`:
  - `id`: `z.uuid()`
  - `type`: `TelemetryEventTypeEnum`
  - `message`: `z.string()`
  - `actorName`: `z.string().optional()`
  - `actorRole`: `VisitorRoleType.optional()`
  - `slug`: `z.string().optional()`
  - `timestamp`: `z.iso.datetime()`

### 5. Матрица технологий и ADR (`tech-radar.schema.ts`)

- `TechCategoryEnum = z.enum(['Frontend', 'Backend', 'Database & Storage', 'DevOps & DX', 'Architecture'])`
- `TechRadarItemSchema`:
  - `id`: `z.string()`
  - `name`: `z.string()`
  - `category`: `TechCategoryEnum`
  - `experienceYears`: `z.number()`
  - `level`: `z.enum(['Core', 'Production', 'Experimental'])`
  - `adrWhy`: `z.string()`
  - `adrWhere`: `z.string()`
  - `adrHow`: `z.string()`

### 6. Мультиязычность и локали (`locale.schema.ts`)

- `SupportedLocaleEnum = z.enum(['en', 'uk', 'ru'])`
- `DEFAULT_LOCALE = 'en'`
- `LOCALE_METADATA`: словарь кодов, коротких меток (`EN`, `UA`, `RU`), нативных названий языков, тегов для `Intl` (`intlLocale`: `'en-US' | 'uk-UA' | 'ru-RU'`), OpenGraph-локалей (`ogLocale`: `'en_US' | 'uk_UA' | 'ru_RU'`) и URL-префиксов (`urlPrefix`: `'' | '/ua' | '/ru'`).

### 7. Контракты Offset и Cursor пагинации (`pagination.schema.ts`, `knowledge.schema.ts`, `telemetry.schema.ts`)

- `OffsetPaginationQuerySchema` (`limit`, `offset`), `PaginatedArticleMetricsQuerySchema` (`limit`, `offset`, `category`, `sortBy: 'viewsCount' | 'helpfulCount'`) и фабрика `createOffsetPaginatedResponseSchema(ItemSchema)` (используется в `PaginatedArticleMetricsResponseSchema` для `GET /api/knowledge/metrics/paginated`).
- `CursorPaginationQuerySchema` (`limit`, `cursor`), `SystemEventsQuerySchema` (`limit`, `cursor`, `eventType`), `TelemetryStatsResponseSchema` и фабрика `createCursorPaginatedResponseSchema(ItemSchema)` (используется в `PaginatedSystemEventsResponseSchema` для `GET /api/telemetry/events`).

### 8. Возможности системы, общие роуты и реестр событий аналитики (`capabilities.schema.ts`, `api-routes.ts`, `analytics-events.ts`)

- `SystemCapabilitiesSchema` (`status: 'ok'`, `mode: 'demo' | 'development' | 'production'`, `persistence: 'postgresql' | 'in-memory-fallback'`, `rateLimiter: 'redis' | 'in-memory'`, `telemetryMode: 'tcp-microservice' | 'in-process-fallback'`, `telemetryTcpConnected: boolean`, `integrations: { redisCache, s3ObjectStorage, telegramBotAuth, sentryObservability, posthogAnalytics }`, `timestamp: z.iso.datetime()`).
- `API_ENDPOINTS`, типы `ApiEndpointPath` / `EndpointPathParams` и универсальный резолвер `resolveEndpoint(template, pathParams)` — единый реестр клиентских `/api/*` путей (включая параметризованные шаблоны вроде `/api/knowledge/:slug/view`), потребляемый Axios-клиентом `apiClient` (`apps/web/src/shared/lib/api-client.ts`).
- `CLIENT_ANALYTICS_EVENTS`, `SERVER_ANALYTICS_EVENTS`, `ANALYTICS_EVENTS` и `POSTHOG_WEBHOOK_MATCHED_EVENTS` (`analytics-events.ts`) — единый типизированный реестр событий PostHog для фронтенда и бэкенда без magic strings (проверяется на непересечение клиентских/серверных событий и `snake_case` в `contracts.test.ts`).
- `EXPLORATION_STEPS`, `EXPLORATION_MILESTONES`, `ExplorationMilestoneSchema`, `ExplorationProgressSchema` (`exploration.schema.ts`) — единый типизированный контракт шагов онбординга/исследования системы с ISO-таймстемпами (`startedAt`, `completedAt`, `steps[step]: ISO | null`), хелперами `markExplorationStep`, `isOnboardingCompleted` и `getTimeToCompleteMs` (нулевые magic strings между `apps/web` и будущим Prisma-модулем пользователей в `apps/api`).
- `ADMIN_FINOPS_PROVIDERS`, `AdminFinopsTabResponseSchema`, `AdminFinopsQuerySchema` (`finops.schema.ts`) — единый контракт вкладок Admin Cloud FinOps Control Plane (`redis`, `postgres`, `render`, `vercel`, `sentry`, `posthog`).

### 8.5. Общий санитайзер логов (`log-sanitizer.util.ts`)

- `sanitizeLogValue(value: string, maxLength = 300): string` — единая чистая функция защиты от Log Forging (удаляет ANSI escape-последовательности, `CR/LF` и ASCII control chars, обрезает строку по `maxLength`), переиспользуемая одновременно в `apps/api` и `apps/telemetry-ms`.

### 9. Тестирование контрактов (`src/__tests__/`)

- Регрессионные unit-тесты на `Vitest` (`api-routes.test.ts`, `contracts.test.ts` и `log-sanitizer.util.spec.ts`) покрывают `resolveEndpoint`, `sanitizeLogValue`, валидацию `SystemCapabilitiesSchema`, `PaginatedArticleMetricsQuerySchema` (defaults & bounds), `SystemEventsQuerySchema` и целостность 16 локализованных ADR в `tech-radar.schema.ts` (см. `.agents/testing/testing-strategy.md`).
