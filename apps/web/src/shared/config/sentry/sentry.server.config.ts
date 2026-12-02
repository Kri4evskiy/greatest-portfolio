import * as Sentry from '@sentry/nextjs'
import { isWebSentryEnabled, resolvePublicSentryDsn, resolveSentryEnvironment } from './sentry.config'

Sentry.init({
  dsn: resolvePublicSentryDsn(),
  enabled: isWebSentryEnabled(),
  environment: resolveSentryEnvironment(),
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.2 : 1.0,
  integrations: [Sentry.serveTunnelIntegration()],
})
