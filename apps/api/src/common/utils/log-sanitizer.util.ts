import { sanitizeLogValue } from '@repo/shared-schemas'

export { sanitizeLogValue }

export const MAX_USER_AGENT_LENGTH = 256

/**
 * Normalizes and truncates incoming User-Agent headers strictly to 256 characters
 * while stripping ANSI escapes and ASCII control characters before DB storage.
 */
export function normalizeUserAgent(raw: string | string[] | undefined): string | undefined {
  const candidate = Array.isArray(raw) ? raw[0] : raw
  if (typeof candidate !== 'string') {
    return undefined
  }
  const normalized = sanitizeLogValue(candidate, MAX_USER_AGENT_LENGTH).slice(0, MAX_USER_AGENT_LENGTH).trim()
  return normalized.length > 0 ? normalized : undefined
}

const EMBEDDED_URL_CREDENTIALS_REGEX = /([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^/\s:@]+:[^/\s@]*@)/g
const AUTH_SCHEME_SECRET_REGEX = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{6,}/gi
const PROVIDER_API_KEY_PREFIX_REGEX = /\b(?:sk-or-v1-|gsk_|nvapi-)[A-Za-z0-9._-]{8,}\b/g

/**
 * Strips username/password credentials from connection URLs (e.g. REDIS_URL / DATABASE_URL)
 * before logging or telemetry reporting so secrets never leak to stdout or Sentry.
 */
export function redactUrlCredentials(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl)
    const portSuffix = parsed.port ? `:${parsed.port}` : ''
    return `${parsed.protocol}//${parsed.hostname}${portSuffix}`
  } catch {
    return '[invalid-url]'
  }
}

/**
 * Redacts embedded `scheme://user:password@host` credentials inside arbitrary error messages
 * or breadcrumbs (e.g. uncaught `ioredis` / `pg` connection strings) before sending to Sentry.
 */
export function redactEmbeddedUrlCredentials(text: string): string {
  return text.replace(EMBEDDED_URL_CREDENTIALS_REGEX, '$1[Filtered]@')
}

/**
 * Redacts embedded connection-string credentials, `Bearer`/`Basic` auth tokens,
 * and bare AI provider API key prefixes (`sk-or-v1-`, `gsk_`, `nvapi-`)
 * from arbitrary error messages, logs, or Sentry breadcrumbs.
 */
export function redactSensitiveErrorText(text: string): string {
  return redactEmbeddedUrlCredentials(text)
    .replace(AUTH_SCHEME_SECRET_REGEX, '$1 [Filtered]')
    .replace(PROVIDER_API_KEY_PREFIX_REGEX, '[Filtered]')
}
