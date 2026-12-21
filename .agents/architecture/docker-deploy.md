# Docker, Cloud Free-Tier Deploy & Keep-Alive (`docker/`, Vercel, Render, Neon, Upstash)

Containerization rules, `$0/mo` EU production topology, and incident troubleshooting runbook. Observability specifics live in [.agents/architecture/observability.md](./observability.md).

## 1. Multi-Stage Dockerfiles (`docker/`)

Each app (`web`, `api`, `telemetry-ms`) uses a 3-stage `node:24-alpine` build:

1. **`pruner`:** `turbo prune @repo/<app> --docker` extracts minimal workspace subset and lockfile.
2. **`builder`:** Pre-warms `pnpm` from `packageManager`, installs via `pnpm install --frozen-lockfile --ignore-scripts` with BuildKit store cache mount, builds via `pnpm turbo run build --filter=@repo/<app>...`, prunes dev deps (`pnpm prune --prod --ignore-scripts`). Rust-free Prisma 7 compiles ESM client directly into `apps/api/dist/generated/prisma/`.
3. **`runner`:** Non-root (`USER node`/`nextjs`), minimal runtime artifact (`standalone` for Next.js; `dist` + prod `node_modules` for NestJS). `docker/api.Dockerfile` starts via `node --import ./apps/api/dist/instrument.js apps/api/dist/main.js`.

## 2. Compose Dual-Mode & Sync Rule

> **Compose Sync Rule:** When adding/changing services, networks, volumes, or env vars, update **both** `docker-compose.yml` and `docker-compose.prod.yml` respecting their security posture.

- **`docker-compose.yml` (Local Reviewer Demo — 1-command start without `.env`):**
  - Sets `WORKFOLIO_DEMO_MODE: "true"` (auto-seeds demo/admin accounts, `secure: false` cookies for `http://localhost:3000`, falls back to `DEFAULT_DEV_JWT_SECRET`).
  - Binds `postgres` (`127.0.0.1:5432`) and `redis` (`127.0.0.1:6379`) to loopback only; `telemetry-ms` (`:4001`) has no host ports.
- **`docker-compose.prod.yml` (Strict Production):**
  - Hardened (`init: true`, `read_only: true`, `cap_drop: ALL`, `redis:7-alpine` with `chmod 600 /tmp/redis.conf` + AOF + `noeviction`).
  - No `WORKFOLIO_DEMO_MODE`; fails fast via `${VAR:?}` and `loadAppConfig()` if `JWT_SECRET` (`>= 32` chars), `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `WEB_ORIGIN`, or `NEXT_PUBLIC_SITE_URL` are missing.
  - Zero host ports on `postgres`, `redis`, and `telemetry-ms` (`backend-network` only). `api` bridges `backend-network` + `frontend-network`; `web` sits on `frontend-network` only and waits for `api` `service_healthy`.

## 3. Live Cloud Production (`$0/mo`, EU Frankfurt, Node 24 LTS)

- **Vercel Hobby (`fra1`, `apps/web`):** `https://greatest-workfolio.vercel.app`, Root Directory `apps/web`, Node `24.x`, Fluid Compute ON, Native Skip Deployments (`Automatic`, no legacy `turbo-ignore`), Production Toolbar **OFF** (conflicts with strict CSP). Secrets: `JWT_SECRET`, `API_INTERNAL_URL`; Config: `NEXT_PUBLIC_SITE_URL`, telemetry-off vars.
- **Render Free Docker (`EU Frankfurt`, `apps/api`):** `https://workfolio-api.onrender.com`, `docker/api.Dockerfile` (context `.`), Health Check `/api/health`, `TRUST_PROXY_HOPS=2`, `WEB_ORIGIN=https://greatest-workfolio.vercel.app`, `NODE_OPTIONS=--max-old-space-size=384` (512 MB RAM guard), `telemetryMode: "in-process-fallback"`, `pg.Pool` (`max: 5`). `DIRECT_URL` and `WORKFOLIO_DEMO_MODE` are **absent** from Render runtime env.
  - **Build Filters:** Included `apps/api/**`, `packages/shared-schemas/**`, `docker/api.Dockerfile`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `package.json`, `tsconfig.base.json`, `turbo.json`; Ignored `apps/api/**/*.md`, `apps/api/test/**`.
- **Neon.tech Free (`PostgreSQL 18`, `AWS eu-central-1`):** `0.25-0.5 CU`, `Scale to Zero: 5 min`, `History: 6h`, pooled `-pooler` URL (`?sslmode=require`) in Render.
- **Upstash Redis Free (`EU Frankfurt`):** TLS `rediss://`, Eviction ON, backs `RedisThrottlerStorage`, Cache-Aside, ZSET leaderboard, refresh rotation, and revocation keys.

## 4. Keep-Alive Invariant (`cron-job.org`)

- Render Free sleeps after `15m` idle (`750h/mo` account limit -> max **1** always-on Free service per account).
- External `cron-job.org` pings **`GET https://workfolio-api.onrender.com/api/health`** every `10m` (`Save responses = OFF`, alert after 2 failures).
- **NEVER switch to `HEAD`:** Render Free's edge proxy rejects `HEAD` from `cron-job.org` with `502 Bad Gateway` and does NOT reset the idle sleep timer.
- **CRITICAL:** `GET /api/health` MUST remain public, `@SkipThrottle()`, and execute **0 SQL + 0 Redis commands** (keeps Render warm while allowing Neon to Scale-to-Zero and protecting Upstash quota).
- `.github/workflows/api-keep-alive.yml` is intentionally `workflow_dispatch`-only — do **not** re-add `schedule: cron` unless explicitly requested.

## 5. Cloud Troubleshooting Runbook

| Symptom                                                     | Likely Cause                                                            | What to Check                                                                                                 |
| :---------------------------------------------------------- | :---------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| Render API `exit code 137` / OOM restarts                   | Render Free `512 MB RAM` limit                                          | Verify `NODE_OPTIONS=--max-old-space-size=384`, Render Memory graph, SSE caps (`MAX_SSE_STREAMS_GLOBAL = 50`) |
| Push to `main` skipped deploy                               | Render Build Filters or Vercel Skip Deployments                         | Check if changed files match `Included Paths` / `@repo/web` dependency graph                                  |
| `persistence: "in-memory-fallback"`                         | Neon Free quota (`100 CU-h/mo`) or startup DB timeout                   | Check Neon Billing, confirm `/api/health` runs 0 SQL, inspect `PrismaService` startup logs                    |
| Render `503` / `50s+` cold start or `502` in `cron-job.org` | `cron-job.org` paused, 2nd Render service, or method switched to `HEAD` | Verify `cron-job.org` uses **`GET`** (`Save responses = OFF`); trigger manual `api-keep-alive.yml` if needed  |
| Vercel CSP errors for owner                                 | Vercel Production Toolbar enabled                                       | Ensure Vercel Toolbar is OFF for Production                                                                   |
| Preview `*.vercel.app` gets `403` on `POST /api/*`          | Expected `CsrfOriginMiddleware` protection                              | Do **not** add wildcard `*.vercel.app` to `WEB_ORIGIN`                                                        |
