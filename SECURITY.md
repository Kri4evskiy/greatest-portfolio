# Security Policy

## 🛡️ Architecture & Security Model

This repository implements a multi-tier, zero-trust security architecture designed for high integrity, minimal PII collection, and strict separation between **Local Dev / Demo Mode** and **Cloud Production**:

### 1. Authentication Architecture (`Email + Password`, Strict Verification & Multi-Device Sessions)

- **Async `scrypt` Password Hashing (`apps/api/src/common/utils/password.util.ts`):** Passwords are hashed with Node.js built-in async `crypto.scrypt` (`N=16384`, `r=8`, `p=1`, `keylen=64`) and a random 16-byte salt (`scrypt$16384$8$1$<salt>$<hash>`), verified in constant time via `crypto.timingSafeEqual`. `ADMIN_SECRET_PASSCODE` has been completely removed — `ADMIN` accounts are real DB-backed `User` records (`role: ADMIN`).
- **Strict Email Verification & Single-Use Tokens (`AuthToken`):** New registrations create an unverified account (`emailVerifiedAt: null`) and issue **zero cookies** until verified via either a 6-digit numeric OTP or a 32-byte single-use magic link (`SHA-256` hashed in DB, `15m` TTL, **max 5 failed attempts** before forced invalidation). Verification and reset URLs immediately scrub `?token=` from browser history via `window.history.replaceState({}, '', window.location.pathname)`, carry `robots: { index: false, follow: false }` plus `data-ph-no-capture="true"`, and both Sentry (`beforeSend`) and PostHog (`before_send` + `PostHogPageView`) share `apps/web/src/shared/lib/url-redaction.ts` to strip query strings on `/auth/reset-password` and `/auth/verify-email` before any telemetry leaves the browser.
- **XSS-Resistant `HttpOnly` Cookies, OWASP `no-store` & Zero-PII JWT (`apps/api/src/modules/auth/`):**
  - `kb_access_token`: `15m` `HS256` JWT carrying `{ jti, sub: user.id, sid: session.id, displayName, role, iat, iatMs, expiresAt }` (**never `email` PII**), stored strictly in `HttpOnly`, `Secure` (in production), `SameSite=Lax`, `Path=/` cookies.
  - `kb_refresh_token`: `7d` opaque rolling token (`<sid>.<32B base64url>`) scoped strictly to `Path=/api/auth`, stored solely as a `SHA-256` hash in PostgreSQL (`AuthSession`) and mirrored in Redis (committed PostgreSQL-first before Redis Lua sync) with **Reuse Detection** (`REFRESH_TOKEN_REUSE_DETECTED` ➔ instant session family revocation + Telegram `#alerts` + PostHog).
  - `kb_has_refresh=1`: non-secret marker cookie (`Path=/`) enabling **Gold-Standard Edge Proxy Silent Refresh** without widening refresh token scope.
  - **NestJS `@Res({ passthrough: true })` + `Cache-Control: no-store, private` + `204` Logout:** Every auth response sets `Cache-Control: no-store, private` so neither browsers nor CDN/Edge proxies cache session cookies or profiles; `POST /api/auth/logout` returns `204 No Content` (empty body + expired `Set-Cookie` headers).
- **Zero-SQL Instant API Revocation (vs. `15m` Stateless Edge Window):** `POST /api/auth/logout` cryptographically authenticates the revocation target (valid `HS256` `kb_access_token` signature or constant-time `timingSafeHexEqual` verification of the `kb_refresh_token` `SHA-256` hash against Redis / `AuthSession.refreshTokenHash`, preventing unauthenticated session-revocation IDOR while keeping cookie clearing idempotent) before revoking the active session (`auth:revoked:<sid>` in Redis + `AuthSession.revokedAt` in DB); `POST /api/auth/logout-all` and `POST /api/auth/reset-password` transactionally revoke all active `AuthSession` rows in PostgreSQL and write a millisecond-accurate `auth:user:revoked-before:<userId>` watermark (`iatMs <= revokedBeforeMs`, `15m` TTL) so API endpoints (`JwtRolesGuard`, strictly fail-closed on non-`@Public()` routes) reject revoked tokens immediately without per-request SQL queries, while stateless Edge Proxy HTML checks stay bounded to the `15m` access TTL without extra DB latency.
- **Privacy-First & Zero-Spam Guarantee:** Registration collects only an email address (no phone, tracking profile, or marketing emails — strictly verification and password reset transactional emails). PostHog and Sentry identify authenticated sessions strictly by opaque `user.id` UUID + short `displayName` (`email` PII is never sent to analytics or error tracking).
- **Offline Cache Isolation:** The IndexedDB persister (`QueryProvider`) enforces a strict `shouldDehydrateQuery` allowlist (`['knowledge']` only), ensuring `['auth', 'me']`, onboarding state, and live telemetry are never persisted across cold starts.

### 2. Strict Environment Isolation: Local Dev / Demo Mode vs. Cloud Production

To keep local reviewer evaluation zero-friction **without ever weakening production**, development convenience features are strictly gated at runtime:

| Capability                                                                      | Local Dev (`NODE_ENV=development`) / Docker Demo (`WORKFOLIO_DEMO_MODE=true`)                                                                                                                     | Cloud Production (`NODE_ENV=production` without demo flag)                                                                                                                                                    |
| :------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Auto-Seeded Verified Accounts** (`admin@workfolio.dev`, `demo@workfolio.dev`) | Enabled at startup via `AuthRepository.seedDevDemoAccountsIfAllowed()` (works in both PostgreSQL and In-Memory fallback).                                                                         | **Strictly disabled** (0 default accounts, 0 hardcoded passwords). Owner `ADMIN` is provisioned out-of-band via `pnpm --filter @repo/api seed:admin` (`ADMIN_EMAIL` + `ADMIN_PASSWORD`).                      |
| **Frontend Quick-Fill Demo Box** (`AuthModal`)                                  | Rendered only when `GET /api/capabilities` reports `mode === 'development' \| 'demo'`.                                                                                                            | **Never rendered** (`0` hints, `0` credentials in production UI).                                                                                                                                             |
| **Transactional Email (`MailModule`)**                                          | Forces `console` transport (`[DEV MAIL]`) even if `BREVO_API_KEY` is set locally unless `MAIL_ENABLE_IN_DEV=true` — prints OTP & magic links to local/Docker logs with zero external quota spend. | Strictly HTTPS `443` `fetch` via **Brevo** (`AbortSignal.timeout(5000)`). If unconfigured in production, degrades to a **silent no-op warning** and **never logs OTPs or reset links** to stdout/Sentry.      |
| **External Admin Dashboards** (`Sentry` / `PostHog` links)                      | Hidden in `AdminDiagnosticsCard` (`development` / `demo` modes).                                                                                                                                  | Shown strictly to verified `ADMIN` sessions in `production`.                                                                                                                                                  |
| **JWT Secret & Cookie Flags**                                                   | `resolveJwtSecret()` allows shared dev fallback; `Secure: false` for `http://localhost`.                                                                                                          | **Fail-closed** in both Edge Proxy (`resolveEdgeJwtSecretStrict`) and NestJS (`loadAppConfig`) if `JWT_SECRET` is missing, `< 32` chars, or matches dev default; `Secure: true` enforced on all auth cookies. |

### 3. Edge Security & HTTP Hardening (`apps/web`)

- **Fail-Closed Edge Proxy (`apps/web/src/proxy.ts` + `edge-jwt.ts`):** Only `/`, `/architecture`, `/cv`, `/auth/verify-email`, and `/auth/reset-password` remain publicly accessible (with auth action routes marked `noindex`); ALL `/knowledge-base*` and `/system-status*` routes are strictly guarded at the Edge runtime using native **Web Crypto API** (`HMAC-SHA256`), validating `alg === 'HS256'`, `sub`, `sid`, `role` (`USER | ADMIN`), `exp`, and `nbf`. Static exclusions in `matcher` use an explicit extension allowlist rather than blanket `.*\\..*`.
- **Strict CSP ([`security-headers.config.ts`](./apps/web/config/security-headers.config.ts)):** Custom Content-Security-Policy isolating scripts, styles, self-hosted fonts (`font-src 'self' data:`), and images (`'unsafe-eval'` stripped in production; `connect-src` restricted strictly to `'self'` plus optional validated `NEXT_PUBLIC_API_URL`; `frame-ancestors 'none'` globally except `/cv/:path+` static PDFs).
- **Same-Origin Observability Proxies & Replay Privacy:** Browser error reporting routes through `@sentry/nextjs/tunnel` (`/monitoring` and typed `/sentry-tunnel` with strict DSN allowlist validation) and PostHog EU analytics routes through Next.js `/ingest` rewrites (`skipTrailingSlashRedirect: true`), keeping `'self'` CSP intact. PostHog Session Replay enforces `maskAllInputs: true` globally, `AuthModal`, `/auth/*` pages, `AdminDiagnosticsCard`, and `AdminFinopsControlPlane` carry `data-ph-no-capture="true"`, and uploaded Sentry source maps are deleted from `.next/static` (`sourcemaps.delete: true`) before deploy.
- **Stealth, Clickjacking, HSTS & Permissions:** `poweredByHeader: false`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, production HSTS (`max-age=63072000; includeSubDomains; preload`), and disabled `camera`, `microphone`, `geolocation`, `browsing-topics`.

### 4. API Gateway Hardening, CSRF & Rate Limiting (`apps/api`)

- **Helmet & JSON-Only CSRF Defense:** Strict `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'` on JSON API responses, `crossOriginResourcePolicy: { policy: 'cross-origin' }` for explicit CORS (`WEB_ORIGIN`), configurable `TRUST_PROXY_HOPS` (`0..5`, default `1`), disabled `application/x-www-form-urlencoded` body parser, and `CsrfOriginMiddleware` validating `Content-Type: application/json`, `Origin`, and `Sec-Fetch-Site` on all mutating routes.
- **Brute-Force, Redis TLS & SSE DoS Protection (`@nestjs/throttler` + `ioredis`):** Global Free-Tier quota of `60 req/min` per IP via custom atomic Lua `RedisThrottlerStorage` (with automatic runtime In-Memory fallback); sensitive auth endpoints enforce tight per-IP limits (`register`: `5/min`, `login`: `5/min`, `verify-email`: `10/min`, `resend-verification`: `3/min` + atomic Redis `SET NX EX 60` cooldown, `forgot-password`: `3/min` + atomic `60s` cooldown, `reset-password`: `5/min`, `refresh`: `15/min`). OTP verification uses an atomic PostgreSQL `FOR UPDATE` claim (`attempts < 5`) to prevent concurrent burst bypasses. External production `REDIS_URL` endpoints enforce TLS (`rediss://`) fail-fast at startup, and production Docker Redis mounts a persistent AOF volume (`--appendonly yes --maxmemory-policy noeviction`) with `requirepass` stored in a `600` tmpfs `/tmp/redis.conf` instead of CLI flags. `GET /api/telemetry/stream` enforces `15 handshakes/min` per IP, max `2` concurrent streams/IP, max `50` global streams, explicit `res.once('close')` teardown, and a `3-minute` max stream lifetime.
- **Fail-Closed Signed Observability Webhooks & Defense-in-Depth Secret Scrubbing:** `POST /api/webhooks/sentry` verifies `Sentry-Hook-Signature` (`HMAC-SHA256` over raw request bytes via NestJS `rawBody: true` + `crypto.timingSafeEqual`) and `POST /api/webhooks/posthog` verifies `X-PostHog-Webhook-Secret` via constant-time `SHA-256` `timingSafeEqual`. Backend Sentry `beforeSend` (`apps/api/src/instrument.ts`, first line of defense) strips `cookies`, `Cookie`/`Authorization`/`api-key`/webhook secret headers, case-insensitive body keys (`password`, `newPassword`, `confirmPassword`, `passwordHash`, `email`, `code`, `otp`, `resetToken`, `verificationToken`, `refreshToken`, `refreshTokenHash`, `token`, `secret`, `api-key`, `brevoapikey`, `redisUrl`, `databaseUrl`), and redacts embedded `scheme://user:pass@host` credentials from exception messages and breadcrumbs, backed by Sentry UI `Global Sensitive Fields`. Frontend Sentry `beforeSend` (`apps/web/src/instrumentation-client.ts`) runs `redactSensitiveUrl()` to strip `?token=`, `code=`, `secret=`, and `password=` query params from URLs and breadcrumbs before transmission. `SentryExceptionFilter` reports strictly `status >= 500`, and `GET /api/health` carries `@SkipThrottle()` (0 SQL / 0 Redis commands).

### 5. Zero-Trust Backend, Microservice Isolation & Supply Chain

- **Private Docker Network & Loopback Defaults:** `apps/telemetry-ms` defaults to `127.0.0.1:4001` locally (overridden to `0.0.0.0` only inside Docker's isolated `backend-network`) with zero host ports published. All `docker-compose.prod.yml` containers enforce `no-new-privileges:true`, `cap_drop: [ALL]`, `pids_limit: 256`, `read_only: true` + `tmpfs`, and Docker `healthcheck`s.
- **Contract Validation & Parameterized Queries:** All API inputs and cross-service telemetry payloads are strictly validated against **Zod v4 schemas** ([`@repo/shared-schemas`](./packages/shared-schemas/src/)). All PostgreSQL queries are mediated through **Prisma 7 ORM** (`@prisma/adapter-pg` + `pg` parameterized queries), running Rust-free in Native ESM.
- **Strict Dependency Isolation (`pnpm 12`):** [`pnpm-workspace.yaml`](./pnpm-workspace.yaml) enforces strict `allowBuilds` allowlisting (e.g., `core-js: false`). No `.env` or secret keys are committed to git (`.gitignore` + `.dockerignore` block `.env*`, allowing only `.env.example`).
- **Automated Security Gates:** Every push and PR enforces `persist-credentials: false` on `actions/checkout@v6`, runs `actionlint` + `Biome noImportCycles`, runs `docker compose config --quiet` + `pnpm audit --prod --audit-level=high` (plus weekly `.github/workflows/security-audit.yml` and `.github/dependabot.yml`), and executes `Vitest` security regression suites (`edge-jwt`, `jwt-roles.guard`, `password.util`, `mail.service`, `auth.service`, `auth.repository`, `app.config`, `telemetry-ms.config`).

---

## 🔒 Supported Versions

Only the latest `main` branch is actively supported with security patches:

| Component                 | Version / Target                 | Supported |
| :------------------------ | :------------------------------- | :-------- |
| `apps/web`                | Next.js 16 (React 19)            | ✅ Yes    |
| `apps/api`                | NestJS 12, Prisma 7 (`7.10.1`)   | ✅ Yes    |
| `apps/telemetry-ms`       | NestJS Microservices (TCP)       | ✅ Yes    |
| `packages/shared-schemas` | Zod v4 (`^4.6.7`)                | ✅ Yes    |
| Toolchain                 | TypeScript 7 (`^7.0.2`), pnpm 12 | ✅ Yes    |

---

## 🚨 Reporting a Vulnerability

If you discover a potential security vulnerability in this project, please **do not open a public issue**. Instead, follow responsible disclosure:

1. **GitHub Security Advisory:** Navigate to the **Security** tab of this repository and click [Report a vulnerability](https://github.com/Kri4evskiy/greatest-portfolio/security/advisories/new).
2. **Direct Contact:** Alternatively, reach out directly to the maintainer via GitHub profile [@Kri4evskiy](https://github.com/Kri4evskiy).

Please include:

- A clear description of the vulnerability and potential impact.
- Steps to reproduce or proof-of-concept (PoC).
- Suggested remediation, if available.

Reports are typically acknowledged within **48 hours**, and verified issues will be remediated in a dedicated security patch.
