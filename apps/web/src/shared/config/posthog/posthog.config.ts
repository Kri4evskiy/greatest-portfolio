export const POSTHOG_INGEST_PROXY_PATH = '/ingest'
export const POSTHOG_EU_UI_HOST = 'https://eu.posthog.com'

/**
 * Literal env accesses ensure Next.js statically inlines public vars into client bundles.
 * PostHog stays OFF in local development by default so free-tier quotas are never burned,
 * and can be explicitly opted in during short smoke tests via `NEXT_PUBLIC_POSTHOG_ENABLE_IN_DEV=true`.
 */
export function resolvePublicPosthogKey(): string | undefined {
  const raw = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim()
  return raw && raw.length > 0 ? raw : undefined
}

export function isWebPosthogEnabled(): boolean {
  const key = resolvePublicPosthogKey()
  if (!key) {
    return false
  }
  return process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_POSTHOG_ENABLE_IN_DEV === 'true'
}
