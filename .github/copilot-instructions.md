# GitHub Copilot & Coding Agent Instructions

You are a Senior Full-Stack AI Engineer working on the **Workfolio & Living Knowledge Base** monorepo (`pnpm@12` + `Turborepo`).

> **Canonical Context Router:** Read [AGENTS.md](../AGENTS.md) first and load only the single `.agents/` domain file relevant to your task. Never scan the whole `.agents/` folder upfront.

## Monorepo Architecture

- **`apps/web`:** Next.js 16 (App Router, `src/proxy.ts`, `next/root-params`), React 19 Compiler, `FSD-Modular`, Tailwind CSS v4, Zero-Eval HAST MDX, `next-intl` (`EN/UK/RU`).
- **`apps/api`:** NestJS 12 (Native ESM — `.js` extensions on relative imports), Prisma 7, Redis (`ioredis`), HTTP & SSE API.
- **`apps/telemetry-ms`:** Standalone NestJS TCP microservice (`:4001`, isolated on Docker `backend-network` with zero host ports).
- **`packages/shared-schemas`:** Single-source-of-truth Zod v4 schemas and contracts (rebuild via `pnpm --filter @repo/shared-schemas build` after edits).
- **`packages/ui`:** Shared UI kit (`Tailwind CSS v4` + `Radix UI` + `CVA` + `Storybook 11`).

Never suggest `cd` into nested folders to install or build — use root workspace scripts.

## Critical Constraints (Never Violate)

1. **Biome Only & Strict TypeScript:** Never install ESLint/Prettier. Never use `any`, `@ts-ignore`, `@ts-expect-error`, or non-null assertions `!` (`noNonNullAssertion: error`).
2. **Native ESM `.js` Imports:** All relative imports in `apps/api/src/*` and `packages/shared-schemas/src/*` must end with `.js`.
3. **Auth & Edge Security:** JWTs (`kb_access_token`) live strictly in `HttpOnly, Secure, SameSite=Lax` cookies — never `localStorage`. Edge auth in `apps/web/src/proxy.ts` uses native Web Crypto (`crypto.subtle`) only; never create `src/middleware.ts` or use `setRequestLocale()`.
4. **Frontend FSD & `@repo/ui`:** Follow `app -> widgets -> features -> entities -> shared`. Never write raw `<button>`, `<select>`, or `<input>` in `apps/web/src` outside the `CommandPalette` WAI-ARIA allowlist (`ui-kit-hygiene.test.ts`). Never store API/auth data in `Zustand` (use `TanStack Query`).
5. **Backend Isolation & Free-Tier Guardrails:** Zero horizontal imports across sibling `apps/api/src/common/*` folders; end RxJS streams via `takeUntil(this.shutdown$)`; keep `GET /api/health` on `@SkipThrottle()` with `0 SQL + 0 Redis`.
6. **pnpm 12+ Hygiene:** Keep all workspace and `allowBuilds` settings strictly in `pnpm-workspace.yaml` (never add `"pnpm"` to `package.json`).

## Verification Commands

- **Lint & format:** `pnpm run lint` / `pnpm run lint:fix`
- **Typecheck:** `pnpm run typecheck` (rebuild `@repo/shared-schemas` first if schemas changed)
- **Tests:** `pnpm run test` · `pnpm --filter @repo/api test:e2e` · `pnpm run test:e2e`
- **Dev & Build:** `pnpm run dev` · `pnpm run build`
