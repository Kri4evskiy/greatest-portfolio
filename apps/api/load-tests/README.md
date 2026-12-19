# Local Docker `k6` Load-Test Runbook

Этот скрипт намеренно запускается **строго против локального окружения** (`pnpm --filter @repo/api dev`, `docker compose up --build -d` или `docker-compose.prod.yml`), а **не** против боевого `$0/мес` окружения (`Render Free` / `Neon Free` / `Upstash Redis Free`). Внутри `storefront-smoke.k6.js` встроен жёсткий guard, который падает при попытке указать `vercel.app` или `onrender.com`.

## 1. Подними локальный API

```bash
pnpm --filter @repo/api dev
# или полный Docker-стек:
docker compose up --build -d
# или hardened-профиль с лимитами памяти:
docker compose -f docker-compose.prod.yml up --build -d
```

## 2. Запуск `k6`

### Windows PowerShell (через Docker, без установки `k6`)

```powershell
Get-Content -Raw apps/api/load-tests/storefront-smoke.k6.js | docker run --rm -i grafana/k6 run -e BASE_URL=http://host.docker.internal:4000 -
```

### Windows PowerShell (нативно, без Docker)

```powershell
winget install k6 --source winget
k6 run apps/api/load-tests/storefront-smoke.k6.js
```

### Linux / macOS

```bash
docker run --rm -i --network host grafana/k6 run - < apps/api/load-tests/storefront-smoke.k6.js
```

### Опционально: проверка `Single-Flight / Cache Stampede`

Передай валидную JWT-куку `kb_access_token` через переменную окружения `ACCESS_COOKIE`:

```powershell
Get-Content -Raw apps/api/load-tests/storefront-smoke.k6.js | docker run --rm -i grafana/k6 run -e BASE_URL=http://host.docker.internal:4000 -e ACCESS_COOKIE=<jwt> -
```

Скрипт сделает ровно **1** запрос на `POST /api/lab/storefront/stampede-probe` и проверит, что `singleFlight.originCalls === 1` и `dbLoadReductionFactor === 50`.

## 3. Как читать результат

- **`p(95)` / `p(99)`** — 95% и 99% запросов уложились в указанное время (хвост задержек важнее среднего).
- **`http_req_duration{endpoint:health}`** — чистая скорость NestJS/Express без SQL и Redis (пороги: `p95 < 50ms`, `p99 < 120ms`).
- **`http_req_duration{endpoint:metrics}`** — скорость Cache-Aside (`200`) и защита Lua `@Throttle` (`429`) (пороги: `p95 < 200ms`, `p99 < 400ms`).
- **`http_req_failed`** — использует `http.expectedStatuses(200, 429)` для троттлируемых эндпоинтов, поэтому ожидаемые `HTTP 429` **не** считаются ошибками: в норме должно быть **`0.00%`**, а порог `< 1%` сработает только на реальных `5xx` или сетевых обрывах.
- **`checks`** — доля успешных проверок (цель: `> 99%`).
