import { Controller, Get, Inject, Query, Req, Res } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import {
  AUTH_OAUTH_QUERY_PARAMS,
  DEFAULT_LOCALE,
  KB_ACCESS_COOKIE_MAX_AGE_MS,
  KB_ACCESS_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_VALUE,
  KB_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_PATH,
  SupportedLocaleEnum,
} from '@repo/shared-schemas'
import type { CookieOptions, Request, Response } from 'express'
import { extractCookieString } from '../../../common/utils/express-request.util.js'
import { normalizeUserAgent } from '../../../common/utils/log-sanitizer.util.js'
import { appConfig } from '../../../config/app.config.js'
import { GitHubOAuthService } from './github-oauth.service.js'
import { GoogleOAuthService } from './google-oauth.service.js'
import { OAUTH_STATE_COOKIE_NAME, OAUTH_STATE_COOKIE_PATH, OAUTH_STATE_TTL_SECONDS } from './oauth.util.js'
import type { OAuthCallbackResult } from './oauth-flow.helper.js'

function firstQueryString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= 2_048 ? value : undefined
}

type OAuthProviderService = GoogleOAuthService | GitHubOAuthService

/**
 * Social OAuth 2.0 / OIDC endpoints (Authorization Code + PKCE `S256`, strictly server-side).
 * All responses are `Cache-Control: no-store, private`; failures always redirect back to the web app
 * with a `?authError=<code>` banner code instead of leaking provider details.
 */
@Controller('auth/oauth')
export class OAuthController {
  constructor(
    @Inject(GoogleOAuthService) private readonly google: GoogleOAuthService,
    @Inject(GitHubOAuthService) private readonly github: GitHubOAuthService,
  ) {}

  private cookieOptions(path: string, maxAge?: number | undefined): CookieOptions {
    return {
      httpOnly: true,
      secure: appConfig.isProduction && !appConfig.isDemoMode,
      sameSite: 'lax',
      path,
      ...(maxAge !== undefined ? { maxAge } : {}),
    }
  }

  private async handleStart(
    service: OAuthProviderService,
    rawLocale: unknown,
    rawRedirect: unknown,
    res: Response,
  ): Promise<void> {
    res.setHeader('Cache-Control', 'no-store, private')
    const locale = SupportedLocaleEnum.safeParse(firstQueryString(rawLocale)).data ?? DEFAULT_LOCALE

    if (!service.isConfigured()) {
      res.redirect(302, service.buildFailureRedirect(locale, 'oauth_not_configured'))
      return
    }

    try {
      const { authorizationUrl, stateNonce } = await service.startAuthorization(locale, firstQueryString(rawRedirect))
      res.cookie(
        OAUTH_STATE_COOKIE_NAME,
        stateNonce,
        this.cookieOptions(OAUTH_STATE_COOKIE_PATH, OAUTH_STATE_TTL_SECONDS * 1_000),
      )
      res.redirect(302, authorizationUrl)
    } catch {
      res.redirect(302, service.buildFailureRedirect(locale, 'oauth_failed'))
    }
  }

  private applyCallbackResult(result: OAuthCallbackResult, res: Response): void {
    if (result.ok) {
      const { accessToken, refreshToken, sessionMaxAgeMs } = result.issued
      res.cookie(
        KB_ACCESS_COOKIE_NAME,
        accessToken,
        this.cookieOptions('/', Math.min(KB_ACCESS_COOKIE_MAX_AGE_MS, sessionMaxAgeMs)),
      )
      res.cookie(KB_REFRESH_COOKIE_NAME, refreshToken, this.cookieOptions(KB_REFRESH_COOKIE_PATH, sessionMaxAgeMs))
      res.cookie(KB_HAS_REFRESH_COOKIE_NAME, KB_HAS_REFRESH_COOKIE_VALUE, this.cookieOptions('/', sessionMaxAgeMs))
    }

    res.redirect(302, result.redirectUrl)
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Get('google')
  async startGoogle(
    @Query(AUTH_OAUTH_QUERY_PARAMS.locale) rawLocale: unknown,
    @Query(AUTH_OAUTH_QUERY_PARAMS.redirect) rawRedirect: unknown,
    @Res() res: Response,
  ): Promise<void> {
    await this.handleStart(this.google, rawLocale, rawRedirect, res)
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Get('google/callback')
  async googleCallback(
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Query('error') providerError: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    res.setHeader('Cache-Control', 'no-store, private')
    res.clearCookie(OAUTH_STATE_COOKIE_NAME, this.cookieOptions(OAUTH_STATE_COOKIE_PATH))

    const result = await this.google.handleCallback({
      code: firstQueryString(code),
      state: firstQueryString(state),
      providerError: firstQueryString(providerError),
      cookieNonce: extractCookieString(req, OAUTH_STATE_COOKIE_NAME),
      userAgent: normalizeUserAgent(req.headers['user-agent']),
    })

    this.applyCallbackResult(result, res)
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Get('github')
  async startGitHub(
    @Query(AUTH_OAUTH_QUERY_PARAMS.locale) rawLocale: unknown,
    @Query(AUTH_OAUTH_QUERY_PARAMS.redirect) rawRedirect: unknown,
    @Res() res: Response,
  ): Promise<void> {
    await this.handleStart(this.github, rawLocale, rawRedirect, res)
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Get('github/callback')
  async githubCallback(
    @Query('code') code: unknown,
    @Query('state') state: unknown,
    @Query('error') providerError: unknown,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    res.setHeader('Cache-Control', 'no-store, private')
    res.clearCookie(OAUTH_STATE_COOKIE_NAME, this.cookieOptions(OAUTH_STATE_COOKIE_PATH))

    const result = await this.github.handleCallback({
      code: firstQueryString(code),
      state: firstQueryString(state),
      providerError: firstQueryString(providerError),
      cookieNonce: extractCookieString(req, OAUTH_STATE_COOKIE_NAME),
      userAgent: normalizeUserAgent(req.headers['user-agent']),
    })

    this.applyCallbackResult(result, res)
  }
}
