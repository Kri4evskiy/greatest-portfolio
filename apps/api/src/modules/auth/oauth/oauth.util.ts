import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

export const OAUTH_STATE_COOKIE_NAME = 'auth_oauth_state'
export const OAUTH_STATE_COOKIE_PATH = '/api/auth/oauth'
export const OAUTH_STATE_TTL_SECONDS = 600
export const DEFAULT_OAUTH_REDIRECT_PATH = '/knowledge-base'

const SAFE_REDIRECT_PATH_PATTERN = /^\/(?!\/)[A-Za-z0-9\-._~/]*$/
const MAX_REDIRECT_PATH_LENGTH = 200

/** Cryptographically random URL-safe token (state nonce / OIDC nonce / PKCE verifier). */
export function randomUrlToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url')
}

/** PKCE `S256` code challenge: `BASE64URL(SHA256(code_verifier))`. */
export function pkceChallengeS256(codeVerifier: string): string {
  return createHash('sha256').update(codeVerifier).digest('base64url')
}

/**
 * Open-redirect guard: only same-origin relative paths without `//`, schemes, backslashes,
 * query strings or fragments survive; anything else falls back to the default landing path.
 */
export function sanitizeOAuthRedirectPath(raw: string | null | undefined): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_REDIRECT_PATH_LENGTH) {
    return DEFAULT_OAUTH_REDIRECT_PATH
  }
  if (!SAFE_REDIRECT_PATH_PATTERN.test(raw) || raw.includes('..')) {
    return DEFAULT_OAUTH_REDIRECT_PATH
  }
  return raw
}

export function safeStringEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

export const GoogleIdTokenClaimsSchema = z.object({
  iss: z.string(),
  aud: z.union([z.string(), z.array(z.string())]),
  exp: z.number(),
  sub: z.string().min(1).max(255),
  nonce: z.string().optional(),
  email: z.string().email().optional(),
  email_verified: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
})
export type GoogleIdTokenClaims = z.infer<typeof GoogleIdTokenClaimsSchema>

const GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com'])

/**
 * Decodes the payload of an ID Token received **directly from Google's token endpoint over TLS**
 * (OIDC Core §3.1.3.7 permits skipping signature verification in this case) and validates the
 * `iss`, `aud`, `exp`, and `nonce` claims. Throws on any mismatch.
 */
export function parseAndValidateGoogleIdToken(
  idToken: string,
  expected: { clientId: string; nonce: string; nowMs?: number },
): GoogleIdTokenClaims {
  const segments = idToken.split('.')
  if (segments.length !== 3 || !segments[1]) {
    throw new Error('Malformed ID token')
  }

  const payload: unknown = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8'))
  const claims = GoogleIdTokenClaimsSchema.parse(payload)

  if (!GOOGLE_ISSUERS.has(claims.iss)) {
    throw new Error('Unexpected ID token issuer')
  }
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  if (!audiences.includes(expected.clientId)) {
    throw new Error('ID token audience mismatch')
  }
  if (claims.exp * 1_000 <= (expected.nowMs ?? Date.now())) {
    throw new Error('ID token expired')
  }
  if (!claims.nonce || !safeStringEqual(claims.nonce, expected.nonce)) {
    throw new Error('ID token nonce mismatch')
  }
  return claims
}

export function isEmailVerifiedClaim(value: GoogleIdTokenClaims['email_verified']): boolean {
  return value === true || value === 'true'
}
