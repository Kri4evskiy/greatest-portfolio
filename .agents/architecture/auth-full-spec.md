# 🔐 Full Production Auth & Onboarding Architecture (`Email + Password`, Strict Verification, Multi-Device Sessions)

Этот документ — единая сквозная спецификация подсистемы аутентификации, почтовых уведомлений (`MailModule`), сессий и онбординга по всему монорепозиторию (`@repo/shared-schemas` + `apps/api` + `apps/web`).

---

## 1. Модель данных (`Prisma 7` + `Neon PostgreSQL 18`)

- **`User` (единая модель для `USER` и `ADMIN`):**
  - `id` (`uuid`), `email` (`@unique`, строго `trim().toLowerCase()`), `passwordHash` (`scrypt$16384$8$1$<saltHex>$<hashHex>`), `firstName` (`String?`, опционально — при регистрации просим только `email` + `password`), `lastName` (`String?`), `role` (`USER` | `ADMIN`).
  - Безопасность и активность: `emailVerifiedAt` (`DateTime?`), `passwordChangedAt` (`DateTime?`), `lastLoginAt` (`DateTime?`, проиндексировано `@@index([lastLoginAt])` под будущую очистку неактивных `USER` > 6 мес без затрагивания `ADMIN`). **Инвариант:** при `register` `lastLoginAt = null`, а при каждом успешном `verify-email` (авто-логин) и `login` обязательно обновляется `lastLoginAt = new Date()`.
  - Онбординг: `firstSeenAt` (`DateTime?`, из клиентского `ExplorationProgress.startedAt`, clamped на сервере), `onboardingVersion` (`Int @default(1)`), `onboardingCompletedAt` (`DateTime?`, вычисляется **строго сервером**, когда закрыты все 6 `EXPLORATION_MILESTONES`; `onboardingSkippedAt` отсутствует, т.к. шаги нативные).
  - Индексы: `@@index([lastLoginAt])`, `@@index([createdAt])` (без `@@index([role])` из-за низкой кардинальности).
  - `ArticleMetrics` не имеет FK на `User`, поэтому каскадное удаление аккаунта никогда не сбрасывает счётчики статей.
- **`AuthSession` (мульти-устройства и ротация `7d` Refresh):**
  - `id` (`uuid`), `userId` (`FK -> User`, `onDelete: Cascade`), `refreshTokenHash` (`SHA-256`), `userAgent`, `revokedAt`, `createdAt`, `expiresAt` (`7d`).
  - Индексы: `@@index([userId])`, `@@index([expiresAt])`.
- **`UserOnboardingStep` (6 шагов `EXPLORATION_STEPS`, включая `ACCOUNT_AUTH = 'account_auth'`):**
  - `userId`, `stepKey` (валидируется `ExplorationMilestoneSchema`), `completedAt`, `source` (`web` | `pre_signup_merge`).
  - `@@id([userId, stepKey])`, `@@index([stepKey, completedAt])`.
  - Клиентские таймстемпы при `sync` жёстко клампятся на сервере в `[now - 30d, now + 5m]`.
- **`AuthToken` (одноразовые токены верификации Email и сброса пароля):**
  - `id`, `userId`, `type` (`EMAIL_VERIFICATION` | `PASSWORD_RESET`), `tokenHash` (`@unique`, `SHA-256` от 32B URL-токена), `codeHash` (`HMAC-SHA256(secret, "${userId}:${otp6}")`, только для `EMAIL_VERIFICATION`), `attempts` (`Int @default(0)` — авто-инвалидация при `>= 5`), `expiresAt` (`15m`), `consumedAt`, `createdAt`.
  - При перевыпуске нового токена предыдущие неиспользованные токены того же `type` для `userId` немедленно помечаются `consumedAt = now`, а протухшие токены этого пользователя попутно удаляются (`0` фоновых кронов).

---

## 2. Критические инварианты JWT, Redis, Edge Proxy и Безопасности

1. **Разделение JWT `sub` и `sid` + отсутствие PII в JWT:**
   - `sub` = `User.id` (стабильный ID пользователя для PostHog Persons, Sentry User, `kb:helpful:dedup`, `UserOnboardingStep`).
   - `sid` = `AuthSession.id` (для точечного отзыва устройства и Refresh Rotation).
   - Минимальный JWT payload: `jti`, `sub`, `sid`, `role`, `displayName`, `iat`, `exp`. **`email` никогда не кладётся в JWT-куку** (отдаётся только в JSON-ответе `GET /api/auth/me`).
   - `formatUserDisplayName(user)`: `[firstName, lastName].filter(Boolean).join(' ')` ➔ фоллбэк на локальную часть `email` до `@` (усечённую до `40` символов, **без домена**) ➔ `'Member'`.
2. **Гарантия не-утечки `passwordHash`:**
   - Ни один метод контроллеров/сервисов не возвращает сырой `StoredUser` / Prisma `User` наружу — строго явный DTO-маппер `toSessionProfile(user, session, onboarding?)`.
3. **Строгая верификация Email + Stateless Edge Proxy (`apps/web/src/proxy.ts`):**
   - `kb_access_token` (`15m`) и `kb_refresh_token` (`7d`, `Path=/api/auth`) выдаются **только после `emailVerifiedAt !== null`**.
   - Публично открыты строго `/`, `/architecture`, `/cv` и auth-страницы `/auth/*`; `/knowledge-base*` и `/system-status*` закрыты за `verifyEdgeJwtHs256` + Silent Refresh (`kb_has_refresh=1`).
4. **Мгновенный отзыв без SQL-запросов в Neon (`passwordChangedAt` / `logout-all`):**
   - Ключи строго в `apps/api/src/redis/redis-keys.ts`: `authSessionRevoked(sid)` (`auth:revoked:<sid>`, TTL `15m`) и `authUserRevokedBefore(userId)` (`auth:user:revoked-before:<uid>`, TTL `15m`, epoch ms).
   - При `reset-password` / `logout-all`: обновляется `User.passwordChangedAt`, отзываются все `AuthSession`, пишется `authUserRevokedBefore(userId) = Date.now()` в Redis и удаляются активные `auth:rt:<sid>`. Проверка в `resolveSessionFromToken`: `iat * 1000 < revokedBeforeMs` ➔ сессия отозвана (`0` SQL-запросов).
5. **Render-safe `crypto.scrypt` (`512 MB RAM`):**
   - Строго **асинхронный** `crypto.scrypt` (`N=16384, r=8, p=1, keylen=64, maxmem=32MB`, `timingSafeEqual`).
   - Верхние границы DoS-защиты при верификации: `N <= 131_072`, `r <= 16`, `p <= 4`, явная hex-проверка `/^[0-9a-f]+$/i`.
   - Dummy `scrypt` через `getDummyPasswordHash()` при несуществующем email (защита от User Enumeration + сброс кэшированного Promise при ошибке).
6. **Вход `ADMIN` без `ADMIN_SECRET_PASSCODE`:**
   - `ADMIN` — обычный `User` с `role = "ADMIN"`, создаваемый/повышаемый через CLI `pnpm --filter @repo/api seed:admin` (`DIRECT_URL ?? DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD >= 16`).
   - Успешный вход `ADMIN` отправляет уведомление в `Telegram #alerts` (без секретов/паролей).
7. **PII, Sentry Scrubbing и URL-гигиена:**
   - `email` и ФИО никогда не попадают в публичный `SystemEventLog` / SSE и `Sentry.setUser` (только `id` и короткий `displayName`).
   - На `/[locale]/auth/reset-password` (и verify-странице): токен сразу забирается в state, URL очищается через `window.history.replaceState({}, '', pathname)`, формы помечаются `data-ph-no-capture="true"`, страница закрыта `robots: { index: false, follow: false }`.
   - В `SENSITIVE_BODY_KEYS` (`apps/api/src/instrument.ts`): `newpassword`, `currentpassword`, `otpcode`, `code`, `resettoken`, `verificationtoken`, `resendapikey`, `brevoapikey`.

---

## 3. Почтовый модуль (`MailModule`, `$0/мес`, строго HTTPS `443`)

Render Free блокирует исходящие SMTP-порты (`25`/`465`/`587`), поэтому `MailModule` (`apps/api/src/mail/*`) строится через `ConfigurableModuleBuilder` строго на zero-dep `fetch` (`AbortSignal.timeout(5_000)`):

- **Resend HTTP API** (`https://api.resend.com/emails`, `RESEND_API_KEY` + `MAIL_FROM`) — `3 000` писем/мес бесплатно (с верифицированным доменом).
- **Brevo HTTP API** (`https://api.brevo.com/v3/smtp/email`, `BREVO_API_KEY` + `MAIL_FROM`) — `300` писем/день бесплатно (работает сразу с верифицированным sender email без собственного домена).
- **Dev Console Fallback** — при отсутствии ключей в dev/Docker выводит письмо и OTP/ссылку в лог; в `production` работает как graceful no-op **без утечки OTP/токенов в stdout**.
- Локализованные адаптивные HTML + plain-text шаблоны на `EN / RU / UK`.

---

## 4. Аналитика (Disjoint Ownership — без Double-Counting)

- **Client (`CLIENT_ANALYTICS_EVENTS` — UI-интент):** `authModalOpened`, `authSignUpSubmitted`, `authLoginSubmitted`, `authPasswordResetRequested`.
- **Server (`SERVER_ANALYTICS_EVENTS` — бизнес-факты):** `userRegistered`, `userEmailVerified`, `emailVerificationResent`, `userLoginSucceeded`, `userLoginFailed`, `adminLoginSucceeded`, `userLoggedOut`, `passwordResetRequested`, `passwordResetCompleted`, `allSessionsRevoked`, `onboardingCompleted`.

---

## 5. План деплоя БД в Батче E (Чистый старт миграций на Neon)

1. Сброс схемы в Neon SQL Editor (`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`) — удаляет legacy `VisitorSession` и тестовых пользователей.
2. Создание чистой базовой миграции `prisma migrate dev --name init_auth_v2` (через `DIRECT_URL`).
3. Применение в проде: `prisma migrate deploy` ➔ `pnpm --filter @repo/api prisma:seed` ➔ `pnpm --filter @repo/api seed:admin`.
4. Настройка `BREVO_API_KEY` (или `RESEND_API_KEY`) + `MAIL_FROM` в Render и удаление `ADMIN_SECRET_PASSCODE`.
