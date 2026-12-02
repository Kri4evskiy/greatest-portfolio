/**
 * Typed App Router handler for Sentry v11's managed Vercel tunnel (`/sentry-tunnel`).
 * Providing this TypeScript file prevents `@sentry/nextjs` from auto-generating an untyped
 * `route.js` during Vercel production builds (which would fail strict TypeScript `TS7016`),
 * while browser envelopes continue using the stealth `/monitoring` path to bypass AdBlockers.
 */
export { POST } from '@sentry/nextjs/tunnel'
