import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import {
  API_ENDPOINTS,
  DEFAULT_LOCALE,
  OAUTH_PROVIDERS,
  type OAuthErrorCode,
  resolveEndpoint,
  type SupportedLocale,
} from '@repo/shared-schemas'
import * as Sentry from '@sentry/nestjs'
import { z } from 'zod'
import { appConfig } from '../../../config/app.config.js'
import { PrismaService } from '../../../prisma/prisma.service.js'
import { RedisService } from '../../../redis/redis.service.js'
import { AuthService } from '../auth.service.js'
import { pkceChallengeS256, randomUrlToken, safeStringEqual, sanitizeOAuthRedirectPath } from './oauth.util.js'
import {
  buildOAuthFailureRedirect,
  buildOAuthSuccessRedirect,
  type OAuthAuthorizationStart,
  type OAuthCallbackResult,
  OAuthFlowError,
  OAuthStateStore,
  resolveOrLinkOAuthUser,
} from './oauth-flow.helper.js'

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize'
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token'
const GITHUB_USER_URL = 'https://api.github.com/user'
const GITHUB_USER_EMAILS_URL = 'https://api.github.com/user/emails'
const GITHUB_PROVIDER = 'GITHUB'
const GITHUB_HTTP_TIMEOUT_MS = 5_000
const GITHUB_API_HEADERS = {
  Accept: 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'Greatest-Workfolio-API',
} as const

const GitHubTokenResponseSchema = z.object({
  access_token: z.string().min(1).optional(),
  error: z.string().optional(),
})

const GitHubUserSchema = z.object({
  id: z.number().int().positive(),
})

const GitHubEmailListSchema = z.array(
  z.object({
    email: z.string().email(),
    primary: z.boolean(),
    verified: z.boolean(),
  }),
)

@Injectable()
export class GitHubOAuthService {
  private readonly logger = new Logger(GitHubOAuthService.name)
  private readonly states = new OAuthStateStore()

  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {}

  isConfigured(): boolean {
    return Boolean(appConfig.oauth.github)
  }

  private get redirectUri(): string {
    return `${appConfig.publicWebOrigin}${resolveEndpoint(API_ENDPOINTS.authOAuthCallback, { provider: OAUTH_PROVIDERS.github })}`
  }

  buildFailureRedirect(locale: SupportedLocale, errorCode: OAuthErrorCode): string {
    return buildOAuthFailureRedirect(locale, errorCode)
  }

  /** Step 1: creates PKCE S256 + single-use state and returns the GitHub authorization URL. */
  async startAuthorization(
    locale: SupportedLocale,
    rawRedirectPath: string | undefined,
  ): Promise<OAuthAuthorizationStart> {
    const github = appConfig.oauth.github
    if (!github) {
      throw new OAuthFlowError('oauth_not_configured')
    }

    const stateNonce = randomUrlToken()
    const codeVerifier = randomUrlToken(48)

    await this.states.save(this.redis, stateNonce, {
      provider: OAUTH_PROVIDERS.github,
      nonce: stateNonce,
      codeVerifier,
      redirectPath: sanitizeOAuthRedirectPath(rawRedirectPath),
      locale,
    })

    const params = new URLSearchParams({
      client_id: github.clientId,
      redirect_uri: this.redirectUri,
      scope: 'user:email',
      state: stateNonce,
      code_challenge: pkceChallengeS256(codeVerifier),
      code_challenge_method: 'S256',
    })

    return { authorizationUrl: `${GITHUB_AUTHORIZE_URL}?${params.toString()}`, stateNonce }
  }

  private async exchangeCodeForAccessToken(code: string, codeVerifier: string): Promise<string> {
    const github = appConfig.oauth.github
    if (!github) {
      throw new OAuthFlowError('oauth_not_configured')
    }

    const response = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': GITHUB_API_HEADERS['User-Agent'],
      },
      body: JSON.stringify({
        client_id: github.clientId,
        client_secret: github.clientSecret,
        code,
        redirect_uri: this.redirectUri,
        code_verifier: codeVerifier,
      }),
      signal: AbortSignal.timeout(GITHUB_HTTP_TIMEOUT_MS),
    })

    if (!response.ok) {
      throw new Error(`GitHub token endpoint responded with HTTP ${response.status}`)
    }

    const parsed = GitHubTokenResponseSchema.parse(await response.json())
    // GitHub returns HTTP 200 with `{ error: "..." }` on invalid/expired codes.
    if (parsed.error || !parsed.access_token) {
      throw new Error(`GitHub token exchange failed: ${parsed.error ?? 'missing_access_token'}`)
    }
    return parsed.access_token
  }

  private async fetchVerifiedIdentity(accessToken: string): Promise<{ providerAccountId: string; email: string }> {
    const authHeaders = {
      ...GITHUB_API_HEADERS,
      Authorization: `Bearer ${accessToken}`,
    }

    const [userResponse, emailsResponse] = await Promise.all([
      fetch(GITHUB_USER_URL, { headers: authHeaders, signal: AbortSignal.timeout(GITHUB_HTTP_TIMEOUT_MS) }),
      fetch(GITHUB_USER_EMAILS_URL, { headers: authHeaders, signal: AbortSignal.timeout(GITHUB_HTTP_TIMEOUT_MS) }),
    ])

    if (!userResponse.ok) {
      throw new Error(`GitHub /user responded with HTTP ${userResponse.status}`)
    }
    if (!emailsResponse.ok) {
      throw new Error(`GitHub /user/emails responded with HTTP ${emailsResponse.status}`)
    }

    const user = GitHubUserSchema.parse(await userResponse.json())
    const emails = GitHubEmailListSchema.parse(await emailsResponse.json())
    const primaryVerified = emails.find((entry) => entry.primary && entry.verified)

    if (!primaryVerified) {
      throw new OAuthFlowError('oauth_email_unverified')
    }

    return {
      providerAccountId: String(user.id),
      email: primaryVerified.email,
    }
  }

  /** Step 2: validates state/CSRF, exchanges code (PKCE), verifies primary email and issues our session. */
  async handleCallback(input: {
    code: string | undefined
    state: string | undefined
    providerError: string | undefined
    cookieNonce: string | undefined
    userAgent: string | undefined
  }): Promise<OAuthCallbackResult> {
    let locale: SupportedLocale = DEFAULT_LOCALE
    try {
      if (!appConfig.oauth.github) {
        throw new OAuthFlowError('oauth_not_configured')
      }
      if (!input.state || !input.cookieNonce || !safeStringEqual(input.state, input.cookieNonce)) {
        throw new OAuthFlowError('oauth_failed')
      }

      // Burn the state first (replay protection), even if the user cancelled at GitHub.
      const record = await this.states.consume(this.redis, input.state, OAUTH_PROVIDERS.github)
      if (!record) {
        throw new OAuthFlowError('oauth_failed')
      }
      locale = record.locale

      if (input.providerError) {
        throw new OAuthFlowError(input.providerError === 'access_denied' ? 'oauth_cancelled' : 'oauth_failed')
      }
      if (!input.code) {
        throw new OAuthFlowError('oauth_failed')
      }

      const accessToken = await this.exchangeCodeForAccessToken(input.code, record.codeVerifier)
      const identity = await this.fetchVerifiedIdentity(accessToken)
      const { user, isNewUser } = await resolveOrLinkOAuthUser(this.prisma, {
        provider: GITHUB_PROVIDER,
        providerAccountId: identity.providerAccountId,
        email: identity.email,
      })
      const issued = await this.authService.issueSocialSession(user, OAUTH_PROVIDERS.github, input.userAgent, {
        isNewUser,
        locale,
      })

      return {
        ok: true,
        issued,
        redirectUrl: buildOAuthSuccessRedirect(locale, record.redirectPath),
      }
    } catch (error: unknown) {
      const errorCode: OAuthErrorCode = error instanceof OAuthFlowError ? error.code : 'oauth_failed'
      this.authService.recordSocialLoginFailure(OAUTH_PROVIDERS.github, errorCode)
      if (!(error instanceof OAuthFlowError)) {
        const message = error instanceof Error ? error.message : String(error)
        this.logger.warn(`GitHub OAuth callback failed: ${message}`)
        Sentry.captureException(error, { tags: { area: 'oauth', provider: OAUTH_PROVIDERS.github } })
      }
      return { ok: false, errorCode, redirectUrl: this.buildFailureRedirect(locale, errorCode) }
    }
  }
}
