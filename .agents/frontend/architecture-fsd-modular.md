# FSD-Modular Architecture (`apps/web`, Next.js 16)

File-organization and layer-boundary rules for `apps/web`. Backend architecture is in [.agents/backend/development.md](../backend/development.md).

## 1. Layer Map & Strict Dependency Direction

Classic FSD `pages/` is replaced by Next.js App Router `src/app/`. Dependencies flow strictly top-down:

`app` -> `widgets` -> `features` -> `entities` -> `shared`

Lower layers **never** import from higher layers (`entities` never import `features`; `shared` never imports domain slices).

```text
apps/web/
├── config/                    # Security headers (CSP/HSTS/CORP) & URL origin utils
├── content/                   # Colocated localized MDX articles (*.{en,uk,ru}.mdx)
├── e2e/                       # Playwright POM (fixtures/, pages/, specs/)
├── messages/                  # Domain-split next-intl JSON ({en,ru,uk}/*.json + AGENTS.md)
└── src/
    ├── proxy.ts               # Next.js 16 Edge Proxy (Web Crypto JWT + next-intl)
    ├── instrumentation*.ts    # Server/Edge & Browser Sentry v11 entrypoints
    ├── app/                   # [Layer 1] Thin RSC routes, layouts, metadata & route handlers
    ├── widgets/               # [Layer 2] Composite page blocks (header/, hero-bento/, footer/)
    ├── features/              # [Layer 3] User workflows (auth/, search/, telemetry-stream/, interactive-labs/, kb-sandboxes/)
    ├── entities/              # [Layer 4] Domain models & views (knowledge-article/, knowledge-content/, workfolio-profile/, interactive-lab/, engineering-roadmap/)
    └── shared/                # [Layer 5] Infrastructure (api/, config/, hooks/, i18n/, lib/, providers/, routes/, store/, ui/)
```

**Forbidden flat folders:** Never create `src/components/`, `src/data/`, `src/hooks/`, or `src/lib/`.

## 2. Internal Slice Anatomy (`features/<slice>/`, `entities/<slice>/`)

- **`ui/`** — React presentation components (RSC or Client Components).
- **`hooks/`** — Optional slice-local React hooks extracted strictly to simplify a single slice's component logic and never imported outside that slice (reusable cross-slice client hooks belong in `shared/hooks/`).
- **`queries/`** — **Exclusively** `TanStack Query` fetchers, `queryOptions`, and hooks (`useQuery`/`useMutation`/`useInfiniteQuery`). **Never** place `BroadcastChannel`, `localStorage`, `sessionStorage`, or DOM side effects inside `queries/`.
- **`lib/`** — Pure domain helpers, parsers, validators, and cross-tab synchronizers (e.g. `features/auth/lib/auth-cross-tab-sync.ts`).
- **`__tests__/`** — Co-located unit (`*.test.ts(x)`) and MSW integration (`*.integration.test.tsx`) tests.
- **`shared/hooks/`** — Reusable cross-slice client-only hooks without direct API calls (`use-cached-auth.ts`, `use-track-exploration.ts`).

## 3. FSD Slice Group Pattern (`features/interactive-labs/<slug>/`)

For collections of homogeneous standalone modules (interactive labs):

- Root of the group contains **only** its local `AGENTS.md` and lazy router (`lab-workspace-loader.tsx` using `next/dynamic(..., { ssr: false })`).
- **No barrel `index.ts`** and **no shared flat `ui/` / `lib/` / `__tests__/`** at the group root.
- Each lab lives in `<slug>/{ui,lib,queries,__tests__}` matching URL `/lab/<slug>` and `entities/interactive-lab/catalog/<slug>.ts` 1-to-1. Create optional subfolders only when needed.

## 4. Checklist When Adding New Modules or Routes

1. Place files strictly in the right FSD layer and slice subfolder (`ui/`, `queries/`, `lib/`).
2. If adding an extensionless metadata or proxy route in `src/app/` (`icon.tsx`, `apple-icon.tsx`, `opengraph-image.tsx`, `manifest.ts`, tunnel/proxy routes), exclude it in `config.matcher` inside `apps/web/src/proxy.ts`.
3. Update `apps/web/README.md` only when adding/removing **top-level routes, slices, or architectural mechanisms** (do not maintain per-file leaf listings).
4. Verify: `pnpm run lint:fix`, `pnpm run typecheck`, `pnpm --filter @repo/web test`.
