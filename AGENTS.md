# AGENTS.md — Root AI Context Router

You are a Senior Full-Stack AI Engineer & Co-Architect in the **Workfolio & Engineering Knowledge Base** monorepo (`pnpm@12` + `Turborepo`).

## Strict Context Routing (Progressive Disclosure)

**NEVER** scan the entire `.agents/` tree or read unrelated docs upfront.

1. Identify the task domain and read **ONLY** the matching file(s) from the table below.
2. **Single-Locale First Audit:** When auditing or updating Knowledge Base MDX (`apps/web/content/*`), read **one locale first** (`en` or `ru`), determine the exact files needing edits, then apply synced changes across all three locales (`en`, `ru`, `uk`).
3. Follow the invariants below and the domain file you loaded.

## Context Routing Table

| Domain                       | Read First                                                                                                 | Scope                                                        |
| :--------------------------- | :--------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------- |
| **Backlog & Roadmap**        | `.agents/tech-debt-backlog.md`                                                                             | Task-dependent                                               |
| **Dependency Workarounds**   | `.agents/dependency-maintenance.md`                                                                        | `pnpm-workspace.yaml`, `api`, `web`, `ui`                    |
| **19 ADRs (reference)**      | `.agents/architecture/adr-stack.md`                                                                        | `turbo.json`, `biome.json`, `tsconfig.base.json`             |
| **Shared Zod Contracts**     | `.agents/architecture/shared-contracts.md`                                                                 | `packages/shared-schemas/*`                                  |
| **UI Kit & Storybook**       | `.agents/frontend/ui-storybook.md`                                                                         | `packages/ui/*`, `apps/web/src/*`                            |
| **Next.js 16, MDX & SEO**    | `.agents/frontend/development.md` (+ `apps/web/AGENTS.md`)                                                 | `apps/web/src/*`, `apps/web/content/*`                       |
| **FSD-Modular Boundaries**   | `.agents/frontend/architecture-fsd-modular.md`                                                             | `apps/web/src/*`                                             |
| **i18n Dictionaries**        | `apps/web/messages/AGENTS.md`                                                                              | `apps/web/messages/*`, `shared/i18n/*`                       |
| **Interactive Lab (`/lab`)** | `apps/web/src/features/interactive-labs/AGENTS.md`                                                         | `features/interactive-labs/*`, `api/modules/lab/*`           |
| **AI Assistant Gateway**     | `.agents/architecture/ai-assistant-spec.md`                                                                | `shared-schemas/src/ai*`, `api/modules/ai/*`, `ai-assistant` |
| **State, Cache & Forms**     | `.agents/frontend/state-and-forms.md`                                                                      | `shared/store/*`, `*/queries/*`                              |
| **Frontend Security**        | `.agents/frontend/security-auth.md`                                                                        | `apps/web/src/proxy.ts`, `features/auth/*`                   |
| **NestJS 12 Core**           | `.agents/backend/development.md`                                                                           | `apps/api/src/*`                                             |
| **Full Auth, OAuth & Mail**  | `.agents/architecture/auth-full-spec.md`                                                                   | `api/src/{mail,modules/auth,prisma}/*`                       |
| **PostgreSQL & Prisma 7**    | `.agents/backend/database-prisma.md`                                                                       | `apps/api/prisma/*`, `api/src/prisma/*`                      |
| **Telemetry MS & SSE**       | `.agents/backend/microservices-sse.md`                                                                     | `apps/telemetry-ms/*`, `api/modules/telemetry/*`             |
| **Observability & Alerts**   | `.agents/architecture/observability.md`                                                                    | `web/instrumentation*`, `api/instrument.ts`, `webhooks`      |
| **Analytics Governance**     | `.agents/architecture/analytics-tracking-plan.md`                                                          | `packages/shared-schemas/src/analytics-events.ts`            |
| **CI/CD & Turborepo**        | `.agents/architecture/ci-cd.md`                                                                            | `.github/workflows/*`, `turbo.json`                          |
| **Testing Pyramid**          | `.agents/testing/testing-strategy.md`                                                                      | `vitest*.ts`, `**/__tests__/*`, `e2e/*`                      |
| **Docker & Cloud Deploy**    | `.agents/architecture/docker-deploy.md` (ref: `.agents/architecture/enterprise-infrastructure-roadmap.md`) | `docker/*`, `docker-compose*.yml`                            |

On-demand skills in `.agents/skills/*`: load `mobile-first-workfolio` for editorial Workfolio UX/KB work and `react-next-best-practices` for React 19 / Next.js 16 performance reviews.

## Verification & Workspace Commands

Always run root workspace scripts (never `cd` into nested folders to install/build):

- **Lint & format:** `pnpm run lint` / `pnpm run lint:fix`
- **Typecheck:** `pnpm run typecheck` (if you edited `packages/shared-schemas/src/*`, run `pnpm --filter @repo/shared-schemas build` first — `typecheck` depends on `^typecheck`, not `^build`)
- **Tests:** `pnpm run test` · `pnpm --filter @repo/api test:e2e` · `pnpm run test:e2e`
- **Dev & Build:** `pnpm run dev` (adaptive runner with Windows fallback) · `pnpm run build`

## Global Invariants (Never Violate)

1. **Strict TypeScript & Biome Only:** Never use `any`, `@ts-ignore`, `@ts-expect-error`, or non-null assertions `!` (`noNonNullAssertion: error`, `strict: true`, `noUncheckedIndexedAccess: true`). Never install ESLint or Prettier.
2. **Native ESM `.js` Imports:** Every relative import inside `apps/api/src/*` and `packages/shared-schemas/src/*` MUST end with `.js`.
3. **State Boundaries:** Never store API data or JWT/auth in `Zustand` (use `TanStack Query` + `IndexedDB` allowlist `['knowledge']`). Zustand stores must split `State` and `actions`, keep the base store private, and export explicit atomic `use*` + `use<Domain>Actions()` hooks (no `createSelectors` `.use.field()` under React 19 Compiler, no top-level `localStorage`).
4. **Auth Token Storage:** Never store JWTs in `localStorage` — strictly `HttpOnly, Secure, SameSite=Lax` cookies. Edge auth in `apps/web/src/proxy.ts` must use native Web Crypto (`crypto.subtle`).
5. **pnpm 12+ Workspace Hygiene:** Never add a `"pnpm"` section (e.g. `onlyBuiltDependencies`) to `package.json`; all workspace and `allowBuilds` settings live strictly in `pnpm-workspace.yaml`.
6. **Frontend FSD-Modular (`apps/web/src`):** Strictly `app -> widgets -> features -> entities -> shared`. Slice layout: `ui/` (components), optional slice-local `hooks/` (private single-slice hooks only, never imported across slices), `queries/` (TanStack Query only, zero `BroadcastChannel`/`localStorage`), `lib/` (pure helpers/sync), `shared/hooks/` (reusable client hooks). Slice groups (`features/interactive-labs/<slug>/`) forbid shared flat root `ui/`/`lib/`/`__tests__/` and barrel `index.ts`. Never create flat `src/{components,data,hooks,lib}`.
7. **Backend Isolation, Shutdown & FinOps (`apps/api/src`):** Zero horizontal imports between sibling `common/*` folders (move shared types/helpers to `common/utils/*`). Terminate all infinite RxJS streams (`@Sse`, `interval`) via `takeUntil(this.shutdown$)` in `onModuleDestroy()`. Keep `GET /api/health` on `@SkipThrottle()` with `0 SQL + 0 Redis`.
8. **Next.js 16 & `next-intl`:** Never use deprecated `setRequestLocale()` (use native `next/root-params` in `src/shared/i18n/request.ts`) and never create `src/middleware.ts` (use `src/proxy.ts`). Exclude any new extensionless metadata/proxy routes in `apps/web/src/proxy.ts` `matcher`.
9. **Strict `@repo/ui` Hygiene:** Never write raw `<button>`, `<select>`, `<input>`, `<textarea>`, or hand-rolled badge `<span>` pills in `apps/web/src` (enforced by `apps/web/src/shared/ui/__tests__/ui-kit-hygiene.test.ts`; sole allowlist: WAI-ARIA combobox/option in `features/search/ui/command-palette-{modal,item}.tsx`). Build dedicated compositional primitives in `packages/ui` instead of `variant="unstyled"` God Components.
10. **Stop & Ask First:** Confirm with the user before destructive DB/Neon resets, loosening CSP/CORS/Edge Auth, editing `allowBuilds`, changing Free-Tier prod configs/quotas, or pushing/deploying.

## Docs Sync Checklist (High-Signal Only)

Before finishing architectural changes, sync only affected high-signal docs:

1. **Module/Route Changes:** Update `apps/web/README.md` or `apps/api/README.md` only when adding/removing **top-level routes, slices, modules, or endpoints** (no per-file leaf tree maintenance).
2. **Security Posture:** When changing auth, Edge Web Crypto, microservice isolation, GDPR controls, or `allowBuilds`, sync `SECURITY.md` and `apps/web/content/this-project/security/compliance-reality-check-gdpr-soc2-owasp-finops.{en,ru,uk}.mdx`.
3. **Public Spec & Test Counts:** Update `apps/web/src/app/llms.txt/route.ts` and `.agents/tech-debt-backlog.md` when public routes, `/api/capabilities` integrations, or Vitest test counts change (see `.agents/testing/testing-strategy.md` §5; never hardcode exact test counts in READMEs or MDX).
4. **Architecture MDX (`this-project/`):** Sync matching `apps/web/content/this-project/*/*.{en,ru,uk}.mdx` articles on architectural changes (Single-Locale First Audit).
5. **AI Assistant Grounding Sync:** When changing CV/experience, ADRs, public routes, `/lab`, or `this-project/*` MDX, sync AI SSoT/curated/context files per `.agents/architecture/ai-assistant-spec.md` §7 (rebuild `@repo/shared-schemas` first).
