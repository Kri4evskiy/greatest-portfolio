# Enterprise Testing Strategy (`Vitest` + `MSW v3` + `Supertest` + `Playwright`)

Single source of truth for writing, structuring, and debugging tests across the monorepo (strictly **no Jest / `ts-jest`** — stack uses `TypeScript 7` + `NestJS 12 Native ESM`).

## 1. 4-Tier Testing Pyramid

- **Unit (`*.test.ts(x)` / `*.spec.ts`, co-located in `**/__tests__/`):** Pure logic, Zod schemas, stores, routing, env config, NestJS services with mocked deps, and hygiene guards (`ui-kit-hygiene.test.ts`, `messages-parity.test.ts`, `lab-registry.test.ts`, `agents-docs-hygiene.test.ts`).
- **Frontend Integration (`apps/web/src/**/__tests__/*.integration.test.tsx`):** Tests `Component -> TanStack Query -> apiClient -> MSW v3`. **Never** mock `useQuery`/`useMutation` directly — intercept strictly at the HTTP boundary via `msw/node`.
- **Backend HTTP E2E (`apps/api/test/*.e2e-spec.ts`):** Boots real `AppModule` via shared `configureApp` (In-Memory fallback) + `supertest`.
- **Backend Live Integration (`apps/api/test/*.integration-spec.ts`):** Runs against real `PostgreSQL 16` + `Redis 7` (CI `db-integration` job).
- **Full-Stack Browser E2E (`apps/web/e2e/specs/*.spec.ts`):** Chromium against production builds of `api` + `web` (`WORKFOLIO_DEMO_MODE=true`), POM (`e2e/pages/*.page.ts`) + `e2e/fixtures/app.fixture.ts` (auto-fails on `console.error`, `pageerror`, HTTP `>= 500`).

## 2. Playwright Rules (`data-testid` Zero-Cruft & Radix UI)

- **Selectors (`data-testid` only):** Always locate elements via `page.getByTestId('...')`. Never use CSS classes, tag paths, or localized text (`getByRole(..., { name: 'Submit' })` breaks on `EN/UA/RU` and copy changes).
- **Zero-Cruft Policy:** Add `data-testid` **only** to elements used by actual Playwright tests; remove unused `data-testid` attributes whenever tests change.
- **Radix UI Portals & Animations:** `DialogContent`/`PopoverContent`/`TooltipContent` render in `document.body` outside parent DOM — always query from `page.getByTestId(...)`. Wait for `toBeVisible()` + `toHaveAttribute('data-state', 'open')` before interacting and `toBeHidden()` after submit. **Never** use `page.waitForTimeout(...)`.
- **`test.step(...)` & Parallelism:** Wrap user steps in `test.step(...)`; mark shared In-Memory API state suites `test.describe.configure({ mode: 'serial' })`; use conditional spread `...(process.env.CI ? { workers: 2 } : {})` for `exactOptionalPropertyTypes: true`.
- **Windows + Node 24 Happy Eyeballs:** `apps/web/playwright.config.ts` MUST keep `NODE_OPTIONS: '--dns-result-order=ipv4first --no-network-family-autoselection'` for Next.js `webServer` so `/api/*` proxies to IPv4 `127.0.0.1:4000` instead of failing on `::1`.

## 3. Vitest Nuances (Frontend & Backend)

- **Explicit Imports:** Always `import { describe, expect, it, vi } from 'vitest'` (no `globals: true`). All configs enforce `clearMocks: true`, `unstubEnvs: true`, `unstubGlobals: true`.
- **Native ESM Configs (`configLoader: 'native'`):** Packages without `"type": "module"` (repo root, `apps/web`) use `.mts` (`vitest.config.mts`, `apps/web/vitest.config.mts`) so Node 24 / Vite native loaders treat them as ESM without altering Next.js CJS defaults; `"type": "module"` packages (`apps/api`) use explicit `.ts` extensions (`./vitest.base.ts`) in Vitest configs.
- **Build Exclusions:** `packages/shared-schemas/tsconfig.build.json` and `apps/api/tsconfig.build.json` exclude `**/*.test.ts`, `**/*.spec.ts`, and `test/`.
- **Frontend (`apps/web`):**
  - Default environment is `jsdom` for React/DOM/store/Axios tests; add `// @vitest-environment node` on line 1 of pure logic, FS, Route Handler, and hygiene `.test.ts` files to skip `jsdom` startup.
  - Resolve filesystem paths via `fileURLToPath(new URL(..., import.meta.url))` instead of `process.cwd()` so root `pnpm exec vitest run` succeeds regardless of working directory.
  - `apps/web/vitest.setup.ts` registers explicit `afterEach(() => { cleanup() })`.
  - **MSW v3 API:** Uses `onUnhandledFrame: 'error'` (replaces v2 `onUnhandledRequest`).
  - Always create fresh `makeQueryClient()` in tests (never reuse browser singleton).
  - Cancellation tests: wait for MSW request start -> `unmount()` + `cancelQueries()` -> await `client.isFetching() === 0` -> assert `captureClientException`.
- **Backend (`apps/api`, `apps/telemetry-ms` — Native ESM + SWC):**
  - `apps/api/vitest.base.ts` uses `unplugin-swc` (`legacyDecorator: true`, `decoratorMetadata: true`), `.js -> .ts` resolver plugin, `vitest.setup.ts` (`import 'reflect-metadata'`), and **`pool: 'forks'`** (required for NestJS / Prisma Wasm / `vi.stubEnv`).
  - **`SWC_NATIVE_BINDING_CACHE` (Windows `MAX_PATH`):** Defaults to `.turbo/swc` and is passed via `passThroughEnv` in `turbo.json` (not `globalEnv`).
  - Import Supertest as default (`import request from 'supertest'`) and always call `await app?.close()` in `afterAll`.

## 4. Commands

```bash
pnpm run test                              # All Unit & Integration tests via Turborepo
pnpm run test:coverage                     # V8 coverage across workspaces
pnpm run test:ui                           # Vitest UI on http://localhost:5124/__vitest__/
pnpm --filter @repo/api test:e2e           # Backend HTTP E2E (Supertest, In-Memory)
pnpm --filter @repo/api test:integration   # Backend Live Postgres + Redis Integration
pnpm run build && pnpm run test:e2e        # Full-Stack Playwright E2E against prod builds
```

## 5. Test Count Zero-Drift Rule

1. Keep exact Vitest file/test counts strictly in **two places only**: `apps/web/src/app/llms-full.txt/route.ts` and `.agents/tech-debt-backlog.md` (Production Baseline line).
2. After adding/removing tests, run `pnpm run test`, sum `Test Files` and `Tests` across `@repo/shared-schemas`, `@repo/telemetry-ms`, `@repo/api`, and `@repo/web`, and update both files in the same commit.
3. Never hardcode exact test counts in `README.md`, `apps/*/README.md`, `engineering-roadmap.ts`, or `.mdx` articles.
