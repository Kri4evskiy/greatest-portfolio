export const SENTRY_TUNNEL_ROUTE = '/monitoring'

export const SENTRY_DENY_URLS: RegExp[] = [
  /^chrome-extension:\/\//i,
  /^moz-extension:\/\//i,
  /^safari-web-extension:\/\//i,
]

export const SENTRY_IGNORE_ERRORS: Array<string | RegExp> = [
  'ResizeObserver loop limit exceeded',
  'ResizeObserver loop completed with undelivered notifications',
  'AbortError',
  /^NetworkError when attempting to fetch resource/i,
  /^Failed to fetch$/i,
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
  return process.env.NODE_ENV || 'development'
}
