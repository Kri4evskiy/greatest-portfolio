# 🔐 Фронтенд Security: Edge Proxy, Privacy-First `AuthModal` и Zero-Flicker Auth UX (`apps/web`)

Этот документ описывает защиту маршрутов в `apps/web`, работу `AuthModal`, выделенных `/auth/*` страниц и строгую изоляцию локального Dev/Demo режима от продакшена.

## 1. Защита роутов на уровне Next.js Edge Proxy (`src/proxy.ts`)

- Edge Proxy (`apps/web/src/proxy.ts`) перехватывает все запросы к `/knowledge-base*` и `/system-status*` (`isProtectedRoutePath`). Публичными остаются строго `/`, `/architecture`, `/cv` (SEO-индексируемые) и `/auth/verify-email`, `/auth/reset-password` (публичные, но с `robots: { index: false, follow: false }`).
- **Правило `matcher` в `src/proxy.ts`:** явно исключает API/прокси/метаданные без расширения (`api`, `monitoring`, `sentry-tunnel`, `ingest`, `search-index`, `icon`, `apple-icon`, `*opengraph-image*`) и allowlist расширений статических файлов (вместо `.*\\..*`, чтобы слаги статей с точками не обходили Edge Auth).
- Проверяет криптоподпись `kb_access_token` (`15m` `HttpOnly` HS256 JWT) нативно через **Web Crypto API** (`shared/lib/edge-jwt.ts`), валидируя `alg`, `sub`, `sid`, `role`, `exp`, `nbf`. В `production` без `WORKFOLIO_DEMO_MODE=true` `resolveEdgeJwtSecretStrict()` работает **fail-closed**.
- Если `kb_access_token` отсутствует или истёк:
  - **Gold-Standard Silent Refresh Bounce (есть `kb_has_refresh=1`):** редирект на `/?refresh=access&redirect=...`, где `AuthModalLoader` тихо вызывает `refreshSessionSingleFlight()` (`POST /api/auth/refresh`), обновляет `15m` куку и бесшовно возвращает пользователя на целевой URL без открытия модалки.
  - **Новый гость (без `kb_has_refresh`):** редирект на `/?unlock=access&redirect=...`, открывающий ленивую модалку `AuthModal`.
- **Single-Flight `401` и Межвкладочная Синхронизация (`api-client.ts` + `auth-refresh-coordinator.ts` + `AuthCrossTabSyncBridge`):**
  - Очередь single-flight `401` поверх `navigator.locks` + 5s `last_refreshed_at` coalescing исключает ложный Refresh Token Reuse при пробуждении нескольких вкладок.
  - Проактивный refresh `15m` access-токена каждые `12m` (и при возврате на вкладку спустя `>= 10m`).

## 2. Privacy-First `AuthModal` и Dedicated Auth Pages (`features/auth/`)

- **Минималистичная модалка (`features/auth/auth-modal.tsx`, `data-ph-no-capture="true"`):**
  - Сегментированный переключатель **Sign In / Sign Up**, экраны **Verify Email** (6-значный monospace OTP + 60s resend cooldown) и **Forgot Password**.
  - **Privacy & Zero-Spam Notice** отображается строго на вкладке **Sign Up** (только email, ноль маркетинговых писем, строго технические `HttpOnly` JWT cookies).
  - **Zero-CLS 4-сегментный `PasswordStrengthMeter`** (`features/auth/ui/password-strength-meter.tsx`): оценивает 5 критериев (длина `>= 8`, `a-z`, `A-Z`, `0-9`, спецсимвол) + анти-повтор (`1AaAaAaAaAaA`), не блокирует отправку (минимум `5` символов по `PasswordSchema`), всегда рендерит 4 плашки + фиксированную строку статуса `h-4` без скачков вёрстки.
  - **Enterprise Form Reset:** при переключении вкладок внутри открытой модалки `email` переносится, а пароли очищаются; при закрытии модалки полностью сбрасываются все формы, ошибки и флаги `showPassword`.
  - **Capability-Gated Social OAuth (`SocialAuthDivider`):** кнопки `Google` и `GitHub` активируются динамически на основании `capabilities.oauthProviders.{google,github}` (full-document переход на `/api/auth/oauth/{google,github}?redirect=...&locale=...`), а callback-ошибки `?authError=...` автоматически открывают `AuthModal` через `AuthModalLoader` с локализованным alert-баннером; при отключённом провайдере сохраняется disabled-состояние. Проп `socialAuthSlot` остаётся для тестовых/будущих расширений (`Telegram`).
- **Выделенные `noindex`-маршруты (`/auth/verify-email`, `/auth/reset-password`):**
  - Немедленно вычищают `?token=` из адресной строки через `window.history.replaceState({}, '', window.location.pathname)` до отправки запроса (защита от утечки в `Referer` и историю браузера).
  - Оба роута используют `data-ph-no-capture="true"` и единый паттерн `NextIntlClientProvider locale={resolvedLocale}`.
- **Zero-Flicker Atomic Logout (`workfolio-header.tsx` + `useLogoutMutation`):**
  - При выходе с защищённой страницы (`/knowledge-base*` или `/system-status*`) `logoutSession({ skipCacheUpdate: true })` отзывает cookies на сервере без перерисовки уходящей страницы в `GUEST`, затем `window.location.replace(localizedHomePath)` загружает главную сразу в чистом `GUEST`-состоянии и сбрасывает in-memory кэши (OWASP Session Termination).
  - Внутри `/knowledge-base*` нет рудиментарных замков и гостевых callout-ов — доступ полностью гарантируется Edge Proxy.

## 3. Строгая изоляция Local Dev / Demo UI от Production

- Блок быстрого заполнения локальных аккаунтов (`demo@workfolio.dev`, `admin@workfolio.dev`) в `AuthModal` рендерится **исключительно** когда `GET /api/capabilities` возвращает `mode === 'development' || 'demo'` и полностью отсутствует в `production`.
- В `AdminDiagnosticsCard` (`/system-status`) внешние ссылки на прод-дашборды `Sentry` и `PostHog` показываются **строго в `mode === 'production'`** (в `development` / `demo` скрыты).
- `ObservabilityIdentityBridge` идентифицирует пользователя в PostHog/Sentry строго по `profile.id` (UUID) и короткому `displayName` — `email` PII никогда не покидает бэкенд.
