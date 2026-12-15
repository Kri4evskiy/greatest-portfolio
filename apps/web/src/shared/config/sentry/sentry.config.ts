import { redactSensitiveUrl } from '@/shared/lib/url-redaction'

export const SENTRY_TUNNEL_ROUTE = '/monitoring'

export const SENTRY_DENY_URLS: RegExp[] = [
  /^chrome-extension:\/\//i,
  /^moz-extension:\/\//i,
  /^safari-web-extension:\/\//i,
  /extensions\//i,
  /^chrome:\/\//i,
]

export const SENTRY_IGNORE_ERRORS: Array<string | RegExp> = [
  'ResizeObserver loop limit exceeded',
  'ResizeObserver loop completed with undelivered notifications',
  'AbortError',
  'ChunkLoadError',
  /Loading chunk \d+ failed/i,
  /^NetworkError when attempting to fetch resource/i,
  /^Failed to fetch$/i,
  /^Load failed$/i,
  /Non-Error promise rejection captured/i,
  /Extension context invalidated/i,
]

const IGNORED_TRACE_PATH_PATTERNS: readonly RegExp[] = [
  /(?:^|\/)(?:monitoring|sentry-tunnel|ingest)(?:\/|$|\?)/i,
  /(?:^|\/)api\/health(?:\/|$|\?)/i,
  /(?:^|\/)api\/telemetry\/stream(?:\/|$|\?)/i,
  /\/_next\/static\//i,
  /\/favicon\.ico(?:$|\?)/i,
]

/**
 * Literal env accesses ensure Next.js statically inlines public vars into client bundles.
 * Sentry stays OFF in local development by default so free-tier quotas are never burned,
 * and can be explicitly opted in during short smoke tests via `NEXT_PUBLIC_SENTRY_ENABLE_IN_DEV=true`.
 */
export function resolvePublicSentryDsn(): string | undefined {
  const raw = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim()
  return raw && raw.length > 0 ? raw : undefined
}

export function isWebSentryEnabled(): boolean {
  const dsn = resolvePublicSentryDsn()
  if (!dsn) {
    return false
  }
  return process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_SENTRY_ENABLE_IN_DEV === 'true'
}

export function resolveSentryEnvironment(): string {
  if (process.env.WORKFOLIO_DEMO_MODE === 'true') {
    return 'demo'
  }
  const vercelEnv = process.env.NEXT_PUBLIC_VERCEL_ENV?.trim() || process.env.VERCEL_ENV?.trim()
  if (vercelEnv === 'production' || vercelEnv === 'preview' || vercelEnv === 'development') {
    return vercelEnv
  }
  return process.env.NODE_ENV || 'development'
}

export function shouldIgnoreWebTrace(name?: string | undefined): boolean {
  if (!name) {
    return false
  }
  return IGNORED_TRACE_PATH_PATTERNS.some((pattern) => pattern.test(name))
}

export function sampleWebSentryTrace(samplingContext: {
  name?: string | undefined
  parentSampled?: boolean | undefined
}): number {
  if (shouldIgnoreWebTrace(samplingContext.name)) {
    return 0
  }
  if (typeof samplingContext.parentSampled === 'boolean') {
    return samplingContext.parentSampled ? 1 : 0
  }
  return process.env.NODE_ENV === 'production' ? 0.2 : 1.0
}

/**
 * Scrubs single-use auth tokens (`?token=`, `?code=`, `?state=`, etc.) from request URLs,
 * query strings, and breadcrumbs across Browser, SSR Node.js, and Edge runtimes.
 */
export function sanitizeWebSentryEvent<
  T extends {
    request?:
      | {
          url?: string | undefined
          query_string?: unknown
        }
      | undefined
    breadcrumbs?:
      | Array<{
          message?: string | undefined
          data?: Record<string, unknown> | undefined
        }>
      | undefined
  },
>(event: T): T {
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
  return event
}
