# 🐳 Инфраструктура, Docker и Cloud-деплой (`docker/`, `Vercel`, `Render`, `Neon`)

Этот документ описывает правила контейнеризации монорепозитория, Cloud Free-Tier топологию и инварианты Keep-Alive. Правила наблюдаемости (`Sentry v11`, `PostHog EU`, `Telegram Admin Ops`, webhooks) вынесены в отдельный доменный файл **`.agents/architecture/observability.md`**.

## 1. Multi-stage Dockerfiles с `turbo prune`

Каждое приложение (`apps/web`, `apps/api`, `apps/telemetry-ms`) собирается по 3-ступенчатому шаблону в папке `docker/`:

1. **Stage 1 (`pruner`):** Использует `turbo prune @repo/<app-name> --docker`, чтобы вырезать из монорепозитория только те пакеты (`packages/shared-schemas`, `packages/ui`), от которых зависит конкретный сервис, и сформировать изолированный lockfile.
2. **Stage 2 (`installer & builder`):** Предварительно прогревает бинарник `pnpm@12.29.0` в кэшируемом слое (`corepack prepare ... && pnpm --version`), ставит зависимости через `pnpm install --frozen-lockfile --ignore-scripts` с использованием BuildKit Cache Mount (`--mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store`), запускает `pnpm turbo run build --filter=@repo/<app-name>...` и очищает `devDependencies` (`pnpm prune --prod --ignore-scripts`). Для `api` на базе Rust-free Prisma 7 не требуется обход с `/tmp/.prisma`: сгенерированный ESM-клиент компилируется `tsc` прямо в `apps/api/dist/generated/prisma/`, а WASM-рантайм остаётся в production-зависимостях `@prisma/client`.
3. **Stage 3 (`runner`):** Чистый `node:24-alpine` образ, работающий от непривилегированного пользователя (`USER node` / `nextjs`), содержащий только скомпилированный артефакт (`standalone` для Next.js, `dist` + production `node_modules` для NestJS — без `openssl` в рантайме для `api`).

## 2. Разделение `docker-compose.yml` (Zero-Friction Demo) и `docker-compose.prod.yml` (Strict Production)

> **⚠️ ПРАВИЛО СИНХРОНИЗАЦИИ COMPOSE-ФАЙЛОВ:** При добавлении новых сервисов (например, `redis`, `minio`, `nginx`), сетей, volumes или переменных окружения **ОБЯЗАТЕЛЬНО** синхронизировать изменения сразу в обоих файлах (`docker-compose.yml` и `docker-compose.prod.yml`) с учетом их режима безопасности.

Оркестрация разделена на два режима с сохранением двух изолированных bridge-сетей (`backend-network` и `frontend-network`):

1. **`docker-compose.yml` (Local Reviewer Demo — запуск в 1 команду без `.env`):**
   - Поднимается командой `docker compose up --build -d`.
   - В `api` передается `WORKFOLIO_DEMO_MODE: "true"` и `JWT_SECRET: ${JWT_SECRET:-}` (если `.env` нет, оба сервиса `api` и `web` автоматически подтягивают единый `DEFAULT_DEV_JWT_SECRET` из `@repo/shared-schemas` через `resolveJwtSecret()`).
   - При `isProduction && isDemoMode` в `apps/api/src/config/app.config.ts` разрешается старт с демо-кредами, выводится предупреждение `[WORKFOLIO DEMO MODE]` в лог, а кука `kb_access_token` ставится с `secure: false` для работы по `http://localhost:3000`.
2. **`docker-compose.prod.yml` (Strict Production):**
   - Поднимается командой `docker compose -f docker-compose.prod.yml --env-file .env.prod up --build -d`.
   - `WORKFOLIO_DEMO_MODE` отсутствует: `JWT_SECRET` (`>= 32` символов), `ADMIN_SECRET_PASSCODE`, `POSTGRES_PASSWORD`, `WEB_ORIGIN` и `NEXT_PUBLIC_SITE_URL` принудительно проверяются на уровне парсинга Compose (`${VAR:?}`) и fail-fast валидацией `loadAppConfig()` в NestJS.
   - Порт `postgres` (`5432`) **не публикуется** на хост-машину и доступен исключительно внутри закрытой сети `backend-network`.

Сетевая сегментация (Zero-Trust Network Segmentation):

- **`backend-network` (полностью закрытый контур):**
  - `postgres`: `postgres:16-alpine` с healthcheck (`pg_isready`) и volume. В локальном `docker-compose.yml` порт `127.0.0.1:5432:5432` привязан строго к loopback-интерфейсу хоста (для DBeaver/DataGrip); в `docker-compose.prod.yml` секция `ports` удалена полностью.
  - `redis` **[Planned — Приоритет №2, ещё не добавлен в `docker-compose.yml`]:** планируемый in-memory кэш и distributed rate limiter (`redis:7-alpine`) с healthcheck (`redis-cli ping`). Будет привязан к `127.0.0.1:6379:6379` локально для Redis Insight и изолирован строго внутри `backend-network` в продакшене (с graceful in-memory fallback без `REDIS_URL`).
  - `telemetry-ms`: микросервис телеметрии (TCP `:4001`). Порт **не экспонируется наружу** на хост и доступен только для `api` внутри docker-сети.
- **`frontend-network` (демилитаризованный контур):**
  - `api`: основной бэкенд NestJS 12. Подключен к **обеим сетям**, выступает защищенным шлюзом. Оснащен встроенным healthcheck (`wget http://127.0.0.1:4000/api/health`).
  - `web`: фронтенд Next.js 16 (порт `3000:3000`). Подключен только к `frontend-network`, не имеет прямого доступа к базе данных и TCP-микросервису. Запускается строго после успешного healthcheck API (`condition: service_healthy`).

## 3. Связь Docker-рантайма с Наблюдаемостью

Полная спецификация `Sentry v11`, `PostHog EU`, `Telegram Admin Ops` и вебхуков вынесена в **👉 [observability.md](./observability.md)**. На уровне Docker-инфраструктуры важно сохранять ровно два контракта:

- В `docker/api.Dockerfile` процесс API стартует через `node --import ./apps/api/dist/instrument.js apps/api/dist/main.js` (ранний ESM-предзагрузчик OpenTelemetry; при отсутствии `SENTRY_DSN` работает как мгновенный no-op).
- В `docker-compose.prod.yml` пробрасываются опциональные env-переменные Observability (`SENTRY_*`, `POSTHOG_*`, `TELEGRAM_*`) без обязательного требования для автономного self-hosted запуска.

## 4. Nginx Reverse Proxy, Load Balancer и Dual-Mode (Офлайн vs Облако)

Подробная архитектурная спецификация Nginx, пакета `@repo/redis`, интеграции с Cloudflare R2 / AWS S3 и работы системы в автономном режиме («The Big Toggle») задокументирована в:
👉 **[enterprise-infrastructure-roadmap.md](./enterprise-infrastructure-roadmap.md)**.

## 5. Боевой Cloud Free-Tier стек, лимиты и инвариант Keep-Alive (`cron-job.org`)

- **Живой продакшен (`$0/мес`, EU Frankfurt, Node.js 24 LTS):**
  - **Frontend (`apps/web`) — Vercel Hobby (`fra1` Frankfurt):**
    - URL: `https://greatest-workfolio.vercel.app`, Root Directory: `apps/web`, Node.js `24.x`, Fluid Compute: `Enabled`, Deployment Protection: `Standard` (только Preview), Vercel Toolbar в Production: **OFF** (иначе конфликт со строгим CSP).
    - **Skip Deployments:** включён нативный пропуск (`Ignored Build Step ➔ Behavior: Automatic` — не использовать устаревший `npx turbo-ignore`).
    - **Env (строго Production):** 🔒 Secret: `JWT_SECRET`, `API_INTERNAL_URL`; `<>` Config: `NEXT_PUBLIC_SITE_URL`, `NEXT_TELEMETRY_DISABLED=1`, `TURBO_TELEMETRY_DISABLED=1`, `DO_NOT_TRACK=1` _(переменные Sentry/PostHog см. в [observability.md](./observability.md))_.
  - **Backend (`apps/api`) — Render Free (`EU Frankfurt`):**
    - URL: `https://workfolio-api.onrender.com`, Runtime: Docker (`docker/api.Dockerfile`, context `.`), Health Check: `/api/health`, `TRUST_PROXY_HOPS=2`, `WEB_ORIGIN=https://greatest-workfolio.vercel.app`, `NODE_OPTIONS=--max-old-space-size=384` (защита от OOM на 512 MB RAM), `telemetryMode: "in-process-fallback"`, явные лимиты `pg.Pool` (`max: 5`, `idleTimeoutMillis: 30_000`, `connectionTimeoutMillis: 10_000`) _(переменные Sentry/PostHog/Telegram Ops см. в [observability.md](./observability.md))_.
    - **Секреты рантайма:** `DIRECT_URL` и `WORKFOLIO_DEMO_MODE` **удалены** из Render Environment (в рантайме используется только pooled `DATABASE_URL`; `DIRECT_URL` применяется только локально для Prisma миграций).
    - **Build Filters:**
      - `Included Paths`: `apps/api/**`, `packages/shared-schemas/**`, `docker/api.Dockerfile`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `package.json`, `tsconfig.base.json`, `turbo.json`.
      - `Ignored Paths`: `apps/api/**/*.md`, `apps/api/test/**`.
  - **Database — Neon.tech Free (`PostgreSQL 18`, `AWS EU Central 1 Frankfurt`):**
    - Compute Autoscaling: **`0.25 CU` (~1 GB RAM) ➔ `0.5 CU` (~2 GB RAM)** (ограничивает расход CU-hours при спайках), **Scale to Zero: `5 minutes`** (минимум Free), **History window: `6h`** (максимум Free), **Logical Replication: `Not enabled`**.
    - В Render используется только **Pooled** URL (`-pooler`, PgBouncer до 10,000 подключений, `?sslmode=require`).

- **Keep-Alive через внешний `cron-job.org` (обязательный инвариант для агентов):**
  - Render Free усыпляет сервис после **15 минут** без входящих HTTP-запросов (лимит аккаунта — **750 бесплатных часов/мес**; 1 круглосуточный сервис = `744 ч/мес`, поэтому **нельзя** поднимать второй always-on Free-сервис на том же аккаунте Render).
  - На внешнем **`cron-job.org`** настроена постоянная задача: **`HEAD https://workfolio-api.onrender.com/api/health`** каждые **10 минут** (`*/10 * * * *`), timeout **`30s`**, `Treat 3xx redirects as success = OFF`, алерт на email после **2 падений подряд** (фильтрует 30–60s рестарты при деплоях) + уведомление о восстановлении. Метод **`HEAD`** (а не `GET`) критичен: у `cron-job.org` жёсткий лимит размера тела ответа (~4 КБ), поэтому при кратковременном `502`/`503` или странице пробуждения Render HTML-ответ на `GET` вызывает ложное падение `Response data too big`, тогда как `HEAD` всегда получает `0` байт тела.
  - **Критический инвариант `GET/HEAD /api/health`:** эндпоинт должен оставаться быстрым, публичным (`200 OK`, `@SkipThrottle()`) и **НЕ выполнять SQL- и Redis-запросы** (возвращать кэшированный `this.prisma.isDatabaseConnected()`). Express/NestJS нативно отвечает на `HEAD` для `@Get('health')` с пустым телом (проверяется в `apps/api/test/auth-and-observability.e2e-spec.ts`). Благодаря этому `cron-job.org` держит тёплым Render, но **не будит Neon** — база засыпает через 5 минут после реального трафика и не сжигает лимит `100 CU-hours/мес`.
  - Воркфлоу `.github/workflows/api-keep-alive.yml` намеренно переведён строго на ручной **`workflow_dispatch`** (`permissions: {}`, без `checkout`, URL переопределяется через GitHub Repository Variable `API_HEALTH_URL`, дефолт — `https://workfolio-api.onrender.com/api/health`), чтобы не засорять историю GitHub Actions. **Не** возвращай туда `schedule: cron` без явного запроса пользователя.

- **Cloud Limits & AI Troubleshooting Runbook (быстрая диагностика инцидентов):**

| Симптом / Ошибка                                                                 | Вероятная причина (Cloud Quota / Guardrail)                                                                                                                   | Что проверить агенту / инженеру                                                                                                                                                  |
| :------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Render API упал с `exit code 137` / перезагружается под нагрузкой                | Linux OOM-killer на лимите **Render Free `512 MB RAM`**                                                                                                       | Проверить `NODE_OPTIONS=--max-old-space-size=384` в Render Env, график RAM в Render `Metrics` и лимиты SSE (`MAX_SSE_STREAMS_GLOBAL = 50`)                                       |
| Коммит в `main` не пересобрал API на Render или Web на Vercel                    | Штатная работа **Render Build Filters** или **Vercel Skip Deployments**                                                                                       | Проверить, входят ли изменённые файлы в `Included Paths` (Render) / граф `@repo/web` (Vercel); при смене корневых конфигов убедиться, что путь есть в фильтре                    |
| `/api/capabilities` показывает `persistence: "in-memory-fallback"`               | Превышен лимит **Neon Free (`100 CU-hours/мес` или `0.5–1 GB` storage)**, либо обрыв при старте контейнера                                                    | Проверить Neon `All projects ➔ Billing`, убедиться, что `/api/health` не делает SQL-запросов, и проверить логи старта `PrismaService`                                            |
| Render `503` / холодный старт `50s+` или `cron-job.org`: `Response data too big` | Остановлен `cron-job.org`, запущен 2-й сервис на Render Free или в джобе выставлен `GET` вместо `HEAD` (HTML-страница Render/Cloudflare превышает 4 КБ лимит) | Проверить статус джобы на `cron-job.org` (метод **`HEAD`**, timeout `30s`, `3xx as success = OFF`), при необходимости дёрнуть `Manual API Warmup & Healthcheck` в GitHub Actions |
| Vercel возвращает паузу проекта / ошибки CSP в консоли владельца                 | Исчерпаны квоты Vercel Hobby (уведомление на email при 75%/90%) или случайно включён **Vercel Production Toolbar**                                            | Проверить `Usage` в Vercel Account и убедиться, что Vercel Toolbar выключен для Production                                                                                       |
| Preview URL (`*.vercel.app`) получает `403` на `POST /api/*`                     | Штатная защита `CsrfOriginMiddleware` (`WEB_ORIGIN` разрешает только продовый домен)                                                                          | Не расширять `WEB_ORIGIN` до wildcard `*.vercel.app`, чтобы тестовые превью не мутировали продовую БД                                                                            |
