# 📡 Наблюдаемость и алерты (`Sentry v11`, `PostHog EU`, `Telegram Admin Ops`)

Этот документ фиксирует архитектурные инварианты, границы безопасности и переменные окружения стека Production Observability в монорепозитории (`$0/мес`, EU Cloud).

> **Политика локальной разработки (Quota-Safe Default):** все три внешние интеграции по умолчанию **выключены** в `development` (`NEXT_PUBLIC_SENTRY_ENABLE_IN_DEV=false`, `SENTRY_ENABLE_IN_DEV=false`, `NEXT_PUBLIC_POSTHOG_ENABLE_IN_DEV=false`, `POSTHOG_ENABLE_IN_DEV=false`) и безопасно работают в режиме graceful no-op без ключей, чтобы `pnpm run dev` и `docker compose up` никогда не расходовали бесплатные квоты. В `GET /api/capabilities` флаги `sentryObservability` и `posthogAnalytics` отражают **реальный активный статус** (`sentryEnabled` / `posthogEnabled`).

---

## 1. Sentry v11 Full-Stack (`@sentry/nextjs@11.26.x` + `@sentry/nestjs@11.26.x`)

Одна бесплатная EU-организация **Sentry Developer** (`kri4evskiy`) обслуживает два проекта: `workfolio-web` и `workfolio-api` (hard-cap `5 000` ошибок/мес, `5M` spans/мес, без привязанной карты).

### Frontend (`apps/web`)

- **Точки входа и конфиги:**
  - `apps/web/src/instrumentation.ts` (`register()` + `onRequestError = Sentry.captureRequestError`)
  - `apps/web/src/instrumentation-client.ts` (`tunnel: '/monitoring'`, `tracesSampler: sampleWebSentryTrace`, `beforeSend` с `sanitizeWebSentryEvent` + `posthog.get_session_replay_url({ withTimestamp: true })`)
  - `apps/web/src/shared/config/sentry/{sentry.config.ts,sentry.server.config.ts,sentry.edge.config.ts}` (единые `resolveSentryEnvironment()` с разделением Vercel `preview`/`production`, `sampleWebSentryTrace()` с `0` на `/monitoring`, `/ingest`, `/api/health`, `/api/telemetry/stream`, и `sanitizeWebSentryEvent()` на Browser, SSR и Edge; в `sentry.server.config.ts` подключён `Sentry.serveTunnelIntegration()`)
- **Same-Origin Туннель и ловушки Next.js 16 + Vercel:**
  - `apps/web/src/app/monitoring/route.ts` (`export { POST } from '@sentry/nextjs/tunnel'`) — основной скрытный путь для браузера (обходит AdBlockers и сохраняет строгий `connect-src 'self'` в `config/security-headers.config.ts`).
  - `apps/web/src/app/sentry-tunnel/route.ts` (`export { POST } from '@sentry/nextjs/tunnel'`) — **обязательный типизированный файл**, предотвращающий автогенерацию нетипизированного `route.js` на Vercel (`VERCEL=1`), который ломает строгий `TypeScript 7` (`TS7016`).
  - **Инвариант `src/proxy.ts`:** оба пути (`monitoring` и `sentry-tunnel`) обязаны быть исключены в `config.matcher`.
- **Сборка и бандл (`apps/web/next.config.ts`):**
  - `withSentryConfig` импортируется из **`@sentry/nextjs/config`** (v11 subpath).
  - `sourcemaps: { upload: Boolean(SENTRY_AUTH_TOKEN), delete: true }` — карты загружаются на билде Vercel (`SENTRY_AUTH_TOKEN` хранится **только** в Vercel Production Env) и сразу удаляются из `.next/static`.
  - `Sentry.replayIntegration()` намеренно **не используется** (`bundleSizeOptimizations` вырезает replay-воркеры, экономя ~30 KB gzip; видеозаписи идут из PostHog `5 000`/мес).
- **Важно про Sentry v11:** опция `sendDefaultPii` удалена из `BrowserOptions`/`NodeOptions`; приватность обеспечивается через `beforeSend` и настройки организации Sentry (**Data Scrubber**, **Prevent Storing of IP Addresses**, **Global Sensitive Fields**).

### Backend (`apps/api`, NestJS 12 ESM)

- **Ранний ESM-предзагрузчик (`apps/api/src/instrument.ts`):**
  - Импортируется первой строкой `apps/api/src/main.ts`, а в `apps/api/package.json` и `docker/api.Dockerfile` процесс стартует через **`node --import ./apps/api/dist/instrument.js apps/api/dist/main.js`**, чтобы OpenTelemetry-хуки патчили Express и Prisma до их загрузки. Прокидывает `release` (`SENTRY_RELEASE || RENDER_GIT_COMMIT`) и `tracesSampler: sampleApiSentryTrace` (возвращает `0` для `/api/health` и SSE `/api/telemetry/stream`, уважая `parentSampled`).
  - `SentryModule.forRoot()` в `apps/api/src/app.module.ts` импортируется из **`@sentry/nestjs/setup`**.
  - `sanitizeSentryEvent` в `beforeSend` вырезает `cookies`, чувствительные заголовки (`cookie`, `authorization`, `x-telegram-bot-api-secret-token`, `sentry-hook-signature`, `x-posthog-webhook-secret`), секретные ключи тела без учёта регистра (`adminPasscode`, `passcode`, `password`, `token`, `apiKey`, `refreshToken`, `refreshTokenHash`, `secret`, `redisUrl`, `databaseUrl`, `upstashApiKey`, `neonApiKey`, `renderApiKey`, `vercelApiToken`, `sentryFinopsToken`, `posthogPersonalApiKey`), а также прогоняет `redactSensitiveErrorText()` (URL-креды `REDIS_URL`/`DATABASE_URL` + `Bearer`/`Basic` токены) по `event.message`, `event.exception.values[*].value`, `event.breadcrumbs[*].message` и строковым полям `request.data`.
- **Строго `5xx` в `SentryExceptionFilter` (`apps/api/src/common/filters/sentry-exception.filter.ts`):**
  - **ЗАПРЕЩЕНО** вешать голый `@SentryExceptionCaptured()` на глобальный `@Catch()` — клиентские `4xx` (`400`/`401`/`403`/`404`/`429`) не отправляются в Sentry (экономия квоты).
  - Для `status >= 500` крепятся `requestId`, `http.status_code`, `path`, `method` и `request.sessionProfile` (поле `RequestWithSession`, не `request.user`); сохраняется guard `if (response.headersSent) return` для активных SSE-потоков.
  - HTTP `429` репортится в `PostHogService.captureAnonymous('rate_limit_triggered')` через развязанный интерфейс `RateLimitEventReporter`.
- **Graceful Shutdown:** `ObservabilityModule` (`apps/api/src/common/observability/observability.module.ts`) вызывает `await Sentry.close(2000)` в `onApplicationShutdown()`; фатальные ошибки старта также сбрасываются через `Sentry.close(2000)` в `main.ts`.

---

## 2. PostHog EU Full-Stack (`posthog-js` + `posthog-node`)

EU Cloud (`https://eu.posthog.com` / `https://eu.i.posthog.com`, hard-cap `1 000 000` событий/мес и `5 000` записей Session Replay/мес).

### Frontend (`apps/web`)

- **Same-Origin Reverse Proxy `/ingest` (`apps/web/next.config.ts`):**
  - Rewrites: `/ingest/static/:path*` ➔ `https://eu-assets.i.posthog.com/static/:path*` и `/ingest/:path*` ➔ `https://eu.i.posthog.com/:path*`.
  - **КРИТИЧЕСКИЙ ИНВАРИАНТ:** в `next.config.ts` обязан быть включён **`skipTrailingSlashRedirect: true`**, иначе Next.js вернёт `308` на POST-батчи `/ingest/e/` и `/ingest/s/`.
  - Путь `ingest` обязан быть исключён в `apps/web/src/proxy.ts` (`config.matcher`).
- **Конфиг и провайдер (`shared/config/posthog/posthog.config.ts`, `shared/providers/posthog-provider.tsx`):**
  - `api_host: '/ingest'`, `ui_host: 'https://eu.posthog.com'`, `person_profiles: 'identified_only'`, `capture_pageview: false` (ручной `<PostHogPageView />` под `<Suspense>`), `capture_pageleave: true`, `capture_dead_clicks: true`, `session_recording: { maskAllInputs: true }`, `before_send` URL-редакция (`shared/lib/url-redaction.ts`).
  - Глобальные **Super Properties** (`posthog.register(...)`): `locale`, `theme`, `palette` (в `PostHogProvider`) и `auth_state` (`guest` / `user` / `admin` в `ObservabilityIdentityBridge`), позволяющие резать воронки по языку и статусу сессии с 0 доп. событий.
  - `apps/web/src/shared/lib/analytics.ts` (`trackEvent`) проксирует события в `posthog.capture(...)` с graceful no-op.
- **Идентификация и очистка сессий (`apps/web/src/features/auth/observability-identity-bridge.tsx`):**
  - При `profile.id && profile.role !== 'GUEST'` вызывает `posthog.identify(profile.id, ...)` + `Sentry.setUser(...)` + теги `role`/`visitorType`, дедуплицируя повторные рефетчи TanStack Query.
  - При `logout` **или** протухании 1-дневной куки `kb_access_token` на свежей вкладке (`posthog.get_distinct_id() !== posthog.get_property('$device_id')`) вызывает `posthog.reset()`, `Sentry.setUser(null)` и очищает теги Sentry, **не** сбрасывая действительно анонимного нового посетителя.

### Backend (`apps/api`, `apps/api/src/common/observability/posthog.service.ts`)

- `PostHogService implements OnModuleDestroy`: конструктор **без аргументов** (NestJS DI safety; для unit-тестов — `PostHogService.createWithClient()`), батчинг `flushAt: 20` / `flushInterval: 10_000`, гарантированный `await this.client.shutdown()` при `SIGTERM`.
- **Чёткое разделение событий (единый реестр `packages/shared-schemas/src/analytics-events.ts`, без magic strings!):**
  - Фронт (`CLIENT_ANALYTICS_EVENTS` ➔ `posthog-js`): `auth_modal_opened`, `auth_sign_up_submitted`, `auth_login_submitted` (password + Google/GitHub OAuth), `auth_password_reset_requested`, `adr_popover_inspected`, `article_read`, `article_helpful_clicked`, `command_palette_article_selected`, `cv_pdf_downloaded`, `external_contact_clicked`, `onboarding_milestone_reached`, `language_switched`, `theme_toggled`, `palette_changed` (+ SPA `$pageview`, `$pageleave`, Dead Clicks, Session Replays).
  - Бэк (`SERVER_ANALYTICS_EVENTS` ➔ `posthog-node`): `user_registered`, `user_email_verified`, `email_verification_resent`, `user_login_succeeded`, `user_login_failed`, `admin_login_succeeded`, `user_logged_out`, `password_reset_requested`, `password_reset_completed`, `all_sessions_revoked`, `onboarding_completed`, `refresh_token_reuse_detected`, `article_helpful_recorded`, `rate_limit_triggered`.
  - **Правило:** никогда не писать названия событий строками напрямую в `trackEvent()` или `PostHogService` — всегда импортировать из `@repo/shared-schemas` (`CLIENT_ANALYTICS_EVENTS` / `SERVER_ANALYTICS_EVENTS`).
- Серверные события авторизованного пользователя используют тот же `distinctId = profile.id` (автоматическая склейка в `People ➔ Persons`); анонимные security-события всегда идут с `$process_person_profile: false`.

---

## 3. Telegram Admin Ops & Signed Webhooks (`apps/api`)

- **`TelegramNotifierService` (`apps/api/src/common/observability/telegram-notifier.service.ts`):**
  - Zero-dependency `fetch` на Telegram Bot API `sendMessage` с `AbortSignal.timeout(5_000)` и безопасным экранированием HTML (`escapeTelegramHtml`).
  - Роутинг по топикам супергруппы через `message_thread_id`: `errors` (`#errors` — Sentry 5xx), `visitors` (`#visitors` — тихие `silent: true` / `disable_notification: true` бизнес-сигналы: `New Verified Account` для `email`/`google`/`github`, `cv_pdf_downloaded`), `alerts` (`#alerts` — строго критичные security-инциденты вроде `REFRESH_TOKEN_REUSE_DETECTED`). Микро-события (`Article Marked Helpful`, `rate_limit_triggered`) не шлются в реальном времени в Telegram, чтобы не засорять чат, и анализируются в воронках PostHog.
  - Bounded in-memory cooldown map (макс. `500` ключей, защита от спама одинаковыми событиями) и проверка `https:` для inline-кнопок.
  - Конструктор без аргументов (для тестов — `TelegramNotifierService.createForTesting()`).
- **`WebhooksModule` (`apps/api/src/modules/webhooks/*`):**
  - В `apps/api/src/main.ts` включён **`rawBody: true`** в `NestFactory.create(...)` (прокинут как `rawBody?: Buffer` на `RequestWithSession`).
  - **`POST /api/webhooks/sentry`** (`30/min`): fail-closed проверка `Sentry-Hook-Signature` (`HMAC-SHA256` по `req.rawBody` + `crypto.timingSafeEqual`), allowlist ссылок `*.sentry.io`, форвард в `#errors` (cooldown `60s`), усечение динамических полей до `escapeTelegramHtml` против разрыва HTML-тегов.
  - **`POST /api/webhooks/posthog`** (`30/min`): fail-closed проверка `X-PostHog-Webhook-Secret` (`SHA-256` + `crypto.timingSafeEqual`), allowlist ссылок `*.posthog.com`, форвард `cv_pdf_downloaded` в `#visitors` с `silent: true` (прочие события — в `#alerts`, cooldown `30s`).

---

## 4. Admin-Only UI Guard (`/system-status`)

- **`AdminDiagnosticsCard` (`apps/web/src/features/telemetry-stream/ui/admin-diagnostics-card.tsx`):**
  - Декорирована `data-ph-no-capture="true"` (админские метрики никогда не попадают в Session Replay).
  - `useAdminDiagnostics(isAdmin)` передаёт **`enabled: isAdmin`** в `TanStack Query` — для `GUEST`/`USER` вообще не уходит ни одного `403`-запроса.
  - Кнопка `Unlock Admin Mode` передаёт `APP_ROUTES.systemStatus` в `openAuthModal(...)`, и `AuthModal` оставляет пользователя на `/system-status` после входа (без редиректа в `/knowledge-base`).
  - **Гигиена поверхности атаки:** искусственные эндпоинты/кнопки генерации 500 ошибок в продакшене не оставляются.

---

## 5. Переменные окружения Production (Vercel vs Render)

| Платформа               | Переменные окружения                                                                                                                                                                                                                                                                                                                                                                                                                             | Назначение                                                                                      |
| :---------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| **Vercel (`apps/web`)** | `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` (🔒 Secret), `NEXT_PUBLIC_POSTHOG_KEY`                                                                                                                                                                                                                                                                                                                             | Browser/SSR Sentry v11 + загрузка/удаление source maps + PostHog EU `/ingest`                   |
| **Render (`apps/api`)** | `SENTRY_DSN`, `SENTRY_WEBHOOK_SECRET`, `POSTHOG_API_KEY`, `POSTHOG_HOST=https://eu.i.posthog.com`, `POSTHOG_WEBHOOK_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`, `TELEGRAM_ERRORS_THREAD_ID`, `TELEGRAM_VISITORS_THREAD_ID`, `TELEGRAM_ALERTS_THREAD_ID` (+ опциональные Read-Only ключи Admin FinOps: `SENTRY_FINOPS_TOKEN`, `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`, `NEON_*`, `RENDER_API_KEY`, `VERCEL_*`, `UPSTASH_*`) | Backend Sentry v11 + `posthog-node` + Telegram Ops топики + верификация вебхуков + Admin FinOps |

---

## 6. Чек-лист синхронизации облачных настроек (Security & Event Hygiene)

При добавлении нового вебхука, секретного заголовка/поля или важного аналитического события **обязательно** проверить синхронизацию:

1. **Sentry Scrubbing (двойная защита — Defense-in-Depth) — ОБЯЗАТЕЛЬНОЕ ПРАВИЛО ДЛЯ AI-АГЕНТОВ:**
   - **Инвариант на каждую новую фичу:** при добавлении новой `HttpOnly` куки, auth/refresh-токена, секретного заголовка вебхука или env-переменной со строкой подключения (`*_URL`, `*_SECRET`, `*_TOKEN`) агент **ОБЯЗАН**:
     1. Добавить поле/заголовок в `SENSITIVE_HEADERS` / `SENSITIVE_BODY_KEYS` в `apps/api/src/instrument.ts` (и убедиться, что `redactEmbeddedUrlCredentials` покрывает новый формат URL),
     2. Добавить/обновить unit-тест в `apps/api/src/__tests__/instrument.spec.ts`,
     3. Явно сообщить пользователю, какую строку дописать в **Sentry UI ➔ Settings ➔ Security & Privacy ➔ Scrubbing Configuration ➔ Global Sensitive Fields**.
   - Актуальный список **Global Sensitive Fields** в Sentry UI (**строго по 1 полю на строку**, без запятых!):
     `adminPasscode`, `kb_access_token`, `kb_refresh_token`, `refreshToken`, `REDIS_URL`, `DATABASE_URL`, `x-posthog-webhook-secret`, `sentry-hook-signature`, `x-telegram-bot-api-secret-token`.
   - В Sentry UI: `workfolio-web ➔ General ➔ Allowed Domains = https://greatest-workfolio.vercel.app`, `Spike Protection = ON`, `Inbound Filters = ON`, карта не привязана (`$0` hard-cap).
2. **PostHog Events & Webhook Matchers:**
   - В коде: добавлять любое новое событие строго в `packages/shared-schemas/src/analytics-events.ts` (`CLIENT_ANALYTICS_EVENTS` или `SERVER_ANALYTICS_EVENTS`).
   - В PostHog UI (**Data Pipelines ➔ Destinations ➔ HTTP Webhook**): матчить **только** события из `POSTHOG_WEBHOOK_MATCHED_EVENTS` (`cv_pdf_downloaded`) — не добавлять шумные бот-события (`rate_limit_triggered`) и события, которые `apps/api` уже шлёт в Telegram напрямую (`user_email_verified`, `refresh_token_reuse_detected`), чтобы избежать спама и дублей.
   - В PostHog UI: `Filter out internal and test users` (`Person properties ➔ role ≠ ADMIN` + `Event properties ➔ $host does not contain localhost`), Replay (`Minimum session duration: 5–10s`, `Capture network headers/body: OFF`, `Canvas: OFF`), карта не привязана (`$0` hard-cap).

> Связанные публичные плейбуки Базы Знаний (`EN / RU / UK`): `apps/web/content/this-project/observability/sentry-modern-ui-and-fullstack-tracing.*.mdx` и `posthog-modern-ui-identification-and-replays.*.mdx`.
