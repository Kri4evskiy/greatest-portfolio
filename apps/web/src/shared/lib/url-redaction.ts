const SENSITIVE_AUTH_PATHNAME_REGEX = /(?:^|\/)auth\/(?:reset-password|verify-email)(?:\/|$)/i
const SENSITIVE_QUERY_KEYS = new Set([
  'token',
  'code',
  'state',
  'secret',
  'password',
  'resettoken',
  'verificationtoken',
])
const SENSITIVE_QUERY_TOKEN_REGEX =
  /([?&#](?:token|code|state|secret|password|resetToken|verificationToken)=)[^&#\s]+/gi

const URL_BEARING_PROPERTY_KEYS = [
  '$current_url',
  '$referrer',
  '$pathname',
  '$prev_pageview_pathname',
  '$initial_current_url',
  '$initial_referrer',
] as const

/**
 * Returns `true` for credential-carrying auth action routes whose query strings and fragments
 * must never be forwarded to analytics or error-tracking SaaS providers.
 */
export function isSensitiveAuthPathname(pathname: string): boolean {
  const pathWithoutQueryOrHash = pathname.split(/[?#]/, 1)[0] ?? pathname
  return SENSITIVE_AUTH_PATHNAME_REGEX.test(pathWithoutQueryOrHash)
}

function redactSearchOrHashParams(rawParams: string, prefix: '?' | '#'): string {
  if (!rawParams || rawParams === prefix) {
    return ''
  }

  const body = rawParams.startsWith(prefix) ? rawParams.slice(1) : rawParams
  const segments = body.split('&').map((segment) => {
    const eqIndex = segment.indexOf('=')
    if (eqIndex <= 0) {
      return segment
    }
    const rawKey = segment.slice(0, eqIndex)
    let normalizedKey = rawKey.toLowerCase()
    try {
      normalizedKey = decodeURIComponent(rawKey).toLowerCase()
    } catch {
      // Keep raw lowercase key when percent-encoding is malformed
    }
    return SENSITIVE_QUERY_KEYS.has(normalizedKey) ? `${rawKey}=[Filtered]` : segment
  })

  return `${prefix}${segments.join('&')}`
}

/**
 * Scrubs single-use auth tokens and sensitive query/hash parameters from full or relative URLs.
 * On `/auth/reset-password` and `/auth/verify-email` (including localized prefixes), strips the
 * entire query string and fragment so unconsumed tokens never leave the browser.
 */
export function redactSensitiveUrl(value: string): string {
  if (/^https?:\/\//i.test(value)) {
    try {
      const parsed = new URL(value)
      if (isSensitiveAuthPathname(parsed.pathname)) {
        return `${parsed.origin}${parsed.pathname}`
      }
      const safeSearch = redactSearchOrHashParams(parsed.search, '?')
      const safeHash = redactSearchOrHashParams(parsed.hash, '#')
      return `${parsed.origin}${parsed.pathname}${safeSearch}${safeHash}`
    } catch {
      // Fall through to regex-based scrubbing for malformed URLs
    }
  }

  const pathOnly = value.split(/[?#]/, 1)[0] ?? value
  if (isSensitiveAuthPathname(pathOnly)) {
    return pathOnly
  }

  return value.replace(SENSITIVE_QUERY_TOKEN_REGEX, '$1[Filtered]')
}

/**
 * Builds a sanitized `$current_url` for SPA `$pageview` events without exposing sensitive query strings.
 */
export function buildSafePageviewUrl(origin: string, pathname: string, searchParamsString: string): string {
  if (isSensitiveAuthPathname(pathname)) {
    return `${origin}${pathname}`
  }
  const suffix = searchParamsString ? `?${searchParamsString}` : ''
  return redactSensitiveUrl(`${origin}${pathname}${suffix}`)
}

function sanitizePropertyBag<P extends Record<string, unknown>>(bag: P): P {
  let mutated = false
  const updates: Record<string, unknown> = {}

  for (const key of URL_BEARING_PROPERTY_KEYS) {
    const rawValue = bag[key]
    if (typeof rawValue !== 'string' || rawValue.length === 0) {
      continue
    }
    const safeValue = redactSensitiveUrl(rawValue)
    if (safeValue !== rawValue) {
      updates[key] = safeValue
      mutated = true
    }
  }

  return mutated ? { ...bag, ...updates } : bag
}

/**
 * PostHog `before_send` sanitizer that redacts sensitive URL properties (`$current_url`,
 * `$referrer`, `$pathname`, `$initial_current_url`, etc.) across `$pageview`, `$pageleave`,
 * `$autocapture`, and `$exception` payloads.
 */
export function sanitizePosthogEvent<
  T extends {
    properties?: Record<string, unknown>
    $set?: Record<string, unknown>
    $set_once?: Record<string, unknown>
  },
>(event: T): T {
  const nextProperties = event.properties ? sanitizePropertyBag(event.properties) : event.properties
  const nextSet = event.$set ? sanitizePropertyBag(event.$set) : event.$set
  const nextSetOnce = event.$set_once ? sanitizePropertyBag(event.$set_once) : event.$set_once

  if (nextProperties === event.properties && nextSet === event.$set && nextSetOnce === event.$set_once) {
    return event
  }

  return {
    ...event,
    ...(nextProperties ? { properties: nextProperties } : {}),
    ...(nextSet ? { $set: nextSet } : {}),
    ...(nextSetOnce ? { $set_once: nextSetOnce } : {}),
  }
}
