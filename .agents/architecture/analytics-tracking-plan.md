# Analytics Tracking Plan & Event Governance (`PostHog EU` + `Sentry v11`)

Governance rules for product and security analytics (`$0/mo` EU Cloud: `1M` events/mo, `5k` replays/mo). Infrastructure details live in [.agents/architecture/observability.md](./observability.md).

## 1. Event Governance Rules (8 Invariants)

1. **Question-Driven Tracking:** Add an event only if it answers a real product, acquisition, auth drop-off, or conversion question. Never track hovers, scrolls, resizes, or high-frequency streams (`SSE`, Storefront ticks).
2. **Single Source of Truth (`packages/shared-schemas/src/analytics-events.ts`):** All event names and typed client payloads live strictly in `CLIENT_ANALYTICS_EVENTS`, `SERVER_ANALYTICS_EVENTS`, `POSTHOG_WEBHOOK_MATCHED_EVENTS`, and `ClientAnalyticsEventPayloads`. Never pass raw string literals to `trackEvent(...)` or `PostHogService`.
3. **Naming Convention (`object_past_tense_verb`, `snake_case`):** e.g. `article_read`, `cv_pdf_downloaded`, `auth_modal_opened`, `user_login_failed` (verified by `packages/shared-schemas/src/__tests__/contracts.test.ts`).
4. **Properties over Event Explosion:** Keep one event with discriminator properties instead of per-variant events (e.g. `user_login_failed` with `{ method: 'password' | 'google' | 'github', reason }`).
5. **Disjoint Ownership (`Client Intent` vs `Server Truth`):**
   - `CLIENT_ANALYTICS_EVENTS`: UI intent and client interactions (`auth_modal_opened`, `cv_pdf_downloaded`, `article_read`, `external_contact_clicked`).
   - `SERVER_ANALYTICS_EVENTS`: Authoritative business/security facts (`user_registered`, `user_email_verified`, `user_login_succeeded`, `user_login_failed`, `onboarding_completed`, `refresh_token_reuse_detected`, `rate_limit_triggered`).
   - Never emit the same fact from both client and server (enforced by disjoint check in `contracts.test.ts`).
6. **Do Not Duplicate Built-in PostHog Capture:** `$pageview`, `$pageleave`, referrers, UTM params, device/browser, Dead Clicks, Session Replay, and registered Super Properties (`locale`, `theme`, `palette`, `auth_state`) are already captured automatically.
7. **Zero-PII & Quota Safety:** Never attach `email`, tokens, passwords, or raw IPs to event properties. Identify authenticated users strictly by `profile.id` (UUID); send anonymous server security events via `captureAnonymous(...)` (`$process_person_profile: false`).
8. **PostHog vs Sentry Boundary:**
   - **PostHog:** "What did the user do and where did they drop off?" (funnels, `4xx`/OAuth failures, engagement).
   - **Sentry:** "Why did code crash?" (`5xx` / unhandled exceptions only — never send product events or `4xx` to Sentry).

## 2. Canonical Event Catalog

Do not duplicate the 28-event table in Markdown; read the live typed definitions directly in `packages/shared-schemas/src/analytics-events.ts` (`14` client events + `14` server events).

## 3. Core Funnels Reference (PostHog EU)

- **Auth & OAuth Funnel:** `auth_modal_opened` -> `auth_login_submitted` / `auth_sign_up_submitted` -> `user_login_succeeded` / `user_registered` (breakdown by `mode`/`method`; pair with `user_login_failed` broken down by `reason`).
- **Acquisition -> Conversion Funnel:** `$pageview` -> `article_read` / `auth_modal_opened` -> `cv_pdf_downloaded` / `external_contact_clicked` (breakdown by `$initial_referring_domain` or Super Property `locale`). Keep `Filter out internal and test users` enabled (`role != ADMIN`, `$host` excludes `localhost`).
