# Dependency Maintenance & Upstream Workarounds

Registry of temporary patches, security overrides, and upstream workarounds reviewed every **1-2 months**.

## Monthly AI Check Runbook

1. Run the verification steps for each entry under **Active Workarounds**.
2. **Never remove a workaround blindly:** remove only after confirming the upstream fix is installed, `pnpm audit --prod --audit-level=high` is clean, and `pnpm run typecheck` + targeted tests pass.
3. When retiring an item, remove the workaround from code/config, move a 1-line summary with date to **Retired**, and update `Last Reviewed` on remaining items.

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

## Retired Workarounds

- `2026-12-13` — **`ws` Security Overrides (`CVE-2026-140009` / `GHSA-37g9-w4hg-h9qr`)**: removed from `pnpm-workspace.yaml` after upgrading to `storybook@11.0.5` and `@next/bundle-analyzer@16.5.1` (`pnpm audit --prod --audit-level=high` clean).
