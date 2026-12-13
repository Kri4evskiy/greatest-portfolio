import {
  API_ENDPOINTS,
  AUTH_OAUTH_QUERY_PARAMS,
  type OAuthErrorCode,
  OAuthErrorCodeSchema,
  type OAuthProvider,
  resolveEndpoint,
} from '@repo/shared-schemas'

/** Validates `?authError=<code>` against the shared OAuth error code allowlist. */
export function parseOAuthErrorCode(raw: string | null | undefined): OAuthErrorCode | null {
  const parsed = OAuthErrorCodeSchema.safeParse(raw)
  return parsed.success ? parsed.data : null
}

/** Builds the same-origin OAuth entry route using the shared endpoint contract. */
export function buildOAuthStartHref(
  provider: OAuthProvider,
  redirectPath: string | undefined,
  locale: string | undefined,
): string {
  const params = new URLSearchParams()
  if (redirectPath) {
    params.set(AUTH_OAUTH_QUERY_PARAMS.redirect, redirectPath)
  }
  if (locale) {
    params.set(AUTH_OAUTH_QUERY_PARAMS.locale, locale)
  }
  const query = params.toString()
  const basePath = resolveEndpoint(API_ENDPOINTS.authOAuthStart, { provider })
  return `${basePath}${query ? `?${query}` : ''}`
}
