# Dependency Maintenance & Upstream Workarounds

Registry of temporary patches, security overrides, upstream workarounds, and deferred major upgrades reviewed every **1-2 months**.

## Monthly AI Check Runbook

1. Run the verification steps for each entry under **Active Workarounds** and **Deferred Major Upgrades**.
2. **Never remove a workaround blindly:** remove only after confirming the upstream fix is installed, `pnpm audit --prod --audit-level=high` is clean, and `pnpm run typecheck` + targeted tests pass.
3. When retiring a workaround or completing a deferred upgrade, move a 1-line summary with date to **Retired**, and update `Last Reviewed` on remaining items.

---

## Active Workarounds

### 1. `@nestjs/throttler` CJS/ESM Dual-Package Workarounds (`apps/api`)

- **Added:** `2026-11-28` (updated `2026-12-07`) | **Last Reviewed:** `2026-12-13` (`@nestjs/throttler@6.8.0` is still CommonJS — no `"type": "module"`, no ESM `exports`)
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

### 3. Storybook 11 + TypeScript 7 Side-by-Side `typescript6` (`packages/ui`)

- **Added:** `2026-12-13` | **Last Reviewed:** `2026-12-13`
- **Location:** `packages/ui/package.json` (`"@typescript/native": "npm:typescript@^7.0.2"` + `"typescript": "npm:@typescript/typescript6@^6.0.2"`).
- **Why:** TypeScript 7 (Go native compiler) does not expose the JS Compiler API that Storybook 11 docgen needs for Controls/Docs args tables. Side-by-side TS6 supplies docgen while monorepo `tsc` stays on TS7.
- **How to Verify & Remove:** Check `https://storybook.js.org/docs/configure/integration/typescript#typescript-7`. Temporarily restore `"typescript": "^7.0.2"` in `packages/ui/package.json`, run `pnpm install`, `pnpm --filter @repo/ui typecheck`, `pnpm --filter @repo/ui build-storybook`, and verify Controls/Docs prop tables render without TS7 warnings.

---

## Deferred Major Upgrades

### 1. Prisma ORM 7 → Prisma ORM 8 (`apps/api`, Docker, CI)

- **Added:** `2026-12-26` | **Last Reviewed:** `2026-12-26` (current: `prisma` / `@prisma/client` / `@prisma/adapter-pg` `7.10.1`; upstream: `prisma@8.0.1` GA released `2026-12-22`, PostgreSQL is GA; Prisma 7 remains supported for bug fixes & security patches for **18 months**)
- **Why Deferred (Zero-Degradation Blockers to Wait For):**
  1. **Sentry APM Tracing Parity (`@sentry/nestjs`):** `apps/api/src/instrument.ts` relies on `Sentry.prismaIntegration()`. Prisma 8 removed legacy `PRISMA_INSTRUMENTATION` / `@prisma/instrumentation` hooks, so current `@sentry/nestjs@11.28.0` degrades to missing ORM spans or flat low-level `pg` SQL spans without `prisma:client:operation` model/method trees. **Wait for:** official `@sentry/nestjs` / OTel support for Prisma 8 (`@prisma/orm-postgres`) with full ORM operation span parity.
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
  5. **Docs Sync:** Update `.agents/backend/database-prisma.md`, `apps/api/README.md`, `apps/web/src/app/llms.txt/route.ts`, and 3-locale KB article `apps/web/content/this-project/backend-architecture/nestjs-12-esm-prisma-7-sse-graceful-architecture.{en,ru,uk}.mdx`.

---

## Retired Workarounds

- `2026-12-13` — **`ws` Security Overrides (`CVE-2026-140009` / `GHSA-37g9-w4hg-h9qr`)**: removed from `pnpm-workspace.yaml` after upgrading to `storybook@11.0.5` and `@next/bundle-analyzer@16.5.1` (`pnpm audit --prod --audit-level=high` clean).
