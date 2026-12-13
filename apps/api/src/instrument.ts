import type { ErrorEvent } from '@sentry/nestjs'
import * as Sentry from '@sentry/nestjs'
import { redactSensitiveErrorText } from './common/utils/log-sanitizer.util.js'
import { appConfig } from './config/app.config.js'

const SENSITIVE_HEADERS = new Set([
  'cookie',
  'authorization',
  'api-key',
  'x-telegram-bot-api-secret-token',
  'sentry-hook-signature',
  'x-posthog-webhook-secret',
])

const SENSITIVE_BODY_KEYS = new Set([
  'email',
  'adminpasscode',
  'passcode',
  'password',
  'newpassword',
  'confirmpassword',
  'currentpassword',
  'otpcode',
  'code',
  'resettoken',
  'verificationtoken',
  'token',
  'apikey',
  'refreshtoken',
  'refreshtokenhash',
  'secret',
  'redisurl',
  'databaseurl',
  'upstashapikey',
  'neonapikey',
  'renderapikey',
  'vercelapitoken',
  'sentryfinopstoken',
  'posthogpersonalapikey',
  'brevoapikey',
  'googleclientsecret',
  'githubclientsecret',
  'codeverifier',
  'idtoken',
])

/**
 * Scrubs sensitive authentication headers, cookies, request payload keys, Bearer/Basic tokens,
 * and embedded connection-string credentials (REDIS_URL / DATABASE_URL) before any event leaves
 * the NestJS process for Sentry.
 */
export function sanitizeSentryEvent(event: ErrorEvent): ErrorEvent {
  if (typeof event.message === 'string') {
    event.message = redactSensitiveErrorText(event.message)
  }

  if (event.exception?.values) {
    for (const exceptionValue of event.exception.values) {
      if (typeof exceptionValue.value === 'string') {
        exceptionValue.value = redactSensitiveErrorText(exceptionValue.value)
      }
    }
  }

  if (event.breadcrumbs) {
    for (const breadcrumb of event.breadcrumbs) {
      if (typeof breadcrumb.message === 'string') {
        breadcrumb.message = redactSensitiveErrorText(breadcrumb.message)
      }
    }
  }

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
      const sanitizedData: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(event.request.data as Record<string, unknown>)) {
        if (SENSITIVE_BODY_KEYS.has(key.toLowerCase())) {
          sanitizedData[key] = '[Filtered]'
        } else if (typeof value === 'string') {
          sanitizedData[key] = redactSensitiveErrorText(value)
        } else {
          sanitizedData[key] = value
        }
      }
      event.request.data = sanitizedData
    } else if (typeof event.request.data === 'string') {
      event.request.data = redactSensitiveErrorText(event.request.data)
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
