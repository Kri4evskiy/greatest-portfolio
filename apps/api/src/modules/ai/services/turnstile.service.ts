import { randomUUID } from 'node:crypto'
import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { AI_ERROR_CODE, AI_TURNSTILE_ACTION, ROLES, type Role } from '@repo/shared-schemas'
import { BoundedTtlStore } from '../../../common/utils/bounded-ttl-store.util.js'
import { sha256Hex } from '../../../common/utils/crypto.util.js'
import { appConfig } from '../../../config/app.config.js'
import { RedisService } from '../../../redis/redis.service.js'
import { REDIS_KEYS } from '../../../redis/redis-keys.js'
import {
  AI_TURNSTILE_REPLAY_MAX_ENTRIES,
  TURNSTILE_FAILURE_REASONS,
  TURNSTILE_MAX_ATTEMPTS,
  TURNSTILE_REPLAY_TTL_SECONDS,
  TURNSTILE_TIMEOUT_MS,
  TURNSTILE_VERIFY_URL,
} from '../ai.constants.js'

export interface TurnstileVerifyResult {
  ok: boolean
  skipped?: boolean | undefined
  code?: typeof AI_ERROR_CODE.TURNSTILE_REQUIRED | typeof AI_ERROR_CODE.TURNSTILE_FAILED | undefined
  reason?: string | undefined
}

interface TurnstileServiceOptions {
  secretKey: string | undefined
  allowedHostnames: ReadonlySet<string>
  redis?: RedisService | undefined
  fetchImpl?: typeof fetch | undefined
  nowMs?: (() => number) | undefined
}

interface CloudflareSiteVerifyResponse {
  success?: boolean | undefined
  hostname?: string | undefined
  action?: string | undefined
  'error-codes'?: string[] | undefined
}

function extractAllowedHostnames(allowedOrigins: readonly string[]): Set<string> {
  const hosts = new Set<string>()
  for (const origin of allowedOrigins) {
    try {
      const parsed = new URL(origin)
      if (parsed.hostname) {
        hosts.add(parsed.hostname.toLowerCase())
      }
    } catch {
      const normalized = origin.trim().toLowerCase()
      if (normalized) {
        hosts.add(normalized)
      }
    }
  }
  return hosts
}

/**
 * Server-side verifier for Cloudflare Turnstile (`$0` bot/VPN defense layer).
 * Enforces `success === true`, `hostname` allowlist, `action === 'ai_chat'`,
 * single-use Redis replay protection (`SET NX EX 360`), and 1 transient retry
 * sharing the same `idempotency_key`. Fails closed when `TURNSTILE_SECRET_KEY` is set.
 */
@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name)
  private options: TurnstileServiceOptions
  private localReplayStore: BoundedTtlStore

  constructor(@Optional() @Inject(RedisService) redis?: RedisService) {
    this.options = {
      secretKey: appConfig.ai.turnstileSecretKey,
      allowedHostnames: extractAllowedHostnames(appConfig.allowedOrigins),
      redis,
    }
    this.localReplayStore = new BoundedTtlStore(AI_TURNSTILE_REPLAY_MAX_ENTRIES)
  }

  static createForTesting(options: {
    secretKey: string | undefined
    allowedOrigins?: readonly string[] | undefined
    allowedHostnames?: ReadonlySet<string> | undefined
    redis?: RedisService | undefined
    fetchImpl?: typeof fetch | undefined
    nowMs?: (() => number) | undefined
  }): TurnstileService {
    const instance = new TurnstileService(options.redis)
    instance.options = {
      secretKey: options.secretKey,
      allowedHostnames:
        options.allowedHostnames ?? extractAllowedHostnames(options.allowedOrigins ?? ['http://localhost:3000']),
      redis: options.redis,
      fetchImpl: options.fetchImpl,
      nowMs: options.nowMs,
    }
    instance.localReplayStore = new BoundedTtlStore(AI_TURNSTILE_REPLAY_MAX_ENTRIES, options.nowMs ?? Date.now)
    return instance
  }

  isConfigured(): boolean {
    return Boolean(this.options.secretKey)
  }

  /** Requires Turnstile only for unauthenticated `GUEST` requests when the secret key is configured. */
  isRequiredForRole(role: Role): boolean {
    return role === ROLES.GUEST && this.isConfigured()
  }

  private async claimReplayKey(tokenHash: string): Promise<boolean> {
    const key = REDIS_KEYS.aiTurnstileUsed(tokenHash)
    const redisResult = await this.options.redis?.setIfNotExists(key, '1', TURNSTILE_REPLAY_TTL_SECONDS)
    if (redisResult !== undefined && redisResult !== null) {
      return redisResult
    }
    return this.localReplayStore.claim(tokenHash, TURNSTILE_REPLAY_TTL_SECONDS * 1_000)
  }

  private async callSiteVerify(
    secret: string,
    token: string,
    remoteIp: string | undefined,
    idempotencyKey: string,
  ): Promise<Response> {
    const fetchFn = this.options.fetchImpl ?? fetch
    const body: Record<string, string> = {
      secret,
      response: token,
      idempotency_key: idempotencyKey,
    }
    if (remoteIp && remoteIp !== 'unknown') {
      body.remoteip = remoteIp
    }

    return fetchFn(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
    })
  }

  /** Verifies a client Turnstile token against Cloudflare `siteverify` and blocks replays. */
  async verifyToken(token: string | undefined, remoteIp?: string | undefined): Promise<TurnstileVerifyResult> {
    const secret = this.options.secretKey
    if (!secret) {
      return { ok: true, skipped: true }
    }

    const trimmed = token?.trim()
    if (!trimmed) {
      return { ok: false, code: AI_ERROR_CODE.TURNSTILE_REQUIRED, reason: TURNSTILE_FAILURE_REASONS.missingToken }
    }

    const tokenHash = sha256Hex(trimmed)
    const claimed = await this.claimReplayKey(tokenHash)
    if (!claimed) {
      return { ok: false, code: AI_ERROR_CODE.TURNSTILE_FAILED, reason: TURNSTILE_FAILURE_REASONS.replayedToken }
    }

    const idempotencyKey = randomUUID()
    let response: Response | undefined

    for (let attempt = 0; attempt < TURNSTILE_MAX_ATTEMPTS; attempt += 1) {
      try {
        const res = await this.callSiteVerify(secret, trimmed, remoteIp, idempotencyKey)
        if (res.status >= 500 && attempt < TURNSTILE_MAX_ATTEMPTS - 1) {
          continue
        }
        response = res
        break
      } catch (error: unknown) {
        if (attempt < TURNSTILE_MAX_ATTEMPTS - 1) {
          continue
        }
        const message = error instanceof Error ? error.message : String(error)
        this.logger.warn(`Turnstile verification network failure: ${message}`)
        return { ok: false, code: AI_ERROR_CODE.TURNSTILE_FAILED, reason: TURNSTILE_FAILURE_REASONS.networkError }
      }
    }

    if (!response?.ok) {
      return { ok: false, code: AI_ERROR_CODE.TURNSTILE_FAILED, reason: `http_${response?.status ?? 'error'}` }
    }

    let payload: CloudflareSiteVerifyResponse
    try {
      payload = (await response.json()) as CloudflareSiteVerifyResponse
    } catch {
      return { ok: false, code: AI_ERROR_CODE.TURNSTILE_FAILED, reason: TURNSTILE_FAILURE_REASONS.invalidJson }
    }

    if (payload.success !== true) {
      return { ok: false, code: AI_ERROR_CODE.TURNSTILE_FAILED, reason: TURNSTILE_FAILURE_REASONS.siteverifyRejected }
    }

    const hostname = payload.hostname?.trim().toLowerCase()
    if (!hostname || !this.options.allowedHostnames.has(hostname)) {
      return { ok: false, code: AI_ERROR_CODE.TURNSTILE_FAILED, reason: TURNSTILE_FAILURE_REASONS.hostnameMismatch }
    }

    if (payload.action !== AI_TURNSTILE_ACTION) {
      return { ok: false, code: AI_ERROR_CODE.TURNSTILE_FAILED, reason: TURNSTILE_FAILURE_REASONS.actionMismatch }
    }

    return { ok: true }
  }
}
