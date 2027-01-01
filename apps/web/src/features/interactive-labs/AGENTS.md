# Engineering Lab (`/[locale]/lab/*`) — Local AI Playbook

Invariants for adding and maintaining interactive labs without bundle bloat or architectural drift.

## Entry Points

| What to change                                          | Location                                                                                                    |
| :------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------- |
| Metadata, `tier`, `relatedArticlePaths`, 4-part `guide` | `apps/web/src/entities/interactive-lab/catalog/<slug>.ts` -> register in `lab-registry.ts`                  |
| Lazy client mount (`ssr: false`)                        | `apps/web/src/features/interactive-labs/lab-workspace-loader.tsx`                                           |
| Lab UI, hooks, engines, workers, tests                  | `apps/web/src/features/interactive-labs/<slug>/{ui,lib,queries,__tests__}/*`                                |
| Translations (`EN / RU / UK`)                           | `apps/web/messages/{en,ru,uk}/lab.json` (namespace `EngineeringLab`)                                        |
| Shared Zod schemas (`live-backend`)                     | `packages/shared-schemas/src/lab/<domain>-lab.schema.ts` -> `lab/index.ts` (rebuild `@repo/shared-schemas`) |
| NestJS API (`live-backend`)                             | `apps/api/src/modules/lab/*` + keys in `apps/api/src/redis/redis-keys.ts`                                   |

## Slice Group Layout (1 folder = 1 `<slug>`)

```text
apps/web/src/features/interactive-labs/
├── AGENTS.md                           # This playbook
├── lab-workspace-loader.tsx            # Single next/dynamic({ ssr: false }) router (no barrel index.ts)
└── <slug>/                             # Matches URL /lab/<slug> & catalog/<slug>.ts 1-to-1
    ├── ui/                             # React components & lab-local hooks
    ├── lib/                            # (optional) Pure TS engines & Web Workers (no React)
    ├── queries/                        # (optional) TanStack Query hooks for live-backend labs
    └── __tests__/                      # (optional) Lab-specific unit/integration tests
```

Create `lib/`, `queries/`, `__tests__/` only when needed.

## 7 Mandatory Invariants

1. **Bundle & RSC Isolation:** Mount every lab strictly via `next/dynamic(..., { ssr: false })` in `lab-workspace-loader.tsx` (`0 KB` leaked to `/knowledge-base`). **No barrel `index.ts`** in `entities/interactive-lab/`, `features/interactive-labs/`, or `<slug>/`.
2. **Zero-JS Guide:** Every `catalog/<slug>.ts` entry must populate `guide` (`howItWorks`, `whatToTry`, `scopeBoundaries`, `keyTakeaway` in `en`/`ru`/`uk`) rendered by server `<LabGuideAccordion />`.
3. **Honest `KB <-> Lab` Links:** Add only genuinely relevant articles to `relatedArticlePaths`; leave `[]` if none exist (right sidebar auto-hides). Never render internal wave labels in UI.
4. **Vertical Decomposition & `@repo/ui`:** Never create shared flat `ui/`, `lib/`, or `__tests__/` at the `interactive-labs/` root. Split large labs into `<slug>/ui/*` subsections, pure testable engines in `<slug>/lib/*`, and queries in `<slug>/queries/*`. Use only `@repo/ui` primitives and semantic tokens (no raw `<select>`/`<input>`, no `emerald-*`/`amber-*`).
5. **Security & Free-Tier (`live-backend`):** `/lab*` is Edge-protected (`proxy.ts`) and excluded from `sitemap.ts`. Endpoints in `apps/api/src/modules/lab/` require `@UseGuards(JwtRolesGuard)`, `@Roles(ROLES.USER, ROLES.ADMIN)`, `@Throttle`, `Cache-Control: no-store`, and external feeds must use 60s Redis Cache-Aside + timeout + Circuit Breaker + fallback.
6. **Verification:** Run `lab-registry.test.ts` (validates `relatedArticlePaths` across all 3 locales), `messages-parity.test.ts`, `ui-kit-hygiene.test.ts`, and engine/API tests.
7. **Editorial Lab UI & Border Diet:** Use unified hairline KPI strips (`gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60`), calm control bars (`bg-surface-subtle/40 border-border/60`), `tabular-nums` on all live counters/timings, and left status rails (`border-l-2`) instead of nested `bg-card` boxes or 4-sided colored borders.
