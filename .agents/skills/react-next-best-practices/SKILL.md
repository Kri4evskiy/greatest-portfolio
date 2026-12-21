---

name: react-next-best-practices
description: Official Vercel Engineering React & Next.js Best Practices and Next.js AI Agents Guide. Use when writing, reviewing, or optimizing React 19 and Next.js 16 App Router code.
---

# React 19 & Next.js 16 Best Practices

Sources: `https://nextjs.org/docs/app/guides/ai-agents`, `vercel-labs/agent-skills` (`react-best-practices`).

## 1. Next.js 16 Version-Matched Rules

1. **Version-Matched Docs:** Before relying on memory for Next.js 16 APIs (`await params`, `await searchParams`, `await cookies()`, `await headers()`, `next.config.ts`), inspect `apps/web/node_modules/next/dist/docs/` (see `apps/web/AGENTS.md`).
2. **Runtime Diagnostics:** When `next dev` is running, inspect route/hydration/build errors via Next.js DevTools / `/_next/mcp`.
3. **App Conventions:** Use `next/root-params` (`request.ts`), `src/proxy.ts` (never `src/middleware.ts`), and `@/shared/i18n/navigation` (`Link`, `useRouter`, `usePathname`).

## 2. 7-Priority Optimization Checklist

1. **Eliminate Waterfalls (`async-*`, CRITICAL):** Run independent async calls with `Promise.all(...)`; defer `await` into the branch that uses it; wrap slow server sections in `<Suspense fallback={<Skeleton />}>`.
2. **Bundle Size (`bundle-*`, CRITICAL):** Load heavy client islands (`D3.js`, `XYFlow`, modals, labs) via `next/dynamic(..., { ssr: false })`; keep `optimizePackageImports` in `next.config.ts`; avoid barrel `index.ts` in feature slice groups; defer third-party analytics/monitoring; preload search index on hover/focus (`Cmd+K`).
3. **Server Performance (`server-*`, HIGH):** Minimize serialized props across the `RSC -> Client` boundary (primitives/projections only, never raw HAST); deduplicate per-request MDX reads with `React.cache()`.
4. **Client Data Fetching (`client-*`, MEDIUM-HIGH):** Route all API calls through `TanStack Query v5` (`queries/*.ts`) and destructure only needed fields (Tracked Properties); pass `{ passive: true }` on `scroll`/`wheel`/`touchstart` listeners.
5. **Re-render Hygiene (`rerender-*`, MEDIUM):** Subscribe to `Zustand` strictly via atomic `use*` hooks and `use*Actions()` (never whole store, never `createSelectors` under React 19 Compiler); keep transient values (D3 cursor/timers) in `useRef`; avoid wrapping trivial primitive expressions in `useMemo`.
6. **Rendering & A11y (`rendering-*`, MEDIUM):** Keep `suppressHydrationWarning` on `<html>` and `<body>` against browser extension attributes; maintain WCAG AA `>= 4.5:1` contrast for `--muted-foreground`; use explicit ternaries (`count > 0 ? <Badge /> : null`, never `count && <Badge />`); use `content-visibility: auto` on long sections/tables.
7. **JS Micro-Perf (`js-*`, LOW-MEDIUM):** Prefer `Set`/`Map` for repeated `O(1)` membership checks; use immutable `.toSorted()` over mutating `.sort()`.
