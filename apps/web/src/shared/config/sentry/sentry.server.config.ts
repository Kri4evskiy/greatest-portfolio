import * as Sentry from '@sentry/nextjs'
import {
  isWebSentryEnabled,
  resolvePublicSentryDsn,
  resolveSentryEnvironment,
  sampleWebSentryTrace,
  sanitizeWebSentryEvent,
} from './sentry.config'

Sentry.init({
  dsn: resolvePublicSentryDsn(),
  enabled: isWebSentryEnabled(),
  environment: resolveSentryEnvironment(),
  tracesSampler: sampleWebSentryTrace,
  integrations: [Sentry.serveTunnelIntegration()],
  beforeSend(event) {
    return sanitizeWebSentryEvent(event)
  },
})
