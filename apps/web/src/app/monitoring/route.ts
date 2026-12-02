/**
 * Same-origin Sentry tunnel endpoint (`/monitoring`).
 * Uses Sentry v11's official `handleTunnelRequest`, which strictly validates the envelope DSN
 * against the server SDK DSN (rejecting foreign DSNs with 403 to prevent SSRF) and strips
 * request headers such as Cookie before forwarding envelopes to Sentry EU ingest.
 */
export { POST } from '@sentry/nextjs/tunnel'
