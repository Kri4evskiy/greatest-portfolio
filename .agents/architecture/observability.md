# Production Observability & Alerts (`Sentry v11`, `PostHog EU`, `Telegram Ops`)

Infrastructure invariants, scrubbing rules, and cloud env boundaries for `$0/mo` EU observability. Product event governance lives in [.agents/architecture/analytics-tracking-plan.md](./analytics-tracking-plan.md).

> **Quota-Safe Dev Default:** All external observability SDKs default to **OFF** in `development` (`*_ENABLE_IN_DEV=false`) and operate as graceful no-ops without keys. `GET /api/capabilities` reports actual active runtime flags (`sentryObservability`, `posthogAnalytics`).

## 1. Sentry v11 (`@sentry/nextjs` + `@sentry/nestjs`)

One EU free org (`kri4evskiy`) with two projects: `workfolio-web` and `workfolio-api` (hard-cap `5k` errors/mo, no card attached).

### Frontend (`apps/web`)

- **Entrypoints:** `src/instrumentation.ts` (`register` + `onRequestError`), `src/instrumentation-client.ts` (`tunnel: '/monitoring'`, `beforeSend` with `sanitizeWebSentryEvent` + `posthog.get_session_replay_url()`), shared configs in `src/shared/config/sentry/*` (0% trace sampling on `/monitoring`, `/ingest`, `/api/health`, `/api/telemetry/stream`).
- **Same-Origin Tunnel & Vercel Trap:**
  - `src/app/monitoring/route.ts` (`export { POST } from '@sentry/nextjs/tunnel'`) — browser stealth tunnel preserving `connect-src 'self'`.
  - `src/app/sentry-tunnel/route.ts` — **mandatory typed file** preventing Vercel from auto-generating an untyped `route.js` that breaks `TypeScript 7` (`TS7016`).
  - Both `monitoring` and `sentry-tunnel` MUST remain excluded in `apps/web/src/proxy.ts` (`config.matcher`).
- **Build (`apps/web/next.config.ts`):** Import `withSentryConfig` from `@sentry/nextjs/config`; `sourcemaps: { upload: Boolean(SENTRY_AUTH_TOKEN), delete: true }`; replay workers stripped via `bundleSizeOptimizations` (Session Replays come from PostHog).
- **Sentry v11 note:** `sendDefaultPii` was removed; enforce privacy via `beforeSend` + Sentry Org Data Scrubber.

### Backend (`apps/api`, NestJS 12 ESM)

- **Early ESM Preload (`apps/api/src/instrument.ts`):** Imported first in `main.ts` and loaded via `node --import ./apps/api/dist/instrument.js apps/api/dist/main.js` so OTel hooks patch Express/Prisma before import. `SentryModule.forRoot()` is imported from `@sentry/nestjs/setup`.
- **Scrubbing (`sanitizeSentryEvent`):** Strips `cookies`, `SENSITIVE_HEADERS`, `SENSITIVE_BODY_KEYS` (passwords, OTP/reset/refresh/access/id tokens, `email`, API/OAuth/FinOps secrets, DB/Redis URLs), `SENSITIVE_QUERY_KEYS` (OAuth `code`, `state`, `code_verifier`, `token`, etc.), and runs `redactSensitiveErrorText()` over messages, exceptions, breadcrumbs, and strings.
- **Strictly `5xx` in `SentryExceptionFilter`:** **Never** attach bare `@SentryExceptionCaptured()` to global `@Catch()` — `4xx` responses never go to Sentry. Keep `if (response.headersSent) return` for active SSE streams. Report `429` to PostHog (`rate_limit_triggered`).
- **Shutdown:** `ObservabilityModule` calls `await Sentry.close(2000)` in `onApplicationShutdown()`.

## 2. PostHog EU (`posthog-js` + `posthog-node`)

- **Frontend Reverse Proxy (`apps/web/next.config.ts`):** Rewrites `/ingest/static/:path*` -> `eu-assets.i.posthog.com` and `/ingest/:path*` -> `eu.i.posthog.com`.
  - **CRITICAL INVARIANT:** Keep `skipTrailingSlashRedirect: true` in `next.config.ts`, otherwise Next.js returns `308` on POST `/ingest/e/` and `/ingest/s/`.
  - Keep `ingest` excluded in `apps/web/src/proxy.ts`.
- **Client Config (`shared/config/posthog/*`, `shared/providers/posthog-provider.tsx`):** `api_host: '/ingest'`, `person_profiles: 'identified_only'`, manual `<PostHogPageView />`, `maskAllInputs: true`, `before_send` URL redaction (`shared/lib/url-redaction.ts`), Super Properties (`locale`, `theme`, `palette`, `auth_state`).
- **Identity Bridge (`features/auth/observability-identity-bridge.tsx`):** Identifies by `profile.id` (UUID) + tags `role`/`visitorType` (never `email`); resets PostHog + Sentry on logout or expired session without resetting genuinely anonymous visitors.
- **Backend (`common/observability/posthog.service.ts`):** Zero-arg constructor (NestJS DI safety; `createWithClient()` for tests), `flushAt: 20` / `flushInterval: 10_000`, `client.shutdown()` in `onModuleDestroy()`. Authorized events use `distinctId = profile.id`; anonymous security events use `$process_person_profile: false`.
- **Event Registry:** Never hardcode event strings — import strictly from `packages/shared-schemas/src/analytics-events.ts`.

## 3. Telegram Admin Ops & Signed Webhooks (`apps/api`)

- **`TelegramNotifierService` (`common/observability/telegram-notifier.service.ts`):** Zero-dep `fetch` (`AbortSignal.timeout(5_000)`), HTML escaping (`escapeTelegramHtml`), bounded cooldown map (max `500` keys), supergroup topic routing: `#errors` (Sentry 5xx), `#visitors` (`silent: true` for new verified accounts & `cv_pdf_downloaded`), `#alerts` (critical security like `REFRESH_TOKEN_REUSE_DETECTED`, admin logins).
- **`WebhooksModule` (`modules/webhooks/*`):** Requires `rawBody: true` in `main.ts`:
  - `POST /api/webhooks/sentry` (`30/min`): Fail-closed `HMAC-SHA256` verification of `Sentry-Hook-Signature` over `req.rawBody` + `*.sentry.io` link allowlist -> `#errors`.
  - `POST /api/webhooks/posthog` (`30/min`): Fail-closed `SHA-256` + `timingSafeEqual` check of `X-PostHog-Webhook-Secret` + `*.posthog.com` allowlist -> `cv_pdf_downloaded` to `#visitors` (`silent: true`), others to `#alerts`.

## 4. Admin-Only UI Guard (`/system-status`)

- `AdminDiagnosticsCard` (`features/telemetry-stream/ui/admin-diagnostics-card.tsx`): Marked `data-ph-no-capture="true"`, queries gated with `enabled: isAdmin` (zero `403` calls for `GUEST`/`USER`), no artificial 500-trigger buttons in production.

## 5. Production Env & Defense-in-Depth Checklist

- **Vercel (`apps/web`):** `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` (secret), `NEXT_PUBLIC_POSTHOG_KEY`.
- **Render (`apps/api`):** `SENTRY_DSN`, `SENTRY_WEBHOOK_SECRET`, `POSTHOG_API_KEY`, `POSTHOG_HOST=https://eu.i.posthog.com`, `POSTHOG_WEBHOOK_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_ADMIN_CHAT_ID`, `TELEGRAM_{ERRORS,VISITORS,ALERTS}_THREAD_ID`, optional read-only FinOps keys (`UPSTASH_*`, `NEON_*`, `RENDER_*`, `VERCEL_*`, `SENTRY_FINOPS_TOKEN`, `POSTHOG_PERSONAL_API_KEY`, `POSTHOG_PROJECT_ID`).
- **Mandatory Agent Rule on New Secrets:** When adding any cookie, token, webhook header, or `*_URL`/`*_SECRET`/`*_TOKEN` env var:
  1. Add it to `SENSITIVE_HEADERS` / `SENSITIVE_BODY_KEYS` / `SENSITIVE_QUERY_KEYS` in `apps/api/src/instrument.ts`,
  2. Update `apps/api/src/__tests__/instrument.spec.ts`,
  3. Tell the user the exact line to add in **Sentry UI -> Settings -> Security & Privacy -> Global Sensitive Fields** (one field per line, no commas).
- **PostHog Webhook Matcher:** Match only `POSTHOG_WEBHOOK_MATCHED_EVENTS` (`cv_pdf_downloaded`) to avoid duplicating events `apps/api` already sends to Telegram.
