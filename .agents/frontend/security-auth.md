# Frontend Security: Edge Proxy, Auth UX & Env Isolation (`apps/web`)

Frontend auth boundaries, Silent Refresh flow, `AuthModal` invariants, and dev/prod UI isolation. End-to-end token/cookie/OAuth/Mail backend contract is in [.agents/architecture/auth-full-spec.md](../architecture/auth-full-spec.md).

## 1. Next.js 16 Edge Proxy (`apps/web/src/proxy.ts`)

- **Route Boundary (`isProtectedRoutePath` in `apps/web/src/shared/routes/app-routes.ts`):**
  - **Public SEO-indexed:** `/`, `/architecture`, `/cv`, `/privacy`.
  - **Public `noindex`:** `/auth/verify-email`, `/auth/reset-password` (guarded by `isAuthActionTokenRoutePath` / `isValidAuthActionTokenFormat` Edge gate: `307` redirect to localized home with `Cache-Control: no-store, private` on missing/malformed `?token=`, and `Cache-Control: no-store, private` + `Referrer-Policy: no-referrer` on pass-through).
  - **Edge-protected:** `/knowledge-base*`, `/system-status*`, `/lab*`.
- **Matcher Rule:** Explicitly exclude extensionless API/proxy/metadata paths (`api`, `monitoring`, `sentry-tunnel`, `ingest`, `search-index`, `icon`, `apple-icon`, `*opengraph-image*`) and use an explicit static-extension allowlist (never blanket `.*\..*`, so KB slugs containing dots cannot bypass Edge Auth).
- **Edge JWT Verification (`apps/web/src/shared/lib/edge-jwt.ts`):** Native Web Crypto (`crypto.subtle` HS256, zero Node crypto imports), validating `alg`, `sub`, `sid`, `role`, `exp`, `nbf`. Fail-closed in production when `WORKFOLIO_DEMO_MODE !== 'true'`.
- **Expired/Missing `kb_access_token` Handling:**
  - If `kb_has_refresh=1` cookie exists -> **Silent Refresh Bounce** to `/?refresh=access&redirect=...` (`AuthModalLoader` calls `refreshSessionSingleFlight()` -> `POST /api/auth/refresh` and returns seamlessly without opening `AuthModal`).
  - Otherwise -> redirect to `/?unlock=access&redirect=...` opening lazy `AuthModal`.
- **Single-Flight `401` & Cross-Tab Sync (`api-client.ts`, `auth-refresh-coordinator.ts`, `AuthCrossTabSyncBridge`):**
  - Coalesces concurrent `401` refreshes via `navigator.locks` + 5s `last_refreshed_at` window (prevents false refresh reuse when waking multiple tabs).
  - Proactive refresh every `12m` (and on tab visibility return after `>= 10m`).

## 2. `AuthModal`, Dedicated `/auth/*` Pages & Zero-Flicker Logout

- **`AuthModal` (`apps/web/src/features/auth/auth-modal.tsx`, `data-ph-no-capture="true"`):**
  - Thin shell over Radix `Tabs` (`Sign In` / `Sign Up`) + `Verify Email` (6-digit OTP + 60s resend cooldown) + `Forgot Password`, delegating to `ui/forms/*`.
  - **Privacy Notice:** Shown strictly on `Sign Up` (email-only, zero spam, technical `HttpOnly` cookies only).
  - **Zero-CLS `PasswordStrengthMeter`:** 4 segments + fixed `h-4` status line; advisory only (submission minimum enforced by `PasswordSchema`).
  - **Form Reset:** Switching tabs preserves `email` and clears passwords; closing modal resets all forms, errors, and `showPassword` toggles.
  - **Capability-Gated OAuth (`SocialAuthDivider`):** Enables `Google` / `GitHub` buttons from `capabilities.oauthProviders.{google,github}` (full-document navigation to `/api/auth/oauth/{google,github}?redirect=...&locale=...`). Callback `?authError=...` opens `AuthModal` with localized alert.
  - **Open Redirect Guard:** `normalizeAuthRedirectPath` permits only internal protected paths (`/knowledge-base*`, `/system-status*`, `/lab*`).
- **Dedicated `/auth/{verify-email,reset-password}`:** Immediately scrub `?token=` via `window.history.replaceState({}, '', window.location.pathname)` before API call; `data-ph-no-capture="true"`; `robots: { index: false, follow: false }`.
- **Zero-Flicker Atomic Logout:** When logging out from protected routes, call `logoutSession({ skipCacheUpdate: true })` then `window.location.replace(localizedHomePath)` to avoid flashing `GUEST` UI on a protected page and flush in-memory caches.

## 3. Strict Dev/Demo vs Production UI Isolation

- `LocalDevDemoBox` quick-fill accounts (`demo@workfolio.dev`, `admin@workfolio.dev`) render **only** when `GET /api/capabilities` returns `mode === 'development' || mode === 'demo'` — never in `production`.
- External Sentry/PostHog dashboard links in `AdminDiagnosticsCard` render **only** in `production`.
- `ObservabilityIdentityBridge` identifies users strictly by `profile.id` (UUID) and `displayName` — never `email` PII.
