import { AUTH_OAUTH_QUERY_PARAMS, DEFAULT_LOCALE, LOCALE_METADATA, SupportedLocaleEnum } from '@repo/shared-schemas'

export const APP_ROUTES = {
  home: '/',
  architecture: '/architecture',
  cv: '/cv',
  privacy: '/privacy',
  authVerifyEmail: '/auth/verify-email',
  authResetPassword: '/auth/reset-password',
  systemStatus: '/system-status',
  knowledgeBase: '/knowledge-base',
  lab: '/lab',
} as const

export const AUTH_REDIRECT_QUERY_PARAMS = {
  unlock: 'unlock',
  refresh: 'refresh',
  redirect: AUTH_OAUTH_QUERY_PARAMS.redirect,
  authError: AUTH_OAUTH_QUERY_PARAMS.authError,
} as const

export const AUTH_REDIRECT_TARGETS = {
  access: 'access',
  knowledgeBase: 'knowledge-base',
} as const

export type AppStaticRoute = (typeof APP_ROUTES)[keyof typeof APP_ROUTES]

/**
 * Strict Edge Auth Gate:
 * - Public & SEO-indexed routes: `/` (Workfolio Profile), `/architecture` (Case Studies, ADRs & Backlog), `/cv` (PDF + ATS Resume), and `/privacy`.
 * - Protected behind Edge Web Crypto HS256 JWT + Silent Refresh: ALL `/knowledge-base*`
 *   (including `/knowledge-base` hub and `/knowledge-base/this-project/**`), `/system-status*`, and `/lab*`.
 */
export const PROTECTED_ROUTE_PREFIXES = [APP_ROUTES.knowledgeBase, APP_ROUTES.systemStatus, APP_ROUTES.lab] as const
export const AUTH_ACTION_TOKEN_ROUTES = [APP_ROUTES.authVerifyEmail, APP_ROUTES.authResetPassword] as const
const AUTH_ACTION_TOKEN_FORMAT_REGEX = /^[A-Za-z0-9_-]{16,128}$/

const LOCALE_PREFIX_REGEX = /^\/(en|ua|uk|ru)(?=\/|$)/i

function stripLocalePrefix(pathname: string): string {
  const stripped = pathname.replace(LOCALE_PREFIX_REGEX, '')
  return stripped || '/'
}

export function normalizeRoutePathname(pathname: string): string {
  const trimmed = pathname.trim()
  if (!trimmed || trimmed === '/') {
    return '/'
  }
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`
  return withLeadingSlash.replace(/\/+$/, '') || '/'
}

export function isRouteActive(pathname: string, route: AppStaticRoute, matchPrefix = false): boolean {
  if (matchPrefix) {
    return pathname === route || pathname.startsWith(`${route}/`)
  }
  return pathname === route
}

export function buildKnowledgeBasePath(routePath?: string): string {
  if (!routePath) {
    return APP_ROUTES.knowledgeBase
  }
  const normalized = routePath.replace(/^\/+/, '')
  return normalized ? `${APP_ROUTES.knowledgeBase}/${normalized}` : APP_ROUTES.knowledgeBase
}

export function buildLabPath(slug?: string, fromArticleRoutePath?: string): string {
  const normalizedSlug = slug?.replace(/^\/+|\/+$/g, '')
  const basePath = normalizedSlug ? `${APP_ROUTES.lab}/${normalizedSlug}` : APP_ROUTES.lab
  if (!fromArticleRoutePath) {
    return basePath
  }
  const normalizedFrom = fromArticleRoutePath.replace(/^\/+|\/+$/g, '')
  return normalizedFrom ? `${basePath}?from=${encodeURIComponent(normalizedFrom)}` : basePath
}

export function isAuthRedirectTarget(value: string | null | undefined): boolean {
  return value === AUTH_REDIRECT_TARGETS.access || value === AUTH_REDIRECT_TARGETS.knowledgeBase
}

function normalizePathnameForProtection(pathname: string): string {
  const pathnameOnly = pathname.split(/[?#]/)[0] ?? pathname
  let decoded = pathnameOnly
  try {
    decoded = decodeURIComponent(pathnameOnly)
  } catch {
    // Preserve raw pathname if percent-encoding is malformed
  }
  const collapsedLower = decoded.replace(/\/+/g, '/').toLowerCase()
  return stripLocalePrefix(collapsedLower).replace(/\/+$/, '') || '/'
}

export function isProtectedRoutePath(pathname: string): boolean {
  const normalized = normalizePathnameForProtection(pathname)
  return PROTECTED_ROUTE_PREFIXES.some((prefix) => isRouteActive(normalized, prefix, true))
}

export function isAuthActionTokenRoutePath(pathname: string): boolean {
  const normalized = normalizePathnameForProtection(pathname)
  return AUTH_ACTION_TOKEN_ROUTES.some((route) => isRouteActive(normalized, route, false))
}

export function isValidAuthActionTokenFormat(token: string | null | undefined): boolean {
  const trimmed = token?.trim()
  return Boolean(trimmed && AUTH_ACTION_TOKEN_FORMAT_REGEX.test(trimmed))
}

export function buildLocalizedPath(path: string, locale: string = DEFAULT_LOCALE): string {
  const parsedLocale = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsedLocale.success ? parsedLocale.data : DEFAULT_LOCALE
  const prefix = LOCALE_METADATA[resolvedLocale].urlPrefix
  const normalizedPath = normalizeRoutePathname(path)
  if (normalizedPath === '/') {
    return prefix || '/'
  }
  return `${prefix}${normalizedPath}`
}

export function resolveLocalizedHomePath(pathname: string): string {
  const rawPrefix = pathname.match(LOCALE_PREFIX_REGEX)?.[1]?.toLowerCase()
  const locale = rawPrefix === 'ua' || rawPrefix === 'uk' ? 'uk' : rawPrefix === 'ru' ? 'ru' : DEFAULT_LOCALE
  return buildLocalizedPath(APP_ROUTES.home, locale)
}

/**
 * Open-Redirect & i18n-prefix guard for post-auth redirects.
 * Allows strictly internal paths under `PROTECTED_ROUTE_PREFIXES` (`/knowledge-base*`, `/system-status*`, or `/lab*`)
 * and strips any leading locale prefix so `next-intl`'s locale-aware router never double-prefixes.
 */
export function normalizeAuthRedirectPath(rawPath: string | null | undefined): string {
  const trimmed = rawPath?.trim()
  if (!trimmed?.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return APP_ROUTES.knowledgeBase
  }

  const withoutLocale = stripLocalePrefix(trimmed).replace(/\/+$/, '') || '/'
  return isProtectedRoutePath(withoutLocale) ? withoutLocale : APP_ROUTES.knowledgeBase
}
