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
import { GitHubOAuthService } from '../github-oauth.service.js'

async function createGitHubOAuthHarness() {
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
      GitHubOAuthService,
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
    githubOAuth: moduleRef.get(GitHubOAuthService),
    prisma,
    captureForUser,
    captureAnonymous,
    sendNotification,
  }
}

describe('GitHubOAuthService (PKCE S256, Primary Verified Email & Safe Account Linking)', () => {
  const originalGitHubConfig = appConfig.oauth.github

  beforeEach(() => {
    appConfig.oauth.github = {
      clientId: 'Iv1.test-github-client',
      clientSecret: 'test-github-secret',
    }
  })

  afterEach(() => {
    appConfig.oauth.github = originalGitHubConfig
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('builds a GitHub OAuth URL with PKCE S256 and minimal user:email scope', async () => {
    const { githubOAuth } = await createGitHubOAuthHarness()
    const { authorizationUrl, stateNonce } = await githubOAuth.startAuthorization('ru', '/knowledge-base/nestjs')

    const parsed = new URL(authorizationUrl)
    expect(parsed.origin + parsed.pathname).toBe('https://github.com/login/oauth/authorize')
    expect(parsed.searchParams.get('client_id')).toBe('Iv1.test-github-client')
    expect(parsed.searchParams.get('scope')).toBe('user:email')
    expect(parsed.searchParams.get('code_challenge_method')).toBe('S256')
    expect(parsed.searchParams.get('code_challenge')).toBeTruthy()
    expect(parsed.searchParams.get('state')).toBe(stateNonce)
  })

  it('rejects GitHub HTTP 200 error payload on token exchange and handles access_denied', async () => {
    const { githubOAuth, captureAnonymous } = await createGitHubOAuthHarness()

    const start1 = await githubOAuth.startAuthorization('en', '/knowledge-base')
    const cancelled = await githubOAuth.handleCallback({
      code: undefined,
      state: start1.stateNonce,
      providerError: 'access_denied',
      cookieNonce: start1.stateNonce,
      userAgent: 'Vitest',
    })
    expect(cancelled).toMatchObject({ ok: false, errorCode: 'oauth_cancelled' })
    expect(captureAnonymous).toHaveBeenLastCalledWith(SERVER_ANALYTICS_EVENTS.userLoginFailed, {
      method: 'github',
      reason: 'oauth_cancelled',
    })

    const start2 = await githubOAuth.startAuthorization('en', '/knowledge-base')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ error: 'bad_verification_code' }),
      })),
    )

    const tokenFailed = await githubOAuth.handleCallback({
      code: 'expired-code',
      state: start2.stateNonce,
      providerError: undefined,
      cookieNonce: start2.stateNonce,
      userAgent: 'Vitest',
    })
    expect(tokenFailed).toMatchObject({ ok: false, errorCode: 'oauth_failed' })
    expect(captureAnonymous).toHaveBeenLastCalledWith(SERVER_ANALYTICS_EVENTS.userLoginFailed, {
      method: 'github',
      reason: 'oauth_failed',
    })
  })

  it('rejects GitHub accounts without a primary verified email', async () => {
    const { githubOAuth } = await createGitHubOAuthHarness()
    const { stateNonce } = await githubOAuth.startAuthorization('en', '/knowledge-base')

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('oauth/access_token')) {
          return { ok: true, json: async () => ({ access_token: 'gho_test_token' }) }
        }
        if (url.endsWith('/user/emails')) {
          return {
            ok: true,
            json: async () => [
              { email: 'unverified@example.com', primary: true, verified: false },
              { email: 'secondary@example.com', primary: false, verified: true },
            ],
          }
        }
        return { ok: true, json: async () => ({ id: 42001 }) }
      }),
    )

    const result = await githubOAuth.handleCallback({
      code: 'gh-code-1',
      state: stateNonce,
      providerError: undefined,
      cookieNonce: stateNonce,
      userAgent: 'Vitest',
    })
    expect(result).toMatchObject({ ok: false, errorCode: 'oauth_email_unverified' })
  })

  it('creates a verified USER and safely links existing verified accounts without role elevation', async () => {
    const { githubOAuth, prisma, captureForUser, sendNotification } = await createGitHubOAuthHarness()
    const start = await githubOAuth.startAuthorization('en', '/knowledge-base/this-project')

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('oauth/access_token')) {
          return { ok: true, json: async () => ({ access_token: 'gho_valid_token' }) }
        }
        if (url.endsWith('/user/emails')) {
          return {
            ok: true,
            json: async () => [{ email: 'gh-dev@example.com', primary: true, verified: true }],
          }
        }
        return { ok: true, json: async () => ({ id: 900123 }) }
      }),
    )

    const result = await githubOAuth.handleCallback({
      code: 'gh-code-ok',
      state: start.stateNonce,
      providerError: undefined,
      cookieNonce: start.stateNonce,
      userAgent: 'Vitest',
    })

    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.issued.profile.role).toBe(ROLES.USER)
      expect(result.redirectUrl).toBe(`${appConfig.publicWebOrigin}/knowledge-base/this-project`)
    }

    const linkedUser = await prisma.findUserByOAuthAccount('GITHUB', '900123')
    expect(linkedUser?.email).toBe('gh-dev@example.com')
    expect(linkedUser?.emailVerifiedAt).not.toBeNull()

    expect(sendNotification).toHaveBeenCalledTimes(1)
    expect(sendNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'visitors',
        silent: true,
        dedupKey: `new-account:${linkedUser?.id ?? ''}`,
        html: expect.stringContaining('Method: <code>github</code>'),
      }),
    )
    expect(captureForUser).toHaveBeenCalledWith(linkedUser?.id, SERVER_ANALYTICS_EVENTS.userRegistered, {
      method: 'github',
      locale: 'en',
      hasPreSignupOnboarding: false,
    })
    expect(captureForUser).toHaveBeenCalledWith(linkedUser?.id, SERVER_ANALYTICS_EVENTS.userEmailVerified, {
      role: ROLES.USER,
      method: 'github',
    })

    // Repeat GitHub sign-in for the already-linked account must NOT re-fire Telegram or userRegistered
    sendNotification.mockClear()
    captureForUser.mockClear()
    const repeatStart = await githubOAuth.startAuthorization('en', '/knowledge-base/this-project')
    const repeatResult = await githubOAuth.handleCallback({
      code: 'gh-code-repeat',
      state: repeatStart.stateNonce,
      providerError: undefined,
      cookieNonce: repeatStart.stateNonce,
      userAgent: 'Vitest',
    })
    expect(repeatResult.ok).toBe(true)
    expect(sendNotification).not.toHaveBeenCalled()
    expect(captureForUser).not.toHaveBeenCalledWith(
      expect.anything(),
      SERVER_ANALYTICS_EVENTS.userRegistered,
      expect.anything(),
    )
  })
})
