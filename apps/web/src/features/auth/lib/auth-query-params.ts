import { AUTH_REDIRECT_QUERY_PARAMS, isAuthRedirectTarget } from '@/shared/routes/app-routes'

interface SearchParamsLike {
  get(name: string): string | null
  has(name: string): boolean
  toString(): string
}

const AUTH_QUERY_PARAM_KEYS = Object.values(AUTH_REDIRECT_QUERY_PARAMS)

/**
 * Returns `pathname` with transient auth redirect/error query params removed
 * (`unlock`, `refresh`, `redirect`, `authError`) while preserving unrelated query params (e.g. `utm_*`).
 * Returns `null` when no auth query params are present so callers can skip redundant `router.replace`.
 */
export function buildCleanedAuthUrl(pathname: string, searchParams: SearchParamsLike): string | null {
  const hasUnlockParam = isAuthRedirectTarget(searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.unlock))
  const hasRefreshParam = isAuthRedirectTarget(searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.refresh))
  const hasAuthErrorParam = searchParams.has(AUTH_REDIRECT_QUERY_PARAMS.authError)

  if (!hasUnlockParam && !hasRefreshParam && !hasAuthErrorParam) {
    return null
  }

  const nextParams = new URLSearchParams(searchParams.toString())
  for (const key of AUTH_QUERY_PARAM_KEYS) {
    nextParams.delete(key)
  }

  const queryString = nextParams.toString()
  return queryString ? `${pathname}?${queryString}` : pathname
}
