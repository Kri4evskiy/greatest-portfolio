# Dependency Maintenance & Upstream Workarounds

Registry of temporary patches, security overrides, upstream workarounds, and deferred major upgrades reviewed every **1-2 months**.

## Monthly AI Check Runbook

1. Run the verification steps for each entry under **Active Workarounds** and **Deferred Major Upgrades**.
2. **Never remove a workaround blindly:** remove only after confirming the upstream fix is installed, `pnpm audit --prod --audit-level=high` is clean, and `pnpm run typecheck` + targeted tests pass.
3. When retiring a workaround or completing a deferred upgrade, move a 1-line summary with date to **Retired**, and update `Last Reviewed` on remaining items.

---

## Active Workarounds

### 1. `@nestjs/throttler` CJS/ESM Dual-Package Workarounds (`apps/api`)

- **Added:** `2026-11-28` (updated `2026-12-07`) | **Last Reviewed:** `2026-12-26` (`@nestjs/throttler@6.8.0` is still latest & CommonJS — no `"type": "module"`, no ESM `exports`)
- **Locations:**
  1. `apps/api/src/app.module.ts` (`throttlerParamTypes`, `throttlerReflectorToken`, conditional `Reflector` bridge provider)
  2. `apps/api/src/common/filters/sentry-exception.filter.ts` (`HttpExceptionLike` + `isHttpExceptionLike()`)
  3. `apps/api/src/common/filters/__tests__/sentry-exception.filter.spec.ts` (dual-package `ThrottlerException` test)
  4. Docs: `apps/web/content/this-project/backend-architecture/nestjs-12-esm-prisma-7-sse-graceful-architecture.{ru,en,uk}.mdx`
- **Why:** `@nestjs/core@12` and `@nestjs/common@12` are Native ESM while `@nestjs/throttler` is still CJS, causing two dual-package hazards: (1) `ThrottlerGuard` resolves a different `Reflector` token in DI, and (2) `ThrottlerException instanceof HttpException` returns `false` in ESM `SentryExceptionFilter`, turning `429` into `500` + Sentry noise.
- **How to Verify Removal:**
  1. Inspect `node_modules/@nestjs/throttler/package.json` for `"type": "module"` or ESM `exports`.
  2. Check if any other CJS `@nestjs/*` packages remain in `apps/api/package.json`.
  3. Temporarily remove the bridge in `app.module.ts` and replace `isHttpExceptionLike(exception)` with `exception instanceof HttpException`.
  4. Verify in both `tsx` dev and compiled `dist/main.js`: `pnpm --filter @repo/api test`, `pnpm --filter @repo/api test:e2e`, and burst requests to `POST /api/auth/login` (6+) or `GET /api/telemetry/stream` (16+) returning **`429`** with `Retry-After` (not `500`).
- **Removal Steps:** Clean `app.module.ts` (keep `APP_GUARD: ThrottlerGuard`), simplify `sentry-exception.filter.ts` (if no other CJS `@nestjs/*` throws `HttpException`), update `sentry-exception.filter.spec.ts` to test real `new ThrottlerException()`, and remove `isHttpExceptionLike()` from the 3-locale MDX TL;DR.

---

### 2. `next-themes` React 19 Dev Script Warning (`pacocoursey/next-themes#385`)

- **Added:** `2026-11-20` | **Last Reviewed:** `2026-12-13` (`next-themes` still `0.4.6`)
- **Location:** `apps/web/src/shared/providers/theme-provider.tsx` (commented `console.error` override referencing issue `#385`).
- **Why:** React 19 `dev` warns `Encountered a script tag while rendering React component` on `NextThemesProvider`'s inline FOUC `<script>`.
- **How to Verify & Remove:** Check upstream issue + installed `next-themes` version; run `pnpm --filter @repo/web dev` and verify zero `Encountered a script tag` warnings on `/`; then delete the commented block in `theme-provider.tsx`.

---

### 3. Next.js 16 Production Build `--webpack` Opt-Out (`apps/web`)

- **Added:** `2026-10-30` (commit `fcad001a`; documented `2026-12-30`) | **Last Reviewed:** `2026-12-30` (`next@16.5.3`, `@sentry/nextjs@11.29.0`, `next-intl@4.17.5`, `@next/bundle-analyzer@16.5.3`)
- **Locations:**
  1. `apps/web/package.json` (`"build": "next build --webpack"`, whereas `"dev": "next dev --port 3000"` already defaults to Turbopack)
  2. `apps/web/next.config.ts` (`withBundleAnalyzer` enabled only when `ANALYZE=true`, plus `withNextIntl`, `withSentryConfig`, `reactCompiler`, `transpilePackages`, `optimizePackageImports`)
- **Why:** Added during the Next.js `15.2 → 16.4` upgrade alongside `@next/bundle-analyzer` because `@next/bundle-analyzer` is webpack-only (under Turbopack it skips report generation and warns to pass `--webpack` or use `next analyze`), and early Next.js `16.x` production Turbopack builds had plugin/wrapper caveats (`@sentry/nextjs`, `next-intl`, `babel-plugin-react-compiler`).
- **Current Readiness (Likely Safe to Retire):**
  - `next dev` already runs on Turbopack with no `--webpack` flag.
  - `@sentry/nextjs@11.29.0` supports Turbopack on Next.js `>= 15.4.1` (sourcemaps via `runAfterProductionCompile`, `bundleSizeOptimizations` defines, and tunnel rewrites; only unused `moduleMetadata` remains webpack-only).
  - `next-intl@4.17.5` supports Turbopack.
  - `@next/bundle-analyzer` returns `nextConfig` untouched unless `ANALYZE=true`, so normal builds never inject a `webpack()` hook.
- **How to Verify & Remove:**
  1. Change `"build"` in `apps/web/package.json` to `"next build"` (Turbopack default).
  2. For bundle analysis, either add a dedicated `"build:analyze"` script running `ANALYZE=true next build --webpack` or retire `@next/bundle-analyzer` in favor of Next.js 16's built-in `next analyze`.
  3. Verify both standard production build and `DOCKER_STANDALONE=true` build (confirming `reactCompiler`, `@sentry/nextjs` sourcemaps/tunnel, `next-intl`, `transpilePackages` for `@repo/ui` and `@repo/shared-schemas`, `optimizePackageImports`, and `shiki`).
  4. Run `pnpm run lint`, `pnpm run typecheck`, `pnpm run test`, and Playwright E2E; once clean, move a 1-line summary to **Retired Workarounds**.

---

### 4. Security Overrides for `ws` & `js-yaml` (`pnpm-workspace.yaml`)

- **Added:** `2026-12-31` | **Last Reviewed:** `2026-12-31`
- **Location:** `pnpm-workspace.yaml` (`overrides`)
- **Why:**
  - `ws@>=7.0.0 <7.5.16` (`^7.5.16`) via `apps/web` → `@next/bundle-analyzer` → `webpack-bundle-analyzer` → `ws` (`GHSA-rx28-c24h-x234`, `GHSA-w7p6-25gg-jppr`, `GHSA-8862-65x6-997w`, `GHSA-25qv-j4h4-x525`).
  - `js-yaml@>=3.0.0 <3.15.3` (`^3.15.3`) via `apps/web` → `gray-matter` → `js-yaml` (`GHSA-2xrw-5p2q-h55j`).
  - Caret-bounded SemVer ranges stay within `ws@7.x` and `js-yaml@3.x` (required by `gray-matter@4.0.3`, which breaks on `js-yaml@4+/5+`) and leave `ws@8.x` / `js-yaml@4.x` untouched elsewhere.
- **How to Verify Removal:** Temporarily remove the entries from `pnpm-workspace.yaml`, run `pnpm install` + `pnpm audit --prod --audit-level=high`, and keep removed only when clean (e.g. once upstream bumps or `@next/bundle-analyzer` is retired in favor of `next analyze`).

---

## Deferred Major Upgrades

### 1. Prisma ORM 7 → Prisma ORM 8 (`apps/api`, Docker, CI)

- **Added:** `2026-12-26` | **Last Reviewed:** `2026-12-26` (current: `prisma` / `@prisma/client` / `@prisma/adapter-pg` `7.10.1`; upstream: `prisma@8.0.1` GA released `2026-12-22`, PostgreSQL is GA; Prisma 7 remains supported for bug fixes & security patches for **18 months**)
- **Why Deferred (Zero-Degradation Blockers to Wait For):**
  1. **Sentry APM Tracing Parity (`@sentry/nestjs`):** `apps/api/src/instrument.ts` relies on `Sentry.prismaIntegration()`. Prisma 8 removed legacy `PRISMA_INSTRUMENTATION` / `@prisma/instrumentation` hooks, so current `@sentry/nestjs@11.29.0` degrades to missing ORM spans or flat low-level `pg` SQL spans without `prisma:client:operation` model/method trees. **Wait for:** official `@sentry/nestjs` / OTel support for Prisma 8 (`@prisma/orm-postgres`) with full ORM operation span parity.
  2. **Early `.0.1` Stabilization Window:** `8.0.1` (identical codebase to `8.0.0-rc.30`) is a ground-up rewrite replacing `PrismaClient`, `prisma generate`, `@prisma/adapter-pg`, and linear SQL migrations with contracts (`contract.json` + `contract.d.ts`), `@prisma/orm-postgres`, and a migration graph. **Wait for:** `8.1.x+` patch stabilization so early query-API, contract-emitter, and migration-graph issues settle.
  3. **TypeScript 7 (`tsgo`) + Strict Flags + Unbundled `dist/` Build:** `tsconfig.base.json` enforces `strict`, `exactOptionalPropertyTypes: true`, and `noUncheckedIndexedAccess: true` on `typescript@7.1.2`, and `docker/api.Dockerfile` runs raw `tsc -p tsconfig.build.json` output directly via `node dist/main.js` (no bundler). **Wait for / Verify:** clean typechecking of emitted `contract.d.ts` + `@prisma/orm-postgres` under TS7 + `exactOptionalPropertyTypes`, and clean emit/loading of `contract.json` (`import ... with { type: 'json' }`) inside `apps/api/dist/` without custom build hacks.
  4. **PostgreSQL Error Mapping & Cursor Semantics:** Security/UX invariants depend on unique-violation detection (`P2002` → neutral `200` on duplicate registration race in `auth.service.ts` and `oauth-flow.helper.ts`) and invalid cursor rejection (`P2025` → `400 BadRequestException` in `system-events.repository.ts`). **Verify:** exact error codes (`ORM.*` vs native PostgreSQL SQLSTATE `23505`) and `.cursor()` behavior on unknown IDs against live PostgreSQL in `test:integration`, updating `apps/api/src/common/utils/prisma-error.util.ts` cleanly.
  5. **Idempotent Migration Pipeline (`db-migrate` & Neon Handoff):** Prisma 8 splits legacy `prisma migrate deploy` (`_prisma_migrations`) into `prisma db init` (empty DB), `prisma db migrate` (migration graph), and `prisma db sign --no-advance-ref` (`prisma.signatures` table for existing DBs like Neon). **Verify:** an idempotent, workaround-free migration command for both greenfield DBs (CI / fresh Docker volumes) and already-migrated DBs (repeated `docker compose up` / Neon) across `docker-compose.yml`, `docker-compose.prod.yml`, and `.github/workflows/ci.yml`.
  6. **Runtime `?schema=` Namespace Parity:** `extractPostgresSchema()` (`apps/api/src/config/database.config.ts`) passes `{ schema }` dynamically to `PrismaPg`, whereas Prisma 8 binds models to contract namespaces (`db.orm.public.*`). Confirm whether `public`-only binding is acceptable or if dynamic `search_path` support is needed.
- **Already Compatible Prerequisites:** Node.js `>=24.11+` (local `v24.23.0`, Docker/CI `node:24-alpine`; bump `engines.node` in root `package.json` from `>=24.0.0` to `>=24.11.0`), PostgreSQL `>=15` (`postgres:16-alpine` + Neon), `pg.Pool` reuse (`postgres({ pg: pool, contract })`), and clean repository isolation (`PrismaService` + 3 domain repositories).
- **How to Verify Readiness (Monthly Check):**
  1. Check latest `prisma` / `@prisma/orm-postgres` version (target `>= 8.1.0`) and `@sentry/nestjs` release notes for native Prisma 8 `prismaIntegration()` span parity.
  2. Before migrating `main`, run a short spike branch verifying: `prisma contract emit`, `pnpm --filter @repo/api build` (TS7 + `exactOptionalPropertyTypes` + `dist/` JSON asset), `pnpm run typecheck`, `pnpm --filter @repo/api test:integration` (live Postgres + Redis: `23505`/unique race + missing cursor `400` + atomic OTP CTE), Sentry span tree inspection, and Docker `db-migrate` idempotency.
- **Migration Checklist (When All Blockers Clear):**
  1. **Packages & Workspace:** Replace `prisma` / `@prisma/client` / `@prisma/adapter-pg` with `prisma@^8` + `@prisma/orm-postgres` in `apps/api/package.json`; remove unused `@prisma/engines` from `allowBuilds` in `pnpm-workspace.yaml` (confirm with user before editing `allowBuilds`).
  2. **Config, Contract & Neon Baseline:** Rewrite `apps/api/prisma.config.ts` (`definePrismaConfig` + `@prisma/orm-postgres/config`); migrate `apps/api/prisma/schema.prisma` (via `prisma7Schema(...)` or directly to `contract.prisma`, replacing `@updatedAt` on `User` and `ArticleMetrics` with `temporal.UpdatedAt` / `@onUpdate`); sign live Neon DB via `prisma db sign --no-advance-ref` (confirm with user first).
  3. **ORM Layer, Seeds & Tests:** Port `PrismaService` (`postgres({ pg: pool, contract })`, `db.raw.sql`), `AuthRepository` (`createAll(..., { onConflict: 'skip' })`, `updateAll`/`updateAndCount`, `deleteAll`/`deleteAndCount`, `db.transaction`, raw CTE `claimOtpAuthTokenAttempt`), `KnowledgeMetricsRepository` (`.limit`/`.offset`, `.aggregate` count, `upsert` with `conflictOn` + `fns.add`), `SystemEventsRepository` (`.cursor`, `where(all())` safety), `seed.ts`, `seed-admin.ts`, `prisma-error.util.ts`, and Prisma unit-test mocks.
  4. **CI, Turbo & Docker:** Replace `prisma generate` → `prisma contract emit` (`apps/api/package.json`, `.github/actions/setup-workspace/action.yml`, `turbo.json` `outputs`, `docker/api.Dockerfile`) and `prisma migrate deploy` → Prisma 8 migration workflow (`ci.yml`, `docker-compose.yml`, `docker-compose.prod.yml`).
  5. **Docs Sync:** Update `.agents/backend/database-prisma.md`, `apps/api/README.md`, `apps/web/src/app/llms-full.txt/route.ts`, and 3-locale KB article `apps/web/content/this-project/backend-architecture/nestjs-12-esm-prisma-7-sse-graceful-architecture.{en,ru,uk}.mdx`.

---

## Monthly AI Models & Free-Tier Check

Review every **30–60 days** (or immediately whenever a one-shot Telegram `#alerts` notice fires for `HTTP 400/401/403/404`):

- **Added:** `2026-12-29` | **Last Reviewed:** `2026-12-29`
- **Locations:**
  1. `apps/api/src/config/app.config.ts` (`DEFAULT_AI_MODELS`: `groq`, `openRouter`, `cloudflare`, `nvidiaNim`)
  2. `apps/api/src/modules/ai/ai.constants.ts` (`AI_PROVIDER_FATAL_HTTP_STATUSES`, `AI_PROVIDER_FATAL_CIRCUIT_COOLDOWN_MS`, `AI_PROVIDER_ENV_HINT`)
  3. `apps/api/src/modules/ai/services/ai-gateway.service.ts` (`maybeSendFatalProviderAlert`, 24h Redis `SET NX EX 86400` latch)
- **Important Invariant:** Setting `GROQ_MODEL`, `CLOUDFLARE_AI_MODEL`, or `NVIDIA_NIM_MODEL` in Render env enables **30-second hot-swaps without code redeploys**, NOT automatic model upgrades. Only `OPENROUTER_MODEL=openrouter/free` auto-routes across surviving free models.
- **Automated 24/7 Guard:** Non-transient `HTTP 400/401/403/404` responses trip a **`15m` circuit breaker** (instead of `60s`), fail over transparently in `Auto`, and send **1 Telegram `#alerts` message per 24h** naming the broken provider, model slug, and exact Render env var (`429`/`5xx` stay silent to avoid noise).
- **30-Day Manual Audit Checklist:**
  1. Check upstream deprecation/model pages: Groq Deprecations (`console.groq.com/docs/deprecations`), OpenRouter Changelog (`openrouter.ai/docs/changelog`, filter `Breaking`), Cloudflare Workers AI Models (`developers.cloudflare.com/workers-ai/models`), and NVIDIA NIM catalog (`build.nvidia.com`).
  2. Check PostHog `ai_chat_provider_failover` (breakdown by `fromProvider` and `statusCode`) to spot rising `404`/`429` trends.
  3. If a pinned slug is deprecated: (a) hot-swap the Render env var immediately (takes effect on restart, no build needed), then (b) update `DEFAULT_AI_MODELS` in `apps/api/src/config/app.config.ts` and bump `Last Reviewed` here.

---

## Retired Workarounds

- `2026-12-26` — **Storybook 11 + TypeScript 7 Side-by-Side `typescript6` (`packages/ui`)**: removed `@typescript/native` + `@typescript/typescript6` alias from `packages/ui/package.json` after upgrading Storybook to `11.1.0` (native TS `7.1.2` React docgen API verified cleanly across all 18 UI components in `storybook-static/services/core/docgen`, `pnpm --filter @repo/ui typecheck` & `build-storybook` clean).
- `2026-12-13` — **`ws` Security Overrides (`CVE-2026-140009` / `GHSA-37g9-w4hg-h9qr`)**: removed from `pnpm-workspace.yaml` after upgrading to `storybook@11.0.5` and `@next/bundle-analyzer@16.5.1` (`pnpm audit --prod --audit-level=high` clean).
