# CI/CD Pipeline (`GitHub Actions` + `Turborepo`)

Single source of truth for GitHub Actions workflows and quality gates.

## 1. Files & Composite Action

- `.github/workflows/ci.yml` — Main 8-job quality pipeline (`push`/`pull_request` on `main`, `workflow_dispatch`; `permissions: contents: read`).
- `.github/workflows/security-audit.yml` — Weekly (`0 6 * * 1`) `pnpm audit --prod --audit-level=high` + `docker compose config --quiet` (no `node_modules` install).
- `.github/workflows/api-keep-alive.yml` — Manual `workflow_dispatch` only (`permissions: {}`, no `checkout`, `API_HEALTH_URL` repo variable). Do **not** add `schedule: cron` (keep-alive runs on external `cron-job.org`).
- `.github/dependabot.yml` — Weekly grouped updates for `npm` and `github-actions`.
- `.github/actions/setup-workspace/action.yml` — Shared workspace bootstrap (`pnpm` from `packageManager`, Node 24, pnpm store cache, `pnpm install --frozen-lockfile`, optional `prepare-codegen`).

## 2. 8-Job DAG (`.github/workflows/ci.yml`)

```text
  [lint] (Biome + actionlint) ──────────┐
  [typecheck] (TS 7 + codegen) ─────────┼──▶ [build] (.turbo + .next/cache) ──▶ [e2e] (Playwright Chromium)
                                        └──▶ [storybook] (@repo/ui Storybook 11)
  [unit-tests] (Vitest + API HTTP E2E)   ──▶ Stage 1 parallel
  [db-integration] (Postgres + Redis)    ──▶ Stage 1 parallel
  [security] (Compose + pnpm audit)      ──▶ Stage 1 parallel (no node_modules)
```

| Job              | Purpose                                 | `needs`                      | `fetch-depth`          | Setup                    | PR vs `main`                                                   |
| :--------------- | :-------------------------------------- | :--------------------------- | :--------------------- | :----------------------- | :------------------------------------------------------------- |
| `lint`           | Biome (`noImportCycles`) + `actionlint` | —                            | `'1'`                  | Deps                     | `pnpm run lint` + workflow lint                                |
| `security`       | Both Compose files + `pnpm audit`       | —                            | `'1'`                  | **No deps**              | `docker compose config -q` + prod audit (`high`)               |
| `typecheck`      | Strict `tsc --noEmit`                   | —                            | PR `'0'`, `main` `'1'` | Deps + `prepare-codegen` | PR: `--affected` (`TURBO_SCM_BASE`); `main`: full              |
| `unit-tests`     | Vitest + `@repo/api test:e2e`           | —                            | PR `'0'`, `main` `'1'` | Deps + `prepare-codegen` | PR: `turbo run test --affected` + API E2E; `main`: full        |
| `db-integration` | Live Postgres 16 + Redis 7 integration  | —                            | `'1'`                  | Deps + `prepare-codegen` | `prisma migrate deploy` + `@repo/api test:integration`         |
| `build`          | Production build via Turborepo          | `lint`, `typecheck`          | PR `'0'`, `main` `'1'` | Deps                     | PR: `--affected`; `main`: full + `.turbo`/`.next/cache`        |
| `storybook`      | Build `@repo/ui` Storybook 11           | `lint`, `typecheck`          | PR `'0'`, `main` `'1'` | Deps                     | PR: `--affected`; `main`: `build-storybook`                    |
| `e2e`            | Playwright Chromium against prod builds | `lint`, `typecheck`, `build` | `'1'`                  | Deps + Chromium cache    | `pnpm --filter @repo/web test:e2e` (uploads report on failure) |

## 3. Critical CI Invariants & Pitfalls

1. **Concurrency:** `group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.run_id }}` with `cancel-in-progress: ${{ github.event_name == 'pull_request' }}`. PRs cancel stale runs; `main` never drops queued commits.
2. **String `'0'` for `fetch-depth`:** In GitHub Actions expressions, numeric `0` is falsy — always write `fetch-depth: ${{ github.event_name == 'pull_request' && '0' || '1' }}` and pass `TURBO_SCM_BASE="${{ github.event.pull_request.base.sha }}"` for `--affected`.
3. **No `paths:` Filters on Required Jobs:** Using `paths:` leaves Branch Protection checks stuck in _Waiting_ and misses cross-package impact from `packages/shared-schemas`. Rely on Turborepo `--affected` + `globalDependencies` in `turbo.json`.
4. **`prepare-codegen: 'true'`:** Required before `typecheck` / `unit-tests` / `db-integration` on fresh runners (`@repo/shared-schemas build`, `prisma:generate`, `next typegen`) because `typecheck` depends on `^typecheck`, not `^build`.
5. **Action Versions & Supply Chain:** Keep actions unified on `actions/checkout@v7` (`persist-credentials: false`), `actions/setup-node@v7`, `pnpm/action-setup@v6`, `actions/cache@v6`, `actions/upload-artifact@v7`, `LEFTHOOK: 0`, and `pnpm-workspace.yaml` `allowBuilds`.
