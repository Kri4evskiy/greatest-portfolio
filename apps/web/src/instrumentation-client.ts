import * as Sentry from '@sentry/nextjs'
import posthog from 'posthog-js'
import { z } from 'zod'
import { isWebPosthogEnabled } from './shared/config/posthog/posthog.config'
import {
  isWebSentryEnabled,
  resolvePublicSentryDsn,
  resolveSentryEnvironment,
  SENTRY_DENY_URLS,
  SENTRY_IGNORE_ERRORS,
  SENTRY_TUNNEL_ROUTE,
  sampleWebSentryTrace,
  sanitizeWebSentryEvent,
} from './shared/config/sentry/sentry.config'

// Skip Zod v4's `allowsEval()` `new Function("")` probe on the client: under our strict production CSP
// (no `'unsafe-eval'`), that caught probe still triggers a Chrome DevTools / Lighthouse `script-src` violation
// before falling back to jitless mode anyway. Runs before React hydration (zero prod perf impact, server/API unaffected).
z.config({ jitless: true })

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()

Sentry.init({
  dsn: resolvePublicSentryDsn(),
  enabled: isWebSentryEnabled(),
  environment: resolveSentryEnvironment(),
  tunnel: SENTRY_TUNNEL_ROUTE,
  tracesSampler: sampleWebSentryTrace,
  tracePropagationTargets: ['localhost', /^\/api\//, ...(siteUrl ? [siteUrl] : [])],
  denyUrls: SENTRY_DENY_URLS,
  ignoreErrors: SENTRY_IGNORE_ERRORS,
  beforeSend(event) {
    // Scrub single-use auth tokens from URLs and breadcrumbs in case an error fires before replaceState()
    sanitizeWebSentryEvent(event)

    // Attach a 1-click deep-link to the exact second in PostHog Session Replay
    // (saves ~30 KB gzip by omitting Sentry.replayIntegration() and uses PostHog's 5,000 free replays/mo).
    if (isWebPosthogEnabled()) {
      try {
        const replayUrl = posthog.get_session_replay_url?.({ withTimestamp: true })
        if (typeof replayUrl === 'string' && replayUrl.startsWith('https://')) {
          event.tags = { ...event.tags, posthogReplay: 'attached' }
          event.contexts = { ...event.contexts, posthog: { replay_url: replayUrl } }
        }
      } catch {
        // Never block error reporting if PostHog hasn't finished initializing
      }
    }
    return event
  },
})

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
