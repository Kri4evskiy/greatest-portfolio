const ANSI_ESCAPE_REGEX = new RegExp(`${String.fromCharCode(0x1b)}\\[[0-9;]*[a-zA-Z]`, 'g')

/**
 * Strips ANSI escape sequences, CR/LF, and ASCII control characters from user-controlled
 * strings (URLs, telemetry messages) before writing to structured logs to prevent Log Forging.
 */
export function sanitizeLogValue(value: string, maxLength = 300): string {
  const withoutAnsi = value.replace(ANSI_ESCAPE_REGEX, '')
  let cleaned = ''
  for (let i = 0; i < withoutAnsi.length; i += 1) {
    const code = withoutAnsi.charCodeAt(i)
    cleaned += code < 0x20 || code === 0x7f ? ' ' : withoutAnsi[i]
  }
  const trimmed = cleaned.trim()
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength)}…` : trimmed
}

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
 * Redacts both embedded connection-string credentials and `Bearer`/`Basic` auth tokens
 * from arbitrary error messages, logs, or Sentry breadcrumbs.
 */
export function redactSensitiveErrorText(text: string): string {
  return redactEmbeddedUrlCredentials(text).replace(AUTH_SCHEME_SECRET_REGEX, '$1 [Filtered]')
}
