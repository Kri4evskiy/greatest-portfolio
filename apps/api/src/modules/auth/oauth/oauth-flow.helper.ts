import { randomBytes } from 'node:crypto'
import {
  AUTH_OAUTH_QUERY_PARAMS,
  LOCALE_METADATA,
  type OAuthErrorCode,
  ROLES,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { z } from 'zod'
import { BoundedTtlStore } from '../../../common/utils/bounded-ttl-store.util.js'
import { hashPassword } from '../../../common/utils/password.util.js'
import { getPrismaErrorCode } from '../../../common/utils/prisma-error.util.js'
import { appConfig } from '../../../config/app.config.js'
import type { PrismaService, StoredUser } from '../../../prisma/prisma.service.js'
import type { RedisService } from '../../../redis/redis.service.js'
import { REDIS_KEYS } from '../../../redis/redis-keys.js'
import type { IssuedAuthSession } from '../auth.service.js'
import { OAUTH_STATE_TTL_SECONDS } from './oauth.util.js'

const MAX_LOCAL_OAUTH_STATES = 500

/** Atomic `GETDEL` equivalent (works on every Redis version incl. Upstash): single-use state. */
const GETDEL_LUA_SCRIPT = `
local value = redis.call('GET', KEYS[1])
if value then redis.call('DEL', KEYS[1]) end
return value
`

export const OAuthStateRecordSchema = z.object({
  provider: z.enum(['google', 'github']),
  nonce: z.string(),
  codeVerifier: z.string(),
  redirectPath: z.string(),
  locale: z.enum(['en', 'uk', 'ru']),
})
export type OAuthStateRecord = z.infer<typeof OAuthStateRecordSchema>

export interface OAuthAuthorizationStart {
  authorizationUrl: string
  stateNonce: string
}

export type OAuthCallbackResult =
  | { ok: true; issued: IssuedAuthSession; redirectUrl: string }
  | { ok: false; errorCode: OAuthErrorCode; redirectUrl: string }

export class OAuthFlowError extends Error {
  constructor(readonly code: OAuthErrorCode) {
    super(code)
  }
}

export function buildOAuthFailureRedirect(locale: SupportedLocale, errorCode: OAuthErrorCode): string {
  return `${appConfig.publicWebOrigin}${LOCALE_METADATA[locale].urlPrefix}/?${AUTH_OAUTH_QUERY_PARAMS.authError}=${errorCode}`
}

export function buildOAuthSuccessRedirect(locale: SupportedLocale, redirectPath: string): string {
  return `${appConfig.publicWebOrigin}${LOCALE_METADATA[locale].urlPrefix}${redirectPath}`
}

/**
 * Single-use OAuth state store backed by Redis (`GETDEL` Lua script) with a bounded
 * local TTL fallback when Redis is unavailable.
 */
export class OAuthStateStore {
  private readonly localStateKeys = new BoundedTtlStore(MAX_LOCAL_OAUTH_STATES)
  private readonly localStates = new Map<string, OAuthStateRecord>()

  async save(redis: RedisService | undefined, nonce: string, record: OAuthStateRecord): Promise<void> {
    if (redis?.isReady()) {
      const saved = await redis.set(REDIS_KEYS.authOAuthState(nonce), JSON.stringify(record), OAUTH_STATE_TTL_SECONDS)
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
  async consume(
    redis: RedisService | undefined,
    nonce: string,
    expectedProvider: OAuthStateRecord['provider'],
  ): Promise<OAuthStateRecord | null> {
    const local = this.localStates.get(nonce)
    if (local) {
      this.localStates.delete(nonce)
      const stillActive = this.localStateKeys.isActive(nonce)
      this.localStateKeys.delete(nonce)
      return stillActive && local.provider === expectedProvider ? local : null
    }

    if (!redis?.isReady()) {
      return null
    }
    const raw = await redis.evalLua(GETDEL_LUA_SCRIPT, [REDIS_KEYS.authOAuthState(nonce)], [])
    if (typeof raw !== 'string') {
      return null
    }
    try {
      const parsed = OAuthStateRecordSchema.parse(JSON.parse(raw))
      return parsed.provider === expectedProvider ? parsed : null
    } catch {
      return null
    }
  }
}

export interface ResolvedOAuthUser {
  user: StoredUser
  isNewUser: boolean
}

/**
 * Safe Account Linking shared across OAuth providers:
 * 1. Returns already-linked account if `(provider, providerAccountId)` exists (`isNewUser: false`).
 * 2. Links to an existing local account ONLY when `emailVerifiedAt !== null` (pre-hijacking guard, `isNewUser: false`).
 * 3. Creates a new verified `USER` account with an unusable random password hash (never elevates to `ADMIN`, `isNewUser: true`).
 */
export async function resolveOrLinkOAuthUser(
  prisma: PrismaService,
  params: { provider: 'GOOGLE' | 'GITHUB'; providerAccountId: string; email: string },
): Promise<ResolvedOAuthUser> {
  const linked = await prisma.findUserByOAuthAccount(params.provider, params.providerAccountId)
  if (linked) {
    return { user: linked, isNewUser: false }
  }

  const normalizedEmail = params.email.trim().toLowerCase()
  const existing = await prisma.findUserByEmail(normalizedEmail)
  if (existing) {
    if (!existing.emailVerifiedAt) {
      throw new OAuthFlowError('oauth_account_conflict')
    }
    await prisma.linkOAuthAccount({
      userId: existing.id,
      provider: params.provider,
      providerAccountId: params.providerAccountId,
      email: normalizedEmail,
    })
    return { user: existing, isNewUser: false }
  }

  const unusablePasswordHash = await hashPassword(randomBytes(32).toString('base64url'))
  let created: StoredUser
  let isNewUser = true
  try {
    created = await prisma.createUser({
      email: normalizedEmail,
      passwordHash: unusablePasswordHash,
      role: ROLES.USER,
      emailVerifiedAt: new Date(),
    })
  } catch (error: unknown) {
    if (getPrismaErrorCode(error) === 'P2002') {
      const raced = await prisma.findUserByEmail(normalizedEmail)
      if (raced?.emailVerifiedAt) {
        created = raced
        isNewUser = false
      } else {
        throw new OAuthFlowError('oauth_account_conflict')
      }
    } else {
      throw error
    }
  }

  await prisma.linkOAuthAccount({
    userId: created.id,
    provider: params.provider,
    providerAccountId: params.providerAccountId,
    email: normalizedEmail,
  })
  return { user: created, isNewUser }
}
