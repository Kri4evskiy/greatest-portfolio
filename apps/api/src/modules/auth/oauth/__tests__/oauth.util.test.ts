import { describe, expect, it } from 'vitest'
import {
  DEFAULT_OAUTH_REDIRECT_PATH,
  isEmailVerifiedClaim,
  parseAndValidateGoogleIdToken,
  pkceChallengeS256,
  sanitizeOAuthRedirectPath,
} from '../oauth.util.js'

function createFakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${header}.${body}.signature`
}

describe('oauth.util', () => {
  it('computes RFC 7636 PKCE S256 challenge matching the specification vector', () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    expect(pkceChallengeS256(verifier)).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })

  it('sanitizes OAuth redirect paths and rejects open-redirect payloads', () => {
    expect(sanitizeOAuthRedirectPath('/knowledge-base/react/hooks')).toBe('/knowledge-base/react/hooks')
    expect(sanitizeOAuthRedirectPath('/system-status')).toBe('/system-status')

    expect(sanitizeOAuthRedirectPath(undefined)).toBe(DEFAULT_OAUTH_REDIRECT_PATH)
    expect(sanitizeOAuthRedirectPath('')).toBe(DEFAULT_OAUTH_REDIRECT_PATH)
    expect(sanitizeOAuthRedirectPath('//evil.example')).toBe(DEFAULT_OAUTH_REDIRECT_PATH)
    expect(sanitizeOAuthRedirectPath('https://evil.example/cb')).toBe(DEFAULT_OAUTH_REDIRECT_PATH)
    expect(sanitizeOAuthRedirectPath('/knowledge-base/../secret')).toBe(DEFAULT_OAUTH_REDIRECT_PATH)
    expect(sanitizeOAuthRedirectPath('/knowledge-base?next=https://evil.example')).toBe(DEFAULT_OAUTH_REDIRECT_PATH)
    expect(sanitizeOAuthRedirectPath(`/${'a'.repeat(250)}`)).toBe(DEFAULT_OAUTH_REDIRECT_PATH)
  })

  it('validates Google ID token claims (iss, aud, exp, nonce) and rejects tampering', () => {
    const nowMs = 1_700_000_000_000
    const validExp = Math.floor(nowMs / 1_000) + 300
    const expected = { clientId: 'client-123.apps.googleusercontent.com', nonce: 'nonce-abc', nowMs }

    const validJwt = createFakeJwt({
      iss: 'https://accounts.google.com',
      aud: 'client-123.apps.googleusercontent.com',
      exp: validExp,
      sub: 'google-sub-1',
      nonce: 'nonce-abc',
      email: 'dev@example.com',
      email_verified: true,
    })

    expect(parseAndValidateGoogleIdToken(validJwt, expected)).toMatchObject({
      sub: 'google-sub-1',
      email: 'dev@example.com',
      email_verified: true,
    })

    expect(() => parseAndValidateGoogleIdToken('not-a-jwt', expected)).toThrow('Malformed ID token')
    expect(() =>
      parseAndValidateGoogleIdToken(
        createFakeJwt({
          iss: 'https://evil.example',
          aud: expected.clientId,
          exp: validExp,
          sub: '1',
          nonce: expected.nonce,
        }),
        expected,
      ),
    ).toThrow('Unexpected ID token issuer')

    expect(() =>
      parseAndValidateGoogleIdToken(
        createFakeJwt({
          iss: 'accounts.google.com',
          aud: 'wrong-client',
          exp: validExp,
          sub: '1',
          nonce: expected.nonce,
        }),
        expected,
      ),
    ).toThrow('ID token audience mismatch')

    expect(() =>
      parseAndValidateGoogleIdToken(
        createFakeJwt({
          iss: 'https://accounts.google.com',
          aud: expected.clientId,
          exp: Math.floor(nowMs / 1_000) - 1,
          sub: '1',
          nonce: expected.nonce,
        }),
        expected,
      ),
    ).toThrow('ID token expired')

    expect(() =>
      parseAndValidateGoogleIdToken(
        createFakeJwt({
          iss: 'https://accounts.google.com',
          aud: expected.clientId,
          exp: validExp,
          sub: '1',
          nonce: 'wrong-nonce',
        }),
        expected,
      ),
    ).toThrow('ID token nonce mismatch')
  })

  it('normalizes boolean and string email_verified claims', () => {
    expect(isEmailVerifiedClaim(true)).toBe(true)
    expect(isEmailVerifiedClaim('true')).toBe(true)
    expect(isEmailVerifiedClaim(false)).toBe(false)
    expect(isEmailVerifiedClaim('false')).toBe(false)
    expect(isEmailVerifiedClaim(undefined)).toBe(false)
  })
})
