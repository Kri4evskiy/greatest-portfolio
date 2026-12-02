import * as Sentry from '@sentry/nextjs'
import {
  isWebSentryEnabled,
  resolvePublicSentryDsn,
  resolveSentryEnvironment,
  SENTRY_DENY_URLS,
  SENTRY_IGNORE_ERRORS,
  SENTRY_TUNNEL_ROUTE,
} from './shared/config/sentry/sentry.config'

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim()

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
})

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
