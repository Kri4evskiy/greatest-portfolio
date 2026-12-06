import * as Sentry from '@sentry/nextjs'
import posthog from 'posthog-js'
import { isWebPosthogEnabled } from './shared/config/posthog/posthog.config'
import {
  isWebSentryEnabled,
  resolvePublicSentryDsn,
  resolveSentryEnvironment,
  SENTRY_DENY_URLS,
  SENTRY_IGNORE_ERRORS,
  SENTRY_TUNNEL_ROUTE,
} from './shared/config/sentry/sentry.config'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()
const SENSITIVE_QUERY_TOKEN_REGEX = /([?&](?:token|code|secret|password)=)[^&#\s]+/gi

function redactSensitiveUrl(value: string): string {
  return value.replace(SENSITIVE_QUERY_TOKEN_REGEX, '$1[Filtered]')
}

Sentry.init({
  dsn: resolvePublicSentryDsn(),
  enabled: isWebSentryEnabled(),
  environment: resolveSentryEnvironment(),
  tunnel: SENTRY_TUNNEL_ROUTE,
  // Sample 20% of browser traces in production (100% during opt-in dev smoke tests).
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.2 : 1.0,
  tracePropagationTargets: ['localhost', /^\/api\//, ...(siteUrl ? [siteUrl] : [])],
  denyUrls: SENTRY_DENY_URLS,
  ignoreErrors: SENTRY_IGNORE_ERRORS,
  beforeSend(event) {
    // Scrub single-use auth tokens from URLs and breadcrumbs in case an error fires before replaceState()
    if (event.request) {
      if (typeof event.request.url === 'string') {
        event.request.url = redactSensitiveUrl(event.request.url)
      }
      if (typeof event.request.query_string === 'string') {
        event.request.query_string = redactSensitiveUrl(`?${event.request.query_string}`).slice(1)
      }
    }
    if (event.breadcrumbs) {
      for (const crumb of event.breadcrumbs) {
        if (typeof crumb.message === 'string') {
          crumb.message = redactSensitiveUrl(crumb.message)
        }
        if (crumb.data && typeof crumb.data.url === 'string') {
          crumb.data.url = redactSensitiveUrl(crumb.data.url)
        }
      }
    }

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
