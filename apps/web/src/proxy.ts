import { KB_ACCESS_COOKIE_NAME, KB_HAS_REFRESH_COOKIE_NAME, KB_HAS_REFRESH_COOKIE_VALUE } from '@repo/shared-schemas'
import { type NextRequest, NextResponse } from 'next/server'
import createMiddleware from 'next-intl/middleware'
import {
  AUTH_REDIRECT_QUERY_PARAMS,
  AUTH_REDIRECT_TARGETS,
  isAuthActionTokenRoutePath,
  isProtectedRoutePath,
  isValidAuthActionTokenFormat,
} from './shared/i18n/app-routes'
import { routing } from './shared/i18n/routing'
import { verifyEdgeJwtHs256 } from './shared/lib/edge-jwt'

const handleI18nRouting = createMiddleware(routing)

const LOCALE_PREFIX_MATCH_REGEX = /^\/(en|ua|uk|ru)(?=\/|$)/i

function resolveLocalizedHomePath(pathname: string): string {
  const rawLocale = pathname.match(LOCALE_PREFIX_MATCH_REGEX)?.[1]?.toLowerCase()
  const matchedLocale = rawLocale === 'uk' ? 'ua' : rawLocale
  return matchedLocale && matchedLocale !== routing.defaultLocale ? `/${matchedLocale}` : '/'
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl

  // Zero-flicker Edge gate for single-use email link routes (`/auth/verify-email`, `/auth/reset-password`):
  // Never require a session cookie (legitimate recipients arrive unauthenticated from email),
  // but immediately 307-redirect manual/scrubbed/malformed visits with no valid-format `?token=`.
  if (isAuthActionTokenRoutePath(pathname)) {
    const actionToken = request.nextUrl.searchParams.get('token')
    if (!isValidAuthActionTokenFormat(actionToken)) {
      const redirectUrl = new URL(resolveLocalizedHomePath(pathname), request.url)
      const response = NextResponse.redirect(redirectUrl)
      response.headers.set('Cache-Control', 'no-store, private')
      return response
    }

    const response = handleI18nRouting(request)
    response.headers.set('Cache-Control', 'no-store, private')
    response.headers.set('Referrer-Policy', 'no-referrer')
    return response
  }

  // Strict Edge Auth boundary: `/`, `/architecture`, `/cv`, and `/privacy` remain publicly accessible & SEO-indexed;
  // ALL `/knowledge-base*` (including `this-project/**`), `/system-status*`, and `/lab*` require
  // a valid Edge-verified HS256 `kb_access_token` cookie (or trigger Silent Refresh).
  if (isProtectedRoutePath(pathname)) {
    const token = request.cookies.get(KB_ACCESS_COOKIE_NAME)?.value
    const isValid = await verifyEdgeJwtHs256(token)

    if (!isValid) {
      const homePath = resolveLocalizedHomePath(pathname)
      const redirectUrl = new URL(homePath, request.url)
      const hasRefreshMarker = request.cookies.get(KB_HAS_REFRESH_COOKIE_NAME)?.value === KB_HAS_REFRESH_COOKIE_VALUE

      // Gold-Standard Silent Refresh Bounce:
      // If the short-lived 15m access cookie expired while the 7d refresh session is still alive,
      // route through a silent client refresh handshake instead of interrupting with AuthModal.
      redirectUrl.searchParams.set(
        hasRefreshMarker ? AUTH_REDIRECT_QUERY_PARAMS.refresh : AUTH_REDIRECT_QUERY_PARAMS.unlock,
        AUTH_REDIRECT_TARGETS.access,
      )
      redirectUrl.searchParams.set(AUTH_REDIRECT_QUERY_PARAMS.redirect, pathname)

      const response = NextResponse.redirect(redirectUrl)
      if (token) {
        response.cookies.delete(KB_ACCESS_COOKIE_NAME)
      }
      return response
    }
  }

  return handleI18nRouting(request)
}

// Explicitly exclude known static asset extensions instead of blanket `.*\..*`
// so future Knowledge Base slugs containing dots (e.g. `next.js-16`) never bypass Edge Auth.
export const config = {
  matcher: [
    '/((?!api|monitoring|sentry-tunnel|ingest|search-index|icon|apple-icon|_next|_vercel|(?:(?:en|ua|uk|ru)/)?opengraph-image(?=$|[-/])|.*\\.(?:ico|png|jpg|jpeg|gif|svg|webp|avif|pdf|css|js|mjs|map|woff|woff2|ttf|otf|txt|xml|json|webmanifest)$).*)',
  ],
}
