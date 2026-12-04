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

const EMBEDDED_URL_CREDENTIALS_REGEX = /([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)([^/\s:@]+:[^/\s@]*@)/g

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
