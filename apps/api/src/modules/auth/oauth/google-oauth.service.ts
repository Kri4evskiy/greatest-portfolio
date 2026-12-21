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
import {
  isEmailVerifiedClaim,
  parseAndValidateGoogleIdToken,
  pkceChallengeS256,
  randomUrlToken,
  safeStringEqual,
  sanitizeOAuthRedirectPath,
} from './oauth.util.js'
import {
  buildOAuthFailureRedirect,
  buildOAuthSuccessRedirect,
  type OAuthAuthorizationStart,
  type OAuthCallbackResult,
  OAuthFlowError,
  OAuthStateStore,
  resolveOrLinkOAuthUser,
} from './oauth-flow.helper.js'

const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GOOGLE_PROVIDER = 'GOOGLE'
const GOOGLE_HTTP_TIMEOUT_MS = 5_000

const GoogleTokenResponseSchema = z.object({ id_token: z.string().min(1) })

export type GoogleAuthorizationStart = OAuthAuthorizationStart
export type GoogleCallbackResult = OAuthCallbackResult

@Injectable()
export class GoogleOAuthService {
  private readonly logger = new Logger(GoogleOAuthService.name)
  private readonly states = new OAuthStateStore()

  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {}

  isConfigured(): boolean {
    return Boolean(appConfig.oauth.google)
  }

  private get redirectUri(): string {
    return `${appConfig.publicWebOrigin}${resolveEndpoint(API_ENDPOINTS.authOAuthCallback, { provider: OAUTH_PROVIDERS.google })}`
  }

  buildFailureRedirect(locale: SupportedLocale, errorCode: OAuthErrorCode): string {
    return buildOAuthFailureRedirect(locale, errorCode)
  }

  /** Step 1: creates PKCE + state + nonce, persists them server-side and returns the Google consent URL. */
  async startAuthorization(
    locale: SupportedLocale,
    rawRedirectPath: string | undefined,
  ): Promise<GoogleAuthorizationStart> {
    const google = appConfig.oauth.google
    if (!google) {
      throw new OAuthFlowError('oauth_not_configured')
    }

    const stateNonce = randomUrlToken()
    const oidcNonce = randomUrlToken()
    const codeVerifier = randomUrlToken(48)

    await this.states.save(this.redis, stateNonce, {
      provider: OAUTH_PROVIDERS.google,
      nonce: oidcNonce,
      codeVerifier,
      redirectPath: sanitizeOAuthRedirectPath(rawRedirectPath),
      locale,
    })

    const params = new URLSearchParams({
      client_id: google.clientId,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: 'openid email',
      state: stateNonce,
      nonce: oidcNonce,
      code_challenge: pkceChallengeS256(codeVerifier),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    })

    return { authorizationUrl: `${GOOGLE_AUTHORIZE_URL}?${params.toString()}`, stateNonce }
  }

  private async exchangeCodeForIdToken(code: string, codeVerifier: string): Promise<string> {
    const google = appConfig.oauth.google
    if (!google) {
      throw new OAuthFlowError('oauth_not_configured')
    }

    const response = await fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        code,
        client_id: google.clientId,
        client_secret: google.clientSecret,
        redirect_uri: this.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: codeVerifier,
      }),
      signal: AbortSignal.timeout(GOOGLE_HTTP_TIMEOUT_MS),
    })

    if (!response.ok) {
      // Never log the response body: it can echo request parameters.
      throw new Error(`Google token endpoint responded with HTTP ${response.status}`)
    }
    return GoogleTokenResponseSchema.parse(await response.json()).id_token
  }

  /** Step 2: validates state/CSRF, exchanges the code (PKCE), verifies the ID token and issues our session. */
  async handleCallback(input: {
    code: string | undefined
    state: string | undefined
    providerError: string | undefined
    cookieNonce: string | undefined
    userAgent: string | undefined
  }): Promise<GoogleCallbackResult> {
    let locale: SupportedLocale = DEFAULT_LOCALE
    try {
      if (!appConfig.oauth.google) {
        throw new OAuthFlowError('oauth_not_configured')
      }
      if (!input.state || !input.cookieNonce || !safeStringEqual(input.state, input.cookieNonce)) {
        throw new OAuthFlowError('oauth_failed')
      }

      // Burn the state first (replay protection), even if the user cancelled at Google.
      const record = await this.states.consume(this.redis, input.state, OAUTH_PROVIDERS.google)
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

      const idToken = await this.exchangeCodeForIdToken(input.code, record.codeVerifier)
      const claims = parseAndValidateGoogleIdToken(idToken, {
        clientId: appConfig.oauth.google.clientId,
        nonce: record.nonce,
      })
      if (!claims.email || !isEmailVerifiedClaim(claims.email_verified)) {
        throw new OAuthFlowError('oauth_email_unverified')
      }

      const { user, isNewUser } = await resolveOrLinkOAuthUser(this.prisma, {
        provider: GOOGLE_PROVIDER,
        providerAccountId: claims.sub,
        email: claims.email,
      })
      const issued = await this.authService.issueSocialSession(user, OAUTH_PROVIDERS.google, input.userAgent, {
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
      this.authService.recordSocialLoginFailure(OAUTH_PROVIDERS.google, errorCode)
      if (!(error instanceof OAuthFlowError)) {
        const message = error instanceof Error ? error.message : String(error)
        this.logger.warn(`Google OAuth callback failed: ${message}`)
        Sentry.captureException(error, { tags: { area: 'oauth', provider: OAUTH_PROVIDERS.google } })
      }
      return { ok: false, errorCode, redirectUrl: this.buildFailureRedirect(locale, errorCode) }
    }
  }
}
