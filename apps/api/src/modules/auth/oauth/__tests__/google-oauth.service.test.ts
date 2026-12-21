import { JwtModule } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import { ROLES, SERVER_ANALYTICS_EVENTS } from '@repo/shared-schemas'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PostHogService } from '../../../../common/observability/posthog.service.js'
import { TelegramNotifierService } from '../../../../common/observability/telegram-notifier.service.js'
import { appConfig } from '../../../../config/app.config.js'
import { MailService } from '../../../../mail/mail.service.js'
import { PrismaService } from '../../../../prisma/prisma.service.js'
import { TelemetryService } from '../../../telemetry/telemetry.service.js'
import { AuthService } from '../../auth.service.js'
import { GoogleOAuthService } from '../google-oauth.service.js'

function createFakeIdToken(claims: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
  const body = Buffer.from(JSON.stringify(claims)).toString('base64url')
  return `${header}.${body}.sig`
}

async function createGoogleOAuthHarness() {
  const prisma = new PrismaService()
  const captureForUser = vi.fn()
  const captureAnonymous = vi.fn()
  const sendNotification = vi.fn().mockResolvedValue(true)
  const moduleRef = await Test.createTestingModule({
    imports: [
      JwtModule.register({
        secret: appConfig.jwtSecret,
        signOptions: { algorithm: 'HS256', expiresIn: '15m' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    ],
    providers: [
      AuthService,
      GoogleOAuthService,
      { provide: PrismaService, useValue: prisma },
      { provide: TelemetryService, useValue: { publishEvent: vi.fn(async () => undefined) } },
      { provide: PostHogService, useValue: { captureForUser, captureAnonymous } },
      { provide: TelegramNotifierService, useValue: { sendNotification } },
      {
        provide: MailService,
        useValue: {
          sendVerificationEmail: vi.fn(async () => ({ delivered: true, provider: 'console' })),
          sendPasswordResetEmail: vi.fn(async () => ({ delivered: true, provider: 'console' })),
        },
      },
    ],
  }).compile()

  return {
    googleOAuth: moduleRef.get(GoogleOAuthService),
    prisma,
    captureForUser,
    captureAnonymous,
    sendNotification,
  }
}

describe('GoogleOAuthService (PKCE S256, CSRF/Replay Protection & Safe Account Linking)', () => {
  const originalGoogleConfig = appConfig.oauth.google

  beforeEach(() => {
    appConfig.oauth.google = {
      clientId: 'test-google-client.apps.googleusercontent.com',
      clientSecret: 'test-google-secret',
    }
  })

  afterEach(() => {
    appConfig.oauth.google = originalGoogleConfig
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('builds a Google OIDC Authorization URL with PKCE S256 and minimal scopes', async () => {
    const { googleOAuth } = await createGoogleOAuthHarness()
    const { authorizationUrl, stateNonce } = await googleOAuth.startAuthorization('ru', '/knowledge-base/react/hooks')

    const parsed = new URL(authorizationUrl)
    expect(parsed.origin + parsed.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    expect(parsed.searchParams.get('client_id')).toBe('test-google-client.apps.googleusercontent.com')
    expect(parsed.searchParams.get('response_type')).toBe('code')
    expect(parsed.searchParams.get('scope')).toBe('openid email')
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256')
    expect(parsed.searchParams.get('code_challenge')).toBeTruthy()
    expect(parsed.searchParams.get('state')).toBe(stateNonce)
    expect(parsed.searchParams.get('nonce')).toBeTruthy()
  })

  it('rejects missing or mismatched CSRF state cookie and blocks state replay', async () => {
    const { googleOAuth, captureAnonymous } = await createGoogleOAuthHarness()
    const { stateNonce } = await googleOAuth.startAuthorization('en', '/knowledge-base')

    const mismatch = await googleOAuth.handleCallback({
      code: 'auth-code-1',
      state: stateNonce,
      providerError: undefined,
      cookieNonce: 'wrong-cookie',
      userAgent: 'Vitest',
    })
    expect(mismatch).toMatchObject({ ok: false, errorCode: 'oauth_failed' })
    expect(captureAnonymous).toHaveBeenLastCalledWith(SERVER_ANALYTICS_EVENTS.userLoginFailed, {
      method: 'google',
      reason: 'oauth_failed',
    })

    const cancelled = await googleOAuth.handleCallback({
      code: undefined,
      state: stateNonce,
      providerError: 'access_denied',
      cookieNonce: stateNonce,
      userAgent: 'Vitest',
    })
    expect(cancelled).toMatchObject({ ok: false, errorCode: 'oauth_cancelled' })
    expect(captureAnonymous).toHaveBeenLastCalledWith(SERVER_ANALYTICS_EVENTS.userLoginFailed, {
      method: 'google',
      reason: 'oauth_cancelled',
    })

    // State was burned by cancellation; replaying it must fail
    const replayed = await googleOAuth.handleCallback({
      code: 'auth-code-1',
      state: stateNonce,
      providerError: undefined,
      cookieNonce: stateNonce,
      userAgent: 'Vitest',
    })
    expect(replayed).toMatchObject({ ok: false, errorCode: 'oauth_failed' })
  })

  it('rejects unverified Google email claims without creating a user', async () => {
    const { googleOAuth, prisma } = await createGoogleOAuthHarness()
    const { authorizationUrl, stateNonce } = await googleOAuth.startAuthorization('en', '/knowledge-base')
    const oidcNonce = new URL(authorizationUrl).searchParams.get('nonce') ?? ''

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id_token: createFakeIdToken({
            iss: 'https://accounts.google.com',
            aud: 'test-google-client.apps.googleusercontent.com',
            exp: Math.floor(Date.now() / 1_000) + 300,
            sub: 'google-unverified-1',
            nonce: oidcNonce,
            email: 'unverified-google@example.com',
            email_verified: false,
          }),
        }),
      })),
    )

    const result = await googleOAuth.handleCallback({
      code: 'auth-code-2',
      state: stateNonce,
      providerError: undefined,
      cookieNonce: stateNonce,
      userAgent: 'Vitest',
    })

    expect(result).toMatchObject({ ok: false, errorCode: 'oauth_email_unverified' })
    await expect(prisma.findUserByEmail('unverified-google@example.com')).resolves.toBeNull()
  })

  it('blocks pre-hijacking when an existing local account has an unverified email', async () => {
    const { googleOAuth, prisma } = await createGoogleOAuthHarness()
    await prisma.createUser({
      email: 'pending@example.com',
      passwordHash: 'hash',
      role: ROLES.USER,
      emailVerifiedAt: null,
    })

    const { authorizationUrl, stateNonce } = await googleOAuth.startAuthorization('en', '/knowledge-base')
    const oidcNonce = new URL(authorizationUrl).searchParams.get('nonce') ?? ''

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id_token: createFakeIdToken({
            iss: 'https://accounts.google.com',
            aud: 'test-google-client.apps.googleusercontent.com',
            exp: Math.floor(Date.now() / 1_000) + 300,
            sub: 'google-sub-conflict',
            nonce: oidcNonce,
            email: 'pending@example.com',
            email_verified: true,
          }),
        }),
      })),
    )

    const result = await googleOAuth.handleCallback({
      code: 'auth-code-3',
      state: stateNonce,
      providerError: undefined,
      cookieNonce: stateNonce,
      userAgent: 'Vitest',
    })

    expect(result).toMatchObject({ ok: false, errorCode: 'oauth_account_conflict' })
  })

  it('creates a verified USER for a new Google account and safely links verified existing accounts without role promotion', async () => {
    const { googleOAuth, prisma, captureForUser, sendNotification } = await createGoogleOAuthHarness()

    // 1. New user flow -> creates USER with emailVerifiedAt set, notifies Telegram & emits registration analytics
    const start1 = await googleOAuth.startAuthorization('uk', '/knowledge-base/this-project')
    const nonce1 = new URL(start1.authorizationUrl).searchParams.get('nonce') ?? ''

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id_token: createFakeIdToken({
            iss: 'https://accounts.google.com',
            aud: 'test-google-client.apps.googleusercontent.com',
            exp: Math.floor(Date.now() / 1_000) + 300,
            sub: 'google-sub-new',
            nonce: nonce1,
            email: 'new-oauth@example.com',
            email_verified: true,
          }),
        }),
      })),
    )

    const res1 = await googleOAuth.handleCallback({
      code: 'code-new',
      state: start1.stateNonce,
      providerError: undefined,
      cookieNonce: start1.stateNonce,
      userAgent: 'Vitest',
    })

    expect(res1.ok).toBe(true)
    if (res1.ok) {
      expect(res1.issued.profile.role).toBe(ROLES.USER)
      expect(res1.redirectUrl).toBe(`${appConfig.publicWebOrigin}/ua/knowledge-base/this-project`)
    }
    const createdUser = await prisma.findUserByEmail('new-oauth@example.com')
    expect(createdUser?.emailVerifiedAt).not.toBeNull()

    expect(sendNotification).toHaveBeenCalledTimes(1)
    expect(sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'visitors',
        silent: true,
        dedupKey: `new-account:${createdUser?.id ?? ''}`,
        html: expect.stringContaining('Method: <code>google</code>'),
      }),
    )
    expect(captureForUser).toHaveBeenCalledWith(createdUser?.id, SERVER_ANALYTICS_EVENTS.userRegistered, {
      method: 'google',
      locale: 'uk',
      hasPreSignupOnboarding: false,
    })
    expect(captureForUser).toHaveBeenCalledWith(createdUser?.id, SERVER_ANALYTICS_EVENTS.userEmailVerified, {
      role: ROLES.USER,
      method: 'google',
    })

    // 1b. Repeat Google login for the same already-linked user must NOT re-send Telegram or userRegistered
    sendNotification.mockClear()
    captureForUser.mockClear()
    const start1Repeat = await googleOAuth.startAuthorization('uk', '/knowledge-base/this-project')
    const nonce1Repeat = new URL(start1Repeat.authorizationUrl).searchParams.get('nonce') ?? ''

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id_token: createFakeIdToken({
            iss: 'https://accounts.google.com',
            aud: 'test-google-client.apps.googleusercontent.com',
            exp: Math.floor(Date.now() / 1_000) + 300,
            sub: 'google-sub-new',
            nonce: nonce1Repeat,
            email: 'new-oauth@example.com',
            email_verified: true,
          }),
        }),
      })),
    )

    const res1Repeat = await googleOAuth.handleCallback({
      code: 'code-repeat',
      state: start1Repeat.stateNonce,
      providerError: undefined,
      cookieNonce: start1Repeat.stateNonce,
      userAgent: 'Vitest',
    })
    expect(res1Repeat.ok).toBe(true)
    expect(sendNotification).not.toHaveBeenCalled()
    expect(captureForUser).not.toHaveBeenCalledWith(
      expect.anything(),
      SERVER_ANALYTICS_EVENTS.userRegistered,
      expect.anything(),
    )

    // 2. Existing verified ADMIN user -> links OAuth, keeps role intact, and does NOT fire new-account alerts
    await prisma.createUser({
      email: 'verified-admin@example.com',
      passwordHash: 'hash',
      role: ROLES.ADMIN,
      emailVerifiedAt: new Date(),
    })

    const start2 = await googleOAuth.startAuthorization('en', '/system-status')
    const nonce2 = new URL(start2.authorizationUrl).searchParams.get('nonce') ?? ''

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          id_token: createFakeIdToken({
            iss: 'https://accounts.google.com',
            aud: 'test-google-client.apps.googleusercontent.com',
            exp: Math.floor(Date.now() / 1_000) + 300,
            sub: 'google-sub-admin',
            nonce: nonce2,
            email: 'verified-admin@example.com',
            email_verified: true,
          }),
        }),
      })),
    )

    const res2 = await googleOAuth.handleCallback({
      code: 'code-admin',
      state: start2.stateNonce,
      providerError: undefined,
      cookieNonce: start2.stateNonce,
      userAgent: 'Vitest',
    })

    expect(res2.ok).toBe(true)
    if (res2.ok) {
      expect(res2.issued.profile.role).toBe(ROLES.ADMIN)
      expect(res2.redirectUrl).toBe(`${appConfig.publicWebOrigin}/system-status`)
    }
    expect(sendNotification).not.toHaveBeenCalled()
  })
})
