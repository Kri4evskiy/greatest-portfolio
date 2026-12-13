# 🛡️ Бэкенд Security: Auth v2 (`scrypt`, `HttpOnly` JWT, Rotating Refresh) и RBAC Guards (`apps/api`)

Этот документ описывает реализацию боевой аутентификации, изоляции сред, защиты от атак и ролевой модели в `apps/api`. Полная архитектура таблиц, токенов и почтового модуля закреплена в `.agents/architecture/auth-full-spec.md`.

## 1. Модель токенов, `scrypt` и `HttpOnly Cookies`

- Токены доступа **никогда** не передаются в теле JSON для сохранения в `LocalStorage`.
- Пароли хэшируются нативным асинхронным `crypto.scrypt` (`apps/api/src/common/utils/password.util.ts`, `N=16384`, `r=8`, `p=1`, `keylen=64`, случайная 16-байтная соль, `crypto.timingSafeEqual`).
- После подтверждения email или входа сервер подписывает `HS256` JWT с полезной нагрузкой `{ jti, sub: user.id, sid: session.id, displayName, role, iat, expiresAt }` (**без `email` PII**) и устанавливает 3 куки:
  - `kb_access_token`: `httpOnly: true`, `secure: isProduction && !isDemoMode`, `sameSite: 'lax'`, `path: '/'`, `maxAge: 15m` (`Zod`-валидация через `JwtSessionPayloadSchema`).
  - `kb_refresh_token`: криптостойкий opaque-токен (`<sid>.<32B base64url>`), `httpOnly: true`, `secure`, `sameSite: 'lax'`, **`path: '/api/auth'`**, `maxAge: 7d` (в Redis и `AuthSession.refreshTokenHash` хранится только `SHA-256` хэш).
  - `kb_has_refresh`: не-секретный маркер `'1'` (`httpOnly: true`, `path: '/'`, `maxAge: 7d`) для бесшовного Edge Proxy Silent Refresh.

## 2. Ролевая модель RBAC (`GUEST` / `USER` / `ADMIN`)

1. `GUEST`: Посетитель без активной сессии. Имеет доступ к публичным read-only эндпоинтам (`/api/health`, `/api/capabilities`, `/api/auth/me`, `/api/knowledge/metrics*`, `/api/knowledge/trending`, `/api/telemetry/stream`), но получает `401`/`403` на защищённых мутациях и `ADMIN`-маршрутах.
2. `USER`: Верифицированный аккаунт (`User.emailVerifiedAt !== null`). Получает доступ к `/knowledge-base**`, мутациям метрик (`view`/`helpful` с allowlist слагов и Redis `SET NX` дедупликацией) и кросс-девайсной синхронизации онбординга (`POST /api/users/me/onboarding/sync`).
3. `ADMIN`: Реальный аккаунт `User` с `role: ADMIN` (никакого `ADMIN_SECRET_PASSCODE` больше нет). Вход под `ADMIN` отправляет уведомление в Telegram `#alerts`, а в `JwtRolesGuard` для `ADMIN` действует fail-closed политика проверки отзыва. Открывает `@Roles(ROLES.ADMIN)` эндпоинты (`/api/telemetry/admin-diagnostics`, `/api/finops/*`).

## 3. Строгая изоляция сред: Zero-Setup Dev / Demo vs. Cloud Production

- **Local Dev (`NODE_ENV=development`) / Docker Demo (`WORKFOLIO_DEMO_MODE=true`):**
  - `AuthRepository.seedDevDemoAccountsIfAllowed()` автоматически создаёт два верифицированных аккаунта при старте (и в PostgreSQL, и в In-Memory fallback): `demo@workfolio.dev` / `WorkfolioDemo2026!` (`USER`) и `admin@workfolio.dev` / `WorkfolioAdmin2026!` (`ADMIN`).
  - `MailModule` без `BREVO_API_KEY` / `RESEND_API_KEY` печатает 6-значный OTP и magic-link в терминал `apps/api` (`[DEV MAIL]`).
- **Cloud Production (`NODE_ENV=production` и `!isDemoMode`):**
  - Авто-сид демо-аккаунтов **наглухо отключён** (0 дефолтных паролей).
  - Владелец создаётся вручную разовым CLI-скриптом `ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm --filter @repo/api seed:admin`.
  - `MailModule` работает строго по HTTPS `443` (`fetch` + `AbortSignal.timeout(5000)`) через **Brevo** или **Resend**; при отсутствии ключей в проде деградирует в тихий no-op **без вывода OTP/ссылок в логи**.
  - `loadAppConfig()` падает на старте (fail-closed), если `JWT_SECRET` отсутствует, `< 32` символов или равен dev-дефолту.

## 4. Эндпоинты `AuthController`, `UsersOnboardingController` и Zero-SQL Revocation

- `CsrfOriginMiddleware` на всех мутациях (`POST`/`PUT`/`PATCH`/`DELETE`) отклоняет `application/x-www-form-urlencoded` (`415`) и проверяет `Origin` / `Sec-Fetch-Site` (`403`).
- `POST /api/auth/register` (`5/min`): валидирует `RegisterSchema`, создаёт `User` (`emailVerifiedAt: null`), мержит `onboarding` (`pre_signup_merge`), выпускает `AuthToken` (`EMAIL_VERIFICATION`, `15m`, `maxAttempts: 5`), отправляет письмо через `MailModule` и **не выдаёт куки**.
- `POST /api/auth/verify-email` (`10/min`): принимает 6-значный OTP (`{ email, code }`) или magic-link `{ token }`, сравнивает `SHA-256` хэш с учётом счётчика попыток (`5` ошибок ➔ принудительная инвалидация токена), ставит `emailVerifiedAt`, создаёт `AuthSession` и выдаёт тройку кук (`15m` access + `7d` refresh + `kb_has_refresh`).
- `POST /api/auth/resend-verification` (`3/min` + `60s` per-email cooldown): перевыпускает OTP/ссылку с anti-enumeration ответом.
- `POST /api/auth/login` (`5/min`): проверяет `scrypt`-хэш (с защитой от timing-атак через dummy-хэш для несуществующих email); для неподтверждённого email возвращает `403` с кодом `EMAIL_NOT_VERIFIED`; для подтверждённого — создаёт `AuthSession` и ставит тройку кук.
- `POST /api/auth/forgot-password` (`3/min`) и `POST /api/auth/reset-password` (`5/min`): anti-enumeration сброс пароля; при успешной смене пароля обновляется `passwordHash`, отзываются все `AuthSession` пользователя в БД и выставляется Redis-ключ `auth:user:revoked_before:<userId>` (`15m` TTL).
- `POST /api/auth/refresh` (`15/min`): атомарно ротирует `kb_refresh_token` через Lua-скрипт в Redis (или Prisma CAS в fallback); при reuse мгновенно отзывает всю семью сессии (`REFRESH_TOKEN_REUSE_DETECTED` ➔ Telegram `#alerts` + PostHog).
- `POST /api/auth/logout` и `POST /api/auth/logout-all`: мгновенно отзывают текущую сессию (`auth:revoked:<sid>`) или все сессии пользователя (`auth:user:revoked_before:<userId>` + `revokeAllUserSessions`) без SQL-запросов на каждом защищённом запросе.
- `GET /api/auth/me`: проверяет `kb_access_token` + `auth:revoked:<sid>` + `auth:user:revoked_before:<userId>`. При протухшем access-токене и наличии `kb_has_refresh=1` возвращает `401`, запуская клиентский single-flight refresh.
- `GET /api/auth/oauth/{google,github}` и `GET /api/auth/oauth/{google,github}/callback` (`10/min`, `Cache-Control: no-store, private`): серверные **Google OIDC** (`openid email`) и **GitHub OAuth 2.0** (`user:email` ➔ `GET /user/emails` с проверкой `primary && verified`) по **Authorization Code + PKCE (`S256`)** с одноразовым `state`/`codeVerifier` в Redis (`auth:oauth:state:<nonce>`, `TTL 10m`, атомарный `GETDEL`) + `HttpOnly` cookie `auth_oauth_state` (`Path=/api/auth/oauth`), санитизацией `redirectPath` и **Safe Account Linking** (автопривязка к `UserOAuthAccount` строго при `User.emailVerifiedAt !== null`, без повышения роли до `ADMIN` и без сохранения сторонних токенов).
- `POST /api/users/me/onboarding/sync` (`@Roles(ROLES.USER, ROLES.ADMIN)`): идемпотентный серверный мерж `UserOnboardingStep` (только когда у клиента появился новый несинхронизированный шаг).

## 5. Rate Limiting, Redis (`ioredis`) и Защита Секретов

- Глобальный `ThrottlerGuard`: `60 req/min` на IP через атомарный Lua `RedisThrottlerStorage` с автоматическим In-Memory fallback.
- Внешний `REDIS_URL` в проде строго требует TLS (`rediss://`). `GET /api/health` имеет `@SkipThrottle()` и выполняет `0 SQL / 0 Redis`.
- `apps/api/src/instrument.ts` (`Sentry beforeSend`) вычищает `cookies`, заголовки `Cookie`/`Authorization`/`api-key`, чувствительные поля тела (`password`, `newPassword`, `confirmPassword`, `passwordHash`, `code`, `otp`, `resetToken`, `verificationToken`, `refreshToken`, `token`, `secret`, `resendapikey`, `brevoapikey`, `redisUrl`, `databaseUrl`) и креды внутри URL.
- **ESM / CJS мост `@nestjs/throttler`:** см. `.agents/dependency-maintenance.md` (явный мост `Reflector` в `apps/api/src/app.module.ts` до выхода ESM-версии пакета).
