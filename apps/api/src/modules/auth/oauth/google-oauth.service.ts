import { randomBytes } from 'node:crypto'
import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import {
  API_ENDPOINTS,
  AUTH_OAUTH_QUERY_PARAMS,
  DEFAULT_LOCALE,
  LOCALE_METADATA,
  OAUTH_PROVIDERS,
  type OAuthErrorCode,
  ROLES,
  resolveEndpoint,
  type SupportedLocale,
} from '@repo/shared-schemas'
import * as Sentry from '@sentry/nestjs'
import { z } from 'zod'
import { BoundedTtlStore } from '../../../common/utils/bounded-ttl-store.util.js'
import { hashPassword } from '../../../common/utils/password.util.js'
import { getPrismaErrorCode } from '../../../common/utils/prisma-error.util.js'
import { appConfig } from '../../../config/app.config.js'
import { PrismaService, type StoredUser } from '../../../prisma/prisma.service.js'
import { RedisService } from '../../../redis/redis.service.js'
import { REDIS_KEYS } from '../../../redis/redis-keys.js'
import { AuthService, type IssuedAuthSession } from '../auth.service.js'
import {
  isEmailVerifiedClaim,
  OAUTH_STATE_TTL_SECONDS,
  parseAndValidateGoogleIdToken,
  pkceChallengeS256,
  randomUrlToken,
  safeStringEqual,
  sanitizeOAuthRedirectPath,
} from './oauth.util.js'

const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token'
const GOOGLE_PROVIDER = 'GOOGLE'
const GOOGLE_HTTP_TIMEOUT_MS = 5_000
const MAX_LOCAL_OAUTH_STATES = 500

/** Atomic `GETDEL` equivalent (works on every Redis version incl. Upstash): single-use state. */
const GETDEL_LUA_SCRIPT = `
local value = redis.call('GET', KEYS[1])
if value then redis.call('DEL', KEYS[1]) end
return value
`

const OAuthStateRecordSchema = z.object({
  provider: z.literal(OAUTH_PROVIDERS.google),
  nonce: z.string(),
  codeVerifier: z.string(),
  redirectPath: z.string(),
  locale: z.enum(['en', 'uk', 'ru']),
})
type OAuthStateRecord = z.infer<typeof OAuthStateRecordSchema>

const GoogleTokenResponseSchema = z.object({ id_token: z.string().min(1) })

export interface GoogleAuthorizationStart {
  authorizationUrl: string
  stateNonce: string
}

export type GoogleCallbackResult =
  | { ok: true; issued: IssuedAuthSession; redirectUrl: string }
  | { ok: false; errorCode: OAuthErrorCode; redirectUrl: string }

class OAuthFlowError extends Error {
  constructor(readonly code: OAuthErrorCode) {
    super(code)
  }
}

@Injectable()
export class GoogleOAuthService {
  private readonly logger = new Logger(GoogleOAuthService.name)
  private readonly localStateKeys = new BoundedTtlStore(MAX_LOCAL_OAUTH_STATES)
  private readonly localStates = new Map<string, OAuthStateRecord>()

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
    return `${appConfig.publicWebOrigin}${LOCALE_METADATA[locale].urlPrefix}/?${AUTH_OAUTH_QUERY_PARAMS.authError}=${errorCode}`
  }

  private async saveState(nonce: string, record: OAuthStateRecord): Promise<void> {
    if (this.redis?.isReady()) {
      const saved = await this.redis.set(
        REDIS_KEYS.authOAuthState(nonce),
        JSON.stringify(record),
        OAUTH_STATE_TTL_SECONDS,
      )
      if (saved) {
        return
      }
    }
    if (this.localStates.size >= MAX_LOCAL_OAUTH_STATES) {
      const oldest = this.localStates.keys().next().value
      if (oldest !== undefined) {
        this.localStates.delete(oldest)
        this.localStateKeys.delete(oldest)
      }
    }
    this.localStates.set(nonce, record)
    this.localStateKeys.set(nonce, OAUTH_STATE_TTL_SECONDS * 1_000)
  }

  /** Single-use consumption (atomic in Redis, delete-on-read in the bounded local fallback). */
  private async consumeState(nonce: string): Promise<OAuthStateRecord | null> {
    const local = this.localStates.get(nonce)
    if (local) {
      this.localStates.delete(nonce)
      const stillActive = this.localStateKeys.isActive(nonce)
      this.localStateKeys.delete(nonce)
      return stillActive ? local : null
    }

    if (!this.redis?.isReady()) {
      return null
    }
    const raw = await this.redis.evalLua(GETDEL_LUA_SCRIPT, [REDIS_KEYS.authOAuthState(nonce)], [])
    if (typeof raw !== 'string') {
      return null
    }
    try {
      return OAuthStateRecordSchema.parse(JSON.parse(raw))
    } catch {
      return null
    }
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

    await this.saveState(stateNonce, {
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

  private async resolveUser(sub: string, email: string): Promise<StoredUser> {
    const linked = await this.prisma.findUserByOAuthAccount(GOOGLE_PROVIDER, sub)
    if (linked) {
      return linked
    }

    const normalizedEmail = email.trim().toLowerCase()
    const existing = await this.prisma.findUserByEmail(normalizedEmail)
    if (existing) {
      // Pre-hijacking guard: never attach a provider identity to a still-unverified local account.
      if (!existing.emailVerifiedAt) {
        throw new OAuthFlowError('oauth_account_conflict')
      }
      await this.prisma.linkOAuthAccount({
        userId: existing.id,
        provider: GOOGLE_PROVIDER,
        providerAccountId: sub,
        email: normalizedEmail,
      })
      return existing
    }

    // OAuth-only account: random, never-disclosed password (can be replaced later via Reset Password).
    const unusablePasswordHash = await hashPassword(randomBytes(32).toString('base64url'))
    let created: StoredUser
    try {
      created = await this.prisma.createUser({
        email: normalizedEmail,
        passwordHash: unusablePasswordHash,
        role: ROLES.USER,
        emailVerifiedAt: new Date(),
      })
    } catch (error: unknown) {
      if (getPrismaErrorCode(error) === 'P2002') {
        const raced = await this.prisma.findUserByEmail(normalizedEmail)
        if (raced?.emailVerifiedAt) {
          created = raced
        } else {
          throw new OAuthFlowError('oauth_account_conflict')
        }
      } else {
        throw error
      }
    }

    await this.prisma.linkOAuthAccount({
      userId: created.id,
      provider: GOOGLE_PROVIDER,
      providerAccountId: sub,
      email: normalizedEmail,
    })
    return created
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
      const record = await this.consumeState(input.state)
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

      const user = await this.resolveUser(claims.sub, claims.email)
      const issued = await this.authService.issueSocialSession(user, OAUTH_PROVIDERS.google, input.userAgent)

      return {
        ok: true,
        issued,
        redirectUrl: `${appConfig.publicWebOrigin}${LOCALE_METADATA[locale].urlPrefix}${record.redirectPath}`,
      }
    } catch (error: unknown) {
      const errorCode: OAuthErrorCode = error instanceof OAuthFlowError ? error.code : 'oauth_failed'
      if (!(error instanceof OAuthFlowError)) {
        const message = error instanceof Error ? error.message : String(error)
        this.logger.warn(`Google OAuth callback failed: ${message}`)
        Sentry.captureException(error, { tags: { area: 'oauth', provider: 'google' } })
      }
      return { ok: false, errorCode, redirectUrl: this.buildFailureRedirect(locale, errorCode) }
    }
  }
}
