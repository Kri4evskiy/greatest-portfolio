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
  'clientsecret',
  'client_secret',
  'codeverifier',
  'code_verifier',
  'idtoken',
  'id_token',
  'accesstoken',
  'access_token',
  'refresh_token',
  'groqapikey',
  'groq_api_key',
  'openrouterapikey',
  'openrouter_api_key',
  'cloudflareaitoken',
  'cloudflare_ai_token',
  'nvidianimapikey',
  'nvidia_nim_api_key',
  'turnstilesecretkey',
  'turnstile_secret_key',
  'turnstiletoken',
  'turnstile_token',
])

const AI_CHAT_URL_PATTERN = /(?:^|\/)api\/ai\/chat(?:\/|$|\?)/i
const AI_CHAT_PROMPT_BODY_KEYS = new Set(['message', 'history'])

const SENSITIVE_QUERY_KEYS = new Set([
  'code',
  'state',
  'token',
  'secret',
  'password',
  'client_secret',
  'code_verifier',
  'id_token',
  'access_token',
])

function redactQueryString(rawQuery: string): string {
  return rawQuery
    .split('&')
    .map((segment) => {
      const eqIndex = segment.indexOf('=')
      if (eqIndex <= 0) {
        return segment
      }
      const rawKey = segment.slice(0, eqIndex)
      let normalizedKey = rawKey.toLowerCase()
      try {
        normalizedKey = decodeURIComponent(rawKey).toLowerCase()
      } catch {
        // Preserve raw key when malformed
      }
      return SENSITIVE_QUERY_KEYS.has(normalizedKey) ? `${rawKey}=[Filtered]` : segment
    })
    .join('&')
}

function redactRequestUrl(rawUrl: string): string {
  const qIndex = rawUrl.indexOf('?')
  if (qIndex === -1) {
    return redactSensitiveErrorText(rawUrl)
  }
  const base = rawUrl.slice(0, qIndex)
  const rest = rawUrl.slice(qIndex + 1)
  const hashIndex = rest.indexOf('#')
  const queryPart = hashIndex === -1 ? rest : rest.slice(0, hashIndex)
  const hashPart = hashIndex === -1 ? '' : rest.slice(hashIndex)
  return `${redactSensitiveErrorText(base)}?${redactQueryString(queryPart)}${hashPart}`
}

function redactQueryParams(
  query: NonNullable<NonNullable<ErrorEvent['request']>['query_string']>,
): NonNullable<NonNullable<ErrorEvent['request']>['query_string']> {
  if (typeof query === 'string') {
    return redactQueryString(query)
  }
  if (Array.isArray(query)) {
    return query.map(([k, v]): [string, string] => [k, SENSITIVE_QUERY_KEYS.has(k.toLowerCase()) ? '[Filtered]' : v])
  }
  return Object.fromEntries(
    Object.entries(query).map(([k, v]) => [k, SENSITIVE_QUERY_KEYS.has(k.toLowerCase()) ? '[Filtered]' : String(v)]),
  )
}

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

    if (typeof event.request.url === 'string') {
      event.request.url = redactRequestUrl(event.request.url)
    }

    if (event.request.query_string !== undefined) {
      event.request.query_string = redactQueryParams(event.request.query_string)
    }

    if (event.request.headers) {
      const sanitizedHeaders: Record<string, string> = {}
      for (const [key, value] of Object.entries(event.request.headers)) {
        sanitizedHeaders[key] = SENSITIVE_HEADERS.has(key.toLowerCase()) ? '[Filtered]' : value
      }
      event.request.headers = sanitizedHeaders
    }

    const isAiChatRequest = typeof event.request.url === 'string' && AI_CHAT_URL_PATTERN.test(event.request.url)

    if (event.request.data && typeof event.request.data === 'object' && !Array.isArray(event.request.data)) {
      const sanitizedData: Record<string, unknown> = {}
      for (const [key, value] of Object.entries(event.request.data as Record<string, unknown>)) {
        const lowerKey = key.toLowerCase()
        if (SENSITIVE_BODY_KEYS.has(lowerKey) || (isAiChatRequest && AI_CHAT_PROMPT_BODY_KEYS.has(lowerKey))) {
          sanitizedData[key] = '[Filtered]'
        } else if (typeof value === 'string') {
          sanitizedData[key] = redactSensitiveErrorText(value)
        } else {
          sanitizedData[key] = value
        }
      }
      event.request.data = sanitizedData
    } else if (typeof event.request.data === 'string') {
      event.request.data = isAiChatRequest ? '[Filtered]' : redactSensitiveErrorText(event.request.data)
    }
  }

  return event
}

const IGNORED_API_TRACE_PATTERNS: readonly RegExp[] = [
  /(?:^|\/)api\/health(?:\/|$|\?)/i,
  /(?:^|\/)api\/telemetry\/stream(?:\/|$|\?)/i,
  /\/favicon\.ico(?:$|\?)/i,
]

export function resolveApiSentryRelease(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const candidate = env.SENTRY_RELEASE?.trim() || env.RENDER_GIT_COMMIT?.trim()
  return candidate && candidate.length > 0 ? candidate : undefined
}

export function sampleApiSentryTrace(samplingContext: {
  name?: string | undefined
  parentSampled?: boolean | undefined
  attributes?: Record<string, unknown> | undefined
}): number {
  const target =
    (typeof samplingContext.attributes?.['http.target'] === 'string'
      ? samplingContext.attributes['http.target']
      : undefined) ?? samplingContext.name

  if (target && IGNORED_API_TRACE_PATTERNS.some((pattern) => pattern.test(target))) {
    return 0
  }
  if (typeof samplingContext.parentSampled === 'boolean') {
    return samplingContext.parentSampled ? 1 : 0
  }
  return appConfig.isProduction ? 0.2 : 1.0
}

const apiRelease = resolveApiSentryRelease()

Sentry.init({
  dsn: appConfig.sentryDsn,
  enabled: appConfig.sentryEnabled,
  environment: appConfig.isDemoMode ? 'demo' : appConfig.nodeEnv,
  ...(apiRelease ? { release: apiRelease } : {}),
  tracesSampler: sampleApiSentryTrace,
  integrations: [Sentry.prismaIntegration()],
  beforeSend: sanitizeSentryEvent,
})
