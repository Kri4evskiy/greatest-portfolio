# 🛡️ Бэкенд Security: JWT в HttpOnly Cookies и RBAC Guards (`apps/api`)

Этот документ описывает реализацию безопасности и ролевой модели в `apps/api`.

## 1. Почему только `HttpOnly Cookies`

- Токен доступа `kb_access_token` **никогда** не передается в теле JSON для сохранения в `LocalStorage`.
- При вызове `POST /api/auth/guest-pass` сервер подписывает короткоживущий JWT (`@nestjs/jwt`) с полезной нагрузкой `{ jti, sub: session.id, displayName, visitorType, role, expiresAt }` и устанавливает три `HttpOnly`-куки:
  - `kb_access_token`: `httpOnly: true`, `secure: isProduction && !isDemoMode`, `sameSite: 'lax'`, `path: '/'`, `maxAge: 15 * 60 * 1000` (`15m`, алгоритм строго `HS256` с Zod-валидацией `JwtSessionPayloadSchema`);
  - `kb_refresh_token`: криптостойкий opaque-токен (`<sid>.<32B base64url>`), `httpOnly: true`, `secure`, `sameSite: 'lax'`, **`path: '/api/auth'`**, `maxAge: 24h` (в Redis и `VisitorSession.refreshTokenHash` хранится только `SHA-256` хэш);
  - `kb_has_refresh`: не-секретный маркер `'1'` (`httpOnly: true`, `path: '/'`, `maxAge: 24h`) для бесшовного Edge Proxy Silent Refresh.

## 2. Ролевая модель RBAC (`GUEST` / `USER` / `ADMIN`)

1. `GUEST`: Посетитель без куки `kb_access_token`. Имеет доступ к публичным read-only эндпоинтам (`/api/auth/me`, `/api/knowledge/metrics*`, `/api/telemetry/stream`), но получает `403 Forbidden` при попытке мутаций (`/api/knowledge/:slug/view`, `/:slug/helpful`) или доступа к `ADMIN`-маршрутам.
2. `USER`: Посетитель, заполнивший форму Guest Pass. Получает доступ к защищённым разделам и мутациям метрик Базы Знаний (с проверкой allowlist слагов и дедупликацией `helpful`).
3. `ADMIN`: Владелец портфолио, указавший валидный `ADMIN_SECRET_PASSCODE` (`>= 16` символов в production; при неверном непустом коде API возвращает `403 Forbidden` + аудит-лог `ADMIN_ESCALATION_FAILED`). Имеет доступ к `@Roles('ADMIN')` эндпоинтам (`GET /api/telemetry/admin-diagnostics` и будущим админ-операциям).

## 3. Эндпоинты `AuthController` и CSRF-защита

- `CsrfOriginMiddleware` на всех мутациях (`POST`/`PUT`/`PATCH`/`DELETE`) отклоняет `application/x-www-form-urlencoded` (`415`, `urlencoded` парсер отключён) и проверяет `Origin` / `Sec-Fetch-Site` (`403`), закрывая Login/Logout CSRF.
- `POST /api/auth/guest-pass`: Валидирует `GuestPassFormSchema`, создает запись `VisitorSession` в БД через Prisma, сохраняет `SHA-256` хэш refresh-токена в Redis и БД, отправляет событие `GUEST_PASS_ISSUED` в микросервис телеметрии, ставит тройку `HttpOnly`-кук (`15m` access + `1d` refresh + `kb_has_refresh`) и возвращает профиль сессии.
- `POST /api/auth/login`: Алиас для `guest-pass` с **единым общим бакетом** rate limit (`5 req / 60s`).
- `POST /api/auth/refresh`: Принимает `kb_refresh_token` (`15 req / 60s`), атомарно ротирует хэш через Lua-скрипт в Redis (или Prisma CAS в fallback), при повторном предъявлении уже использованного токена мгновенно отзывает всю семью сессии (`REFRESH_TOKEN_REUSE_DETECTED` ➔ Telegram `#alerts` + PostHog) и чистит куки (`401`).
- `GET /api/auth/me`: Читает куку `kb_access_token` с проверкой отзыва в Redis/БД. Без активной сессии возвращает `GUEST` (`200 OK`); если `15m` access протух при наличии `kb_has_refresh=1`, возвращает `401`, чтобы `apiClient` тихо выполнил single-flight refresh.
- `POST /api/auth/logout`: Мгновенно отзывает сессию (`auth:revoked:<sid>` в Redis + `VisitorSession.revokedAt` в БД), очищает все 3 куки и возвращает статус `GUEST`.

## 4. Rate Limiting (`@nestjs/throttler`) и защита от брутфорса / SSE DoS

1. Глобальный `ThrottlerGuard` подключен через `APP_GUARD` в `AppModule` с Free-Tier окном `ttl: 60000` (60 сек) и лимитом `limit: 60`.
2. Эндпоинты `POST /api/auth/guest-pass` и `POST /api/auth/login` делят **один общий бакет** через `generateKey` в `ThrottlerModule.forRoot` с лимитом `5 req / 60s` на IP.
3. SSE-стрим `GET /api/telemetry/stream` защищён `@Throttle({ default: { limit: 5, ttl: 60000 } })` на handshake, `@SkipTimeout()`, явным `res.once('close')` teardown (против утечек за keep-alive прокси), а также жёсткими квотами одновременных соединений (`2` на IP, `50` глобально, max TTL `3 мин`).
4. **Нюанс ESM / CommonJS (`tsx` Dual Package Hazard):**
   `@nestjs/core@12.x` перешёл на нативный ESM (`"type": "module"`), тогда как `@nestjs/throttler@6.7.1` всё ещё публикуется как CommonJS. В dev-режиме (`tsx watch`) это создаёт разные ссылки на класс `Reflector` в памяти. В `apps/api/src/app.module.ts` реализован явный мост через `Reflect.getMetadata('design:paramtypes', ThrottlerGuard)?.[2]` + `useExisting: Reflector`. Когда `@nestjs/throttler` обновится и выйдет с нативным ESM (`"type": "module"`), этот мост можно удалить.
5. **Продакшен за прокси (Next.js rewrites / Nginx / Render):**
   В `apps/api/src/main.ts` в продакшен-режиме `app.set('trust proxy', appConfig.trustProxyHops)` управляется валидируемой env-переменной `TRUST_PROXY_HOPS` (`0..5`, по умолчанию `1`), чтобы корректно определять IP клиента при любой топологии прокси.

## 5. Спецификация перехода на Redis (Distributed Throttling, Cache-Aside, Sorted Sets & Auth Rotation)

При масштабировании бэкенда на 2+ инстанса (или перезапусках контейнера в облаке) локальная память Node.js сбрасывается и разъезжается. Для единого rate-limiting, разгрузки Neon PostgreSQL и мгновенного отзыва сессий подключается **Redis** (`Upstash Redis` EU Free Tier в продакшене / `redis:7-alpine` в Docker) через **`ioredis`** (напрямую в `apps/api`, без преждевременного выноса в `packages/redis` и без CJS-устаревших `@nest-lab/throttler-storage-redis` / `cache-manager-redis-yet`).

### А. Ядро `RedisModule` и Security Hardening

- **Нативный паттерн модуля:** `apps/api/src/redis/` (`redis.constants.ts`, `redis.module-definition.ts`, `redis.module.ts`, `redis.service.ts`) на базе `ConfigurableModuleBuilder` (`forRoot`, `setExtras({ isGlobal: true })`).
- **Fail-Fast & Graceful Degradation:** `enableOfflineQueue: false`, `maxRetriesPerRequest: 1`, `connectTimeout: 3000`, `keepAlive`, обязательный обработчик `client.on('error', ...)` и `OnModuleDestroy` ➔ `client.quit()`. При отсутствии `REDIS_URL` клиент не создаётся и приложение прозрачно работает на In-Memory fallback.
- **TLS и защита секретов:** в `app.config.ts` схема `REDIS_URL` валидируется через Zod; в `production` (при `!isDemoMode`) для внешних облачных хостов (Upstash и др.) строго требуется **`rediss://` (TLS)**, локальный `redis://` разрешён только для внутренней Docker-сети (`redis`, `127.0.0.1`, `localhost`). Пароль из `REDIS_URL` никогда не попадает в логи или Sentry.
- **Zero-Command Healthcheck:** `GET /api/health` сохраняет правило `0 SQL / 0 Redis`, а `GET /api/capabilities` читает локальный статус `redisService.isConnected()` (без `PING` на каждый запрос) и автоматически переключает `rateLimiter` между `'redis'` и `'in-memory'`.

### Б. Distributed Rate Limiting (Custom `RedisThrottlerStorage` + Lua)

- Собственный `RedisThrottlerStorage implements ThrottlerStorage` (100% ESM, строгий TS) выполняет атомарный Lua-скрипт (`INCR` + `PEXPIRE` + `blockDuration`).
- При рантайм-сбое Redis происходит мгновенный fallback на локальный In-Memory `ThrottlerStorage` — защита от брутфорса не отключается никогда.

### В. Response Caching, `helpful` Dedup & `Sorted Sets` Leaderboard

- **Cache-Aside + TTL Jitter (`60s ± 10%`):** методы `getJson` / `setJsonWithJitter` в `RedisService` кэшируют `GET /api/knowledge/metrics*` и `GET /api/telemetry/stats` (защита от Cache Stampede и снижение read-нагрузки на Neon PostgreSQL на ~95%).
- **Защита от Cache Flooding / Eviction DoS:** ключи кэша строятся строго из валидированных Zod-полей в каноническом порядке с ограничением кардинальности (`page <= 10`). Инвалидация при мутациях (`view`/`helpful`) выполняется за **`O(1)`** через versioned-ключ `INCR kb:metrics:ver` (без блокирующей команды `KEYS *`).
- **Дедупликация `helpful`:** перенос `helpfulReactionsBySession` из локального `Set` в Redis (`SET ... NX EX 86400`) с fallback на bounded `Set`.
- **Trending Articles Leaderboard (`ZSET`):** живой рейтинг популярных статей на нативных Redis `Sorted Sets` (`ZINCRBY` / `ZREVRANGE`, сложность `O(log N)`).

### Г. Auth Security Upgrade: `15m` Access + `1d` Rotating Refresh + Revocation + Edge Silent Refresh

- **Две раздельные `HttpOnly` куки (сессия для пользователя по-прежнему живёт `24 часа`):**
  - `kb_access_token`: HS256 JWT (`jti` + `sub` + `role`), TTL **`15m`**, `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` в prod.
  - `kb_refresh_token`: криптостойкий opaque-токен (`32` байта `randomBytes`), TTL **`1d`** (для будущей Email+Password авторизации — до `7d`), `HttpOnly`, `SameSite=Lax`, **`Path=/api/auth`** (минимальная поверхность отправки), `Secure` в prod. В Redis/PostgreSQL (`VisitorSession.refreshTokenHash`) хранится исключительно **`SHA-256` хэш** токена.
- **Rotation & Reuse Detection:** `POST /api/auth/refresh` атомарно ротирует токен. Повторная попытка использовать уже сожжённый refresh-токен немедленно отзывает всю семью сессии (`auth:revoked:<sid>` в Redis + `revokedAt` в БД) и отправляет алерт `REFRESH_TOKEN_REUSE_DETECTED` в Telegram `#alerts` + PostHog.
- **Instant Logout Revocation:** `POST /api/auth/logout` добавляет `sid` в Redis denylist на остаток `15m`, очищает refresh-хэш и удаляет куки. В `JwtRolesGuard` для `ADMIN` действует fail-closed политика с резервной проверкой БД при недоступности Redis.
- **Gold-Standard Edge Proxy Silent Refresh (Комбинация А + В):**
  1. Проактивное фоновое обновление access-токена на клиенте до истечения `15m` + single-flight `401` очередь в `apiClient.interceptors` с межвкладочной синхронизацией (`BroadcastChannel` / `navigator.locks`), исключающей ложный reuse detection.
  2. Лёгкая не-секретная маркер-кука `kb_has_refresh=1` (`Path=/`): если спящая вкладка спустя `>15m` напрямую открывает защищённый роут `/knowledge-base/...`, `apps/web/src/proxy.ts` не выбрасывает пользователя в Guest Pass Modal, а инициирует тихий клиентский refresh-bounce на `/api/auth/refresh` и возвращает обратно на целевую страницу.
- **Фундамент под Full Auth v2 (Post-Redesign):** та же модель сессий и Redis TTL-хранилище без переделок примут `Email + Password` (`Argon2id`/`scrypt`), `Email Verification` и `Forgot / Reset Password` (одноразовые `SHA-256` TTL-токены `15m` + глобальный отзыв сессий при смене пароля).

### Д. Затрагиваемые файлы при внедрении

1. `docker-compose.yml` и `docker-compose.prod.yml` (сервис `redis:7-alpine`, `backend-network`, `--requirepass`, `cap_drop: ALL`, `no-new-privileges`).
2. `apps/api/package.json` (`ioredis`).
3. `apps/api/src/config/app.config.ts` (Zod-валидация `REDIS_URL`, TLS-guard в prod) и `.env.example`.
4. `apps/api/src/redis/*` (`RedisModule`, `RedisService`, `RedisThrottlerStorage`, `redis.constants.ts`) и `apps/api/src/app.module.ts` / `app.controller.ts`.
5. `apps/api/src/modules/knowledge/*` и `apps/api/src/modules/telemetry/*` (Cache-Aside + TTL Jitter, `helpful` dedup, `Sorted Sets` Leaderboard).
6. `apps/api/prisma/schema.prisma`, `apps/api/src/modules/auth/*`, `packages/shared-schemas/src/auth.schema.ts`, `apps/web/src/shared/lib/api-client.ts`, `apps/web/src/proxy.ts` (Access `15m` + Rotating Refresh `1d` + Revocation + Silent Refresh).
