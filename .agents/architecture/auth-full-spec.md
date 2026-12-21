# Full Production Auth, OAuth, Mail & RBAC (`@repo/shared-schemas`, `apps/api`, `apps/web`)

Single end-to-end contract for authentication, session lifecycle, RBAC guards, Social OAuth, and transactional email. Frontend Edge Proxy / `AuthModal` UX specifics live in [.agents/frontend/security-auth.md](../frontend/security-auth.md).

## 1. Token Model, Password Hashing & `HttpOnly` Cookies

- **Zero LocalStorage JWT:** Tokens are never returned in JSON bodies for `localStorage`.
- **Passwords (`apps/api/src/common/utils/password.util.ts`):** Async `node:crypto.scrypt` (`N=16384, r=8, p=1, keylen=64, maxmem=32MB`, 16B random salt, `timingSafeEqual`; verify upper bounds `N <= 131_720, r <= 16, p <= 4`). Always run dummy `scrypt` via `getDummyPasswordHash()` on unknown emails (anti-enumeration). Never leak `passwordHash` — map users exclusively through `toSessionProfile()`.
- **Zero-PII JWT Payload (`HS256`):** `{ jti, sub: user.id, sid: session.id, displayName, role, iat, exp }`. **`email` never enters the JWT cookie** (returned only in `GET /api/auth/me` JSON). `sub` is the stable identity for PostHog/Sentry/onboarding; `sid` identifies the device session.
- **3 Auth Cookies (issued strictly after `emailVerifiedAt !== null`):**
  1. `kb_access_token`: `HttpOnly`, `Secure` (`isProduction && !isDemoMode`), `SameSite=Lax`, `Path=/`, `15m`.
  2. `kb_refresh_token`: Opaque `<sid>.<32B base64url>`, `HttpOnly`, `Secure`, `SameSite=Lax`, **`Path=/api/auth`**, `7d` (only `SHA-256` hash stored in Redis/`AuthSession`).
  3. `kb_has_refresh`: Non-secret `'1'` (`HttpOnly`, `Path=/`, `7d`) enabling Edge Proxy Silent Refresh.
- **Zero-SQL Revocation (`apps/api/src/redis/redis-keys.ts`):**
  - Per-session: `auth:revoked:<sid>` (`TTL 15m`).
  - User-wide (`reset-password` / `logout-all`): `auth:user:revoked-before:<userId>` (`TTL 15m`, epoch ms; rejects tokens where `iat * 1000 < revokedBeforeMs`).
  - `JwtRolesGuard` enforces fail-closed revocation checks for `ADMIN`.

## 2. RBAC (`GUEST` / `USER` / `ADMIN`) & Environment Isolation

- **`GUEST`:** Unauthenticated; read-only public endpoints (`/api/health`, `/api/capabilities`, `/api/auth/me`, `/api/knowledge/{metrics*,trending}`, `/api/telemetry/{stream,events,stats}`).
- **`USER`:** Verified account (`emailVerifiedAt !== null`); accesses `/knowledge-base*`, `/system-status*`, `/lab*`, metric mutations, onboarding sync.
- **`ADMIN`:** Real `User` with `role = 'ADMIN'` (no static passcode). Login alerts Telegram `#alerts`. Unlocks `/api/telemetry/admin-diagnostics` and `/api/admin/finops/*`.
- **Dev / Demo (`!isProduction || isDemoMode`):** `AuthRepository.seedDevDemoAccountsIfAllowed()` auto-seeds verified `demo@workfolio.dev` (`WorkfolioDemo2026!`, `USER`) and `admin@workfolio.dev` (`WorkfolioAdmin2026!`, `ADMIN`); `MailModule` logs `[DEV MAIL]` OTP/links to console.
- **Cloud Production (`isProduction && !isDemoMode`):** Auto-seed is physically disabled; create admin via `ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm --filter @repo/api seed:admin`; `loadAppConfig()` fails closed if `JWT_SECRET` is missing, `< 32` chars, or equals dev default; `MailModule` degrades to silent `noop` (never logs OTP/tokens to stdout).

## 3. Transactional `MailModule` (`apps/api/src/mail/*`, HTTPS 443 Only)

Render Free blocks outbound SMTP (`25`/`465`/`587`), so `MailModule` (`ConfigurableModuleBuilder`) uses zero-dep `fetch` (`AbortSignal.timeout(5_000)`):

- **`brevo`:** `https://api.brevo.com/v3/smtp/email` (`BREVO_API_KEY` + `MAIL_FROM`, 300 emails/day free) — the only external provider implemented in code (`MAIL_PROVIDER: 'auto' | 'brevo' | 'console'`).
- **`console` (dev/demo only):** Prints `[DEV MAIL]` preview with OTP/URL.
- **`noop` (prod fallback):** Silent warning without leaking OTP/links.
- Localized HTML + plain-text templates (`EN / RU / UK`) in `mail-templates.ts`.

## 4. Auth, OAuth & Onboarding Endpoints (`apps/api/src/modules/auth/*`)

All mutating routes pass `CsrfOriginMiddleware` (strict JSON `Content-Type` + `Origin`/`Sec-Fetch-Site`).

- `POST /api/auth/register` (`5/min`): Creates unverified `User`, merges optional `onboarding`, issues `AuthToken` (`EMAIL_VERIFICATION`, `15m`, `maxAttempts: 5`), sends email, issues **no** cookies.
- `POST /api/auth/verify-email` (`10/min`): Accepts 6-digit OTP (`HMAC-SHA256`) or 32B URL token (`SHA-256`), invalidates token at `>= 5` failed attempts, sets `emailVerifiedAt` + `lastLoginAt`, creates `AuthSession`, sets 3 cookies.
- `POST /api/auth/resend-verification` (`3/min` + `60s` per-email cooldown): Anti-enumeration resend.
- `POST /api/auth/login` (`5/min`): `scrypt` check (dummy hash on miss); `403 EMAIL_NOT_VERIFIED` if unverified; otherwise creates `AuthSession` and sets 3 cookies.
- `POST /api/auth/forgot-password` (`3/min`) & `POST /api/auth/reset-password` (`5/min`): Anti-enumeration reset; updates `passwordHash` + `passwordChangedAt`, revokes all `AuthSession`s, writes `auth:user:revoked-before:<userId>`.
- `POST /api/auth/refresh` (`15/min`): Atomic Lua rotation (`ROTATE_REFRESH_TOKEN_LUA_SCRIPT`) or Prisma CAS; on token reuse revokes entire session family and fires `REFRESH_TOKEN_REUSE_DETECTED` -> Telegram `#alerts` + PostHog.
- `POST /api/auth/logout` & `POST /api/auth/logout-all` (`@Roles(USER, ADMIN)`, `5/min`): Immediate Redis revocation + cookie clear.
- `GET /api/auth/me`: Validates `kb_access_token` + revocation keys; returns `401` when access expired while `kb_has_refresh=1` (triggers client single-flight refresh).
- `GET /api/auth/oauth/{google,github}` & `/callback` (`10/min`, `Cache-Control: no-store, private`): Server-side **Google OIDC** (`openid email`) and **GitHub OAuth 2.0** (`user:email` + primary verified check) using **Authorization Code + PKCE (`S256`)**, single-use Redis `GETDEL` state (`auth:oauth:state:<nonce>`, `10m`) + `HttpOnly` cookie `auth_oauth_state` (`Path=/api/auth/oauth`), redirect sanitization, and **Safe Account Linking** (links to `UserOAuthAccount` only when both provider email and local `User.emailVerifiedAt` are verified; never auto-promotes to `ADMIN`; never stores provider tokens).
- `POST /api/users/me/onboarding/sync` (`@Roles(USER, ADMIN)`, `30/min`): Idempotent merge of `UserOnboardingStep` with server-side timestamp clamping (`[now - 30d, now + 5m]`) and server-computed `onboardingCompletedAt`.

## 5. Rate Limiting & Secret Scrubbing

- Global `ThrottlerGuard`: `60 req/min` per IP via atomic Lua `RedisThrottlerStorage` (In-Memory fallback); external `REDIS_URL` requires `rediss://` TLS in production.
- Sentry `beforeSend` in `apps/api/src/instrument.ts` scrubs cookies, auth/webhook headers, `SENSITIVE_BODY_KEYS`, `SENSITIVE_QUERY_KEYS`, and embedded URL credentials.

## 6. File Ownership & Change-Impact Map

When changing any auth behavior, check every coupled file across layers:

| Concern                         | Files to Update Together                                                                                                                                                                                                                                                           | Notes / Do Not Mix                                                                            |
| :------------------------------ | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------- |
| **DTOs, Cookies & JWT Claims**  | `packages/shared-schemas/src/auth.schema.ts`, `packages/shared-schemas/src/capabilities.schema.ts`                                                                                                                                                                                 | Rebuild `@repo/shared-schemas` immediately after edits                                        |
| **Core Auth & Sessions (API)**  | `apps/api/src/modules/auth/auth.controller.ts`, `apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/modules/auth/auth-crypto.util.ts`, `apps/api/src/modules/auth/guards/jwt-roles.guard.ts`                                                                                | Never return raw `StoredUser`; always map via `toSessionProfile()`                            |
| **OAuth Providers (API)**       | `apps/api/src/modules/auth/oauth/oauth.controller.ts`, `apps/api/src/modules/auth/oauth/oauth-flow.helper.ts`, `apps/api/src/modules/auth/oauth/google-oauth.service.ts`, `apps/api/src/modules/auth/oauth/github-oauth.service.ts`                                                | Keep PKCE `S256` + single-use Redis `GETDEL` state + Safe Account Linking                     |
| **Persistence, Redis & Mail**   | `apps/api/prisma/schema.prisma`, `apps/api/src/prisma/repositories/auth.repository.ts`, `apps/api/src/redis/redis-keys.ts`, `apps/api/src/mail/mail.service.ts`, `apps/api/src/config/app.config.ts`                                                                               | Keep In-Memory fallback parity in `auth.repository.ts`                                        |
| **Edge Proxy & Client Refresh** | `apps/web/src/proxy.ts`, `apps/web/src/shared/lib/edge-jwt.ts`, `apps/web/src/shared/lib/api-client.ts`, `apps/web/src/shared/lib/auth-refresh-coordinator.ts`, `apps/web/src/shared/i18n/app-routes.ts`                                                                           | `proxy.ts` and `edge-jwt.ts` MUST stay pure Web Crypto (`crypto.subtle`, zero Node imports)   |
| **Auth UI & Cross-Tab Sync**    | `apps/web/src/features/auth/auth-modal.tsx`, `apps/web/src/features/auth/auth-modal-loader.tsx`, `apps/web/src/features/auth/queries/use-visitor-profile.ts`, `apps/web/src/features/auth/lib/auth-cross-tab-sync.ts`, `apps/web/src/features/auth/lib/clear-client-auth-state.ts` | Keep `data-ph-no-capture="true"` on auth forms and `replaceState` scrubbing on `/auth/*`      |
| **Scrubbing & Security Docs**   | `apps/api/src/instrument.ts`, `apps/api/src/__tests__/instrument.spec.ts`, `SECURITY.md`                                                                                                                                                                                           | Add any new cookie/header/token/env key to `instrument.ts` and Sentry Global Sensitive Fields |

## 7. Frozen "Do Not Break" Guardrails (Ask Before Changing)

Never weaken or alter these invariants without explicit user approval:

1. **Zero-PII JWT & Cookie-Only Tokens:** Never add `email` to JWT payload; never store tokens in `localStorage`, `Zustand`, or `IndexedDB`.
2. **Strict Cookie Scoping & Verification Gate:** Keep `kb_refresh_token` scoped to `Path=/api/auth`; never issue session cookies before `emailVerifiedAt !== null`.
3. **Fail-Closed Security Controls:** Keep fail-closed `JWT_SECRET` (`>= 32` chars in prod), fail-closed `ADMIN` revocation, `CsrfOriginMiddleware`, dummy `scrypt` anti-enumeration, and Safe Account Linking (never auto-promote to `ADMIN`, never persist third-party OAuth tokens).
4. **Prod vs Dev/Demo Isolation:** Never enable `seedDevDemoAccountsIfAllowed()` or `[DEV MAIL]` OTP logging in `NODE_ENV=production` without `WORKFOLIO_DEMO_MODE=true`.
5. **Single-Flight Refresh Coalescing:** Never bypass `navigator.locks` + 5s `last_refreshed_at` coalescing in `auth-refresh-coordinator.ts` (otherwise waking multiple tabs triggers false `REFRESH_TOKEN_REUSE_DETECTED` and revokes the session).
6. **URL Token Scrubbing:** Keep `window.history.replaceState` before API calls on `/auth/verify-email` and `/auth/reset-password`.

## 8. Mandatory Auth Regression Gate

After **any** edit touching auth, OAuth, cookies, Edge Proxy, or `MailModule`, run:

```bash
pnpm --filter @repo/shared-schemas build
pnpm --filter @repo/shared-schemas test
pnpm --filter @repo/api test
pnpm --filter @repo/api test:e2e
pnpm --filter @repo/web test
```
