# State Management, Offline Cache & Forms (`apps/web`)

Strict separation between server cache (`TanStack Query v5`), client UI state (`Zustand`), offline storage (`IndexedDB`), and client forms (`React Hook Form` + `Zod`).

## 1. Server State (`TanStack Query v5` in `queries/*.ts`)

All API data (`/api/auth/me`, `/api/capabilities`, `/api/knowledge/*`, `/api/telemetry/*`, `/api/lab/*`, `/api/admin/finops/*`) belongs strictly in `TanStack Query` — **never** in `Zustand`.

- **Mandatory 3-Layer `queries/*.ts` Structure:**
  1. **Standalone Fetcher:** Exported async function (`fetchX(params, signal?)`) using `apiClient` (`apps/web/src/shared/lib/api-client.ts`: Axios, `withCredentials: true`, `allowAbsoluteUrls: false`, `timeout: 16_000ms` > 15s backend timeout, `X-Request-Id`, `AbortSignal`, Zod validation) and typed `ApiEndpointPath` routes.
  2. **Options Factory:** `queryOptions(...)` / `infiniteQueryOptions(...)` defining `queryKey`, `queryFn: ({ signal }) => ...`, and `staleTime` (reused for `prefetchQuery` / `invalidateQueries`). Global `QueryCache.onError` filters `AbortError`/`CancelledError` and reports real 5xx/network failures in production only.
  3. **Thin Hook Controller:** `use*Query` / `use*Mutation` wrapping the options factory.
- **Destructuring Rule (Tracked Properties & React 19 Compiler):**
  - Result objects are recreated each render while action methods (`mutate`, `mutateAsync`, `reset`, `refetch`, `fetchNextPage`) are referentially stable.
  - **Never** pass or spread the whole query object (`{ ...query }` breaks `notifyOnChangeProps: 'tracked'`).
  - Always destructure only needed fields (`const { data, isPending, isError, refetch } = use*Query()`). Use explicit aliases when calling multiple queries in one component.

## 2. Client UI State (`Zustand` Standard)

Use `Zustand` (`apps/web/src/shared/store/*`) strictly for synchronous UI state (modals, `TechRadar` filters, `expandedKbFolders`, `palette`, exploration milestones). **Never** store API responses or JWT tokens in `Zustand`.

1. **Split `State` and `actions`:** Define `DomainState` and `DomainActions` separately (`type DomainStore = DomainState & { actions: DomainActions }`). `actions` stays referentially stable across state changes.
2. **Private Base Store:** Never export `useDomainStoreBase` directly (prevents accidental whole-store `useStore()` subscriptions at the TS level).
3. **Explicit Atomic Hooks + Non-Hook Handle:**
   - Export per-field selectors: `export const usePalette = () => useUIStoreBase((s) => s.palette)`.
   - Export actions hook: `export const useUIActions = () => useUIStoreBase((s) => s.actions)`.
   - Export imperative handle for providers/listeners/tests: `export const uiStore: Pick<StoreApi<UIStore>, 'getState' | 'subscribe'> = { getState: ..., subscribe: ... }`.
4. **React 19 Compiler & SSR Safety:**
   - **Never** use `createSelectors` (`store.use.field()`) — dynamic property hook calls break React Compiler auto-memoization / Rules of Hooks.
   - **Never** read `localStorage`/`sessionStorage` at module top-level during `initialState` — hydrate strictly post-mount via store actions or Zero-FOUC `<head>` script.

## 3. Offline-First `IndexedDB` Persister (`QueryProvider`)

- `apps/web/src/shared/providers/query-provider.tsx` keeps an isolated `QueryClient` per SSR render and a browser singleton `browserQueryClient` across `[locale]` root-layout remounts, restored once via `persistQueryClientRestore` / `persistQueryClientSubscribe` + `IsRestoringProvider` (`idb-keyval`, `gcTime` & `maxAge` = 24h).
- **Security Allowlist (`shouldPersistQueryToIndexedDb`):** Persist **only** successful offline-safe `['knowledge', ...]` queries. **Never** persist auth (`['auth', 'me']`) or live telemetry/system queries (`['telemetry', ...]`, `['system', ...]`) in `IndexedDB`.
- Guard `typeof window.indexedDB === 'undefined'` for `jsdom` tests.

## 4. Client Forms (`React Hook Form` + `Zod`)

- Build all client forms (`AuthModal`, `/auth/*`, settings/filters) with `react-hook-form` + `@hookform/resolvers/zod` using schemas imported from `@repo/shared-schemas` (`LoginSchema`, `RegisterSchema`, `VerifyEmailSchema`, `ForgotPasswordSchema`, `ResetPasswordSchema`).
- Always provide explicit `defaultValues`.
- Avoid top-level `watch()` (triggers full-form re-renders); prefer `useWatch()` scoped to child components.
- Wire controlled `@repo/ui` inputs cleanly via `Controller` or `useController` and `Field` primitives (`Field`, `FieldLabel`, `FieldError`).
- Disable submit buttons while `isSubmitting || mutation.isPending` and handle error/reset states deterministically.
