import type { ErrorEvent } from '@sentry/nestjs'
import * as Sentry from '@sentry/nestjs'
import { appConfig } from './config/app.config.js'

const SENSITIVE_HEADERS = new Set([
  'cookie',
  'authorization',
  'x-telegram-bot-api-secret-token',
  'sentry-hook-signature',
  'x-posthog-webhook-secret',
])

const SENSITIVE_BODY_KEYS = ['adminPasscode', 'passcode', 'password', 'token', 'secret']

/**
 * Scrubs sensitive authentication headers, cookies, and request payload keys
 * before any event leaves the NestJS process for Sentry.
 */
export function sanitizeSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    delete event.request.cookies

    if (event.request.headers) {
      const sanitizedHeaders: Record<string, string> = {}
      for (const [key, value] of Object.entries(event.request.headers)) {
        sanitizedHeaders[key] = SENSITIVE_HEADERS.has(key.toLowerCase()) ? '[Filtered]' : value
      }
      event.request.headers = sanitizedHeaders
    }

    if (event.request.data && typeof event.request.data === 'object' && !Array.isArray(event.request.data)) {
      const sanitizedData: Record<string, unknown> = { ...(event.request.data as Record<string, unknown>) }
      for (const secretKey of SENSITIVE_BODY_KEYS) {
        if (secretKey in sanitizedData) {
          sanitizedData[secretKey] = '[Filtered]'
        }
      }
      event.request.data = sanitizedData
    }
  }

  return event
}

Sentry.init({
  dsn: appConfig.sentryDsn,
  enabled: appConfig.sentryEnabled,
  environment: appConfig.isDemoMode ? 'demo' : appConfig.nodeEnv,
  tracesSampleRate: appConfig.isProduction ? 0.2 : 1.0,
  integrations: [Sentry.prismaIntegration()],
  beforeSend: sanitizeSentryEvent,
})
