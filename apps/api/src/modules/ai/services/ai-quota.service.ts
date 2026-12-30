import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { AI_CHAT_LIMITS, AI_ERROR_CODE, type AiQuotaStatus, ROLES, type Role } from '@repo/shared-schemas'
import { escapeTelegramHtml, TelegramNotifierService } from '../../../common/observability/telegram-notifier.service.js'
import { BoundedTtlStore } from '../../../common/utils/bounded-ttl-store.util.js'
import { appConfig } from '../../../config/app.config.js'
import { RedisService } from '../../../redis/redis.service.js'
import { REDIS_KEYS } from '../../../redis/redis-keys.js'
import {
  AI_BURST_TTL_SECONDS,
  AI_DAILY_TTL_SECONDS,
  AI_GLOBAL_ALERT_THRESHOLD_RATIO,
  AI_GLOBAL_ALERT_TTL_SECONDS,
  AI_IN_MEMORY_QUOTA_MAX_ENTRIES,
  AI_LOCAL_ALERT_STORE_MAX_ENTRIES,
  AI_QUOTA_RETRY_FALLBACK_SECONDS,
} from '../ai.constants.js'
import { AI_CURATED_BURST_LUA_SCRIPT, AI_QUOTA_CONSUME_LUA_SCRIPT } from '../ai-quota.lua.js'
import { getUtcDateKey } from '../utils/ai-guest-cookie.util.js'

export interface AiQuotaActor {
  role: Role
  userId?: string | undefined
  ipHash: string
  cookieIdHash?: string | undefined
}

const QUOTA_REJECTION_CODES = new Set([
  AI_ERROR_CODE.GUEST_DAILY_LIMIT_REACHED,
  AI_ERROR_CODE.USER_DAILY_LIMIT_REACHED,
  AI_ERROR_CODE.IP_DAILY_UMBRELLA_EXCEEDED,
  AI_ERROR_CODE.BURST_EXCEEDED,
  AI_ERROR_CODE.GLOBAL_CIRCUIT_OPEN,
] as const)

export type AiQuotaRejectionCode =
  | typeof AI_ERROR_CODE.GUEST_DAILY_LIMIT_REACHED
  | typeof AI_ERROR_CODE.USER_DAILY_LIMIT_REACHED
  | typeof AI_ERROR_CODE.IP_DAILY_UMBRELLA_EXCEEDED
  | typeof AI_ERROR_CODE.BURST_EXCEEDED
  | typeof AI_ERROR_CODE.GLOBAL_CIRCUIT_OPEN

export type AiQuotaConsumeResult =
  | {
      allowed: true
      remainingToday: number
      dailyLimit: number
      globalUsed: number
      globalLimit: number
    }
  | {
      allowed: false
      code: AiQuotaRejectionCode
      quotaLimit: number
      retryAfterSeconds: number
    }

type AiQuotaRejectedResult = Extract<AiQuotaConsumeResult, { allowed: false }>

interface CounterEntry {
  count: number
  expiresAtMs: number
}

interface AiQuotaServiceOptions {
  globalDailyLimit: number
  redis?: RedisService | undefined
  telegram?: TelegramNotifierService | undefined
  nowMs?: (() => number) | undefined
}

interface QuotaRedisKeys {
  burstKey: string
  guestIpKey: string
  guestCookieKey: string
  userKey: string
  ipAllKey: string
  globalKey: string
  hasDistinctCookie: boolean
}

interface InMemoryQuotaSnapshot {
  effectiveGuestCount: number
  userCount: number
  ipAllCount: number
  burstCount: number
  globalCount: number
}

function parseNonNegInt(raw: string | number | null | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0
  }
  if (typeof raw === 'string') {
    const parsed = Number.parseInt(raw, 10)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  }
  return 0
}

function parseQuotaRejectionCode(raw: string): AiQuotaRejectionCode {
  if (QUOTA_REJECTION_CODES.has(raw as AiQuotaRejectionCode)) {
    return raw as AiQuotaRejectionCode
  }
  return AI_ERROR_CODE.BURST_EXCEEDED
}

class BoundedCounterMap {
  private readonly store = new Map<string, CounterEntry>()

  constructor(
    private readonly maxEntries: number,
    private readonly nowMs: () => number,
  ) {}

  get(key: string): number {
    const entry = this.store.get(key)
    if (!entry) {
      return 0
    }
    if (entry.expiresAtMs <= this.nowMs()) {
      this.store.delete(key)
      return 0
    }
    return entry.count
  }

  getTtlSeconds(key: string, fallbackSeconds: number): number {
    const entry = this.store.get(key)
    if (!entry) {
      return fallbackSeconds
    }
    const remaining = Math.ceil((entry.expiresAtMs - this.nowMs()) / 1_000)
    if (remaining <= 0) {
      this.store.delete(key)
      return fallbackSeconds
    }
    return remaining
  }

  incr(key: string, ttlSeconds: number): number {
    const now = this.nowMs()
    const existing = this.store.get(key)
    if (existing && existing.expiresAtMs > now) {
      existing.count += 1
      return existing.count
    }
    if (this.store.size >= this.maxEntries) {
      for (const [entryKey, entry] of this.store) {
        if (entry.expiresAtMs <= now) {
          this.store.delete(entryKey)
        }
      }
      while (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value
        if (oldestKey === undefined) {
          break
        }
        this.store.delete(oldestKey)
      }
    }
    this.store.set(key, {
      count: 1,
      expiresAtMs: now + ttlSeconds * 1_000,
    })
    return 1
  }
}

/**
 * Atomic 6-key Redis Lua quota enforcer with exact-parity bounded in-memory fallback.
 * Enforces `MAX(IP, Cookie) <= 3` for guests, `+7` login bonus (max `10/day`) for users,
 * IP umbrella (`25/day`), and a global circuit breaker (`180/day` default) with a one-shot
 * Telegram `#alerts` notification at 80% utilization.
 */
@Injectable()
export class AiQuotaService {
  private readonly logger = new Logger(AiQuotaService.name)
  private options: AiQuotaServiceOptions
  private localCounters: BoundedCounterMap
  private localAlertStore: BoundedTtlStore

  constructor(
    @Optional() @Inject(RedisService) redis?: RedisService,
    @Optional() @Inject(TelegramNotifierService) telegram?: TelegramNotifierService,
  ) {
    this.options = {
      globalDailyLimit: appConfig.ai.globalDailyLimit,
      redis,
      telegram,
    }
    this.localCounters = new BoundedCounterMap(AI_IN_MEMORY_QUOTA_MAX_ENTRIES, Date.now)
    this.localAlertStore = new BoundedTtlStore(AI_LOCAL_ALERT_STORE_MAX_ENTRIES)
  }

  static createForTesting(options: {
    globalDailyLimit?: number | undefined
    redis?: RedisService | undefined
    telegram?: TelegramNotifierService | undefined
    nowMs?: (() => number) | undefined
  }): AiQuotaService {
    const instance = new AiQuotaService(options.redis, options.telegram)
    const nowFn = options.nowMs ?? Date.now
    instance.options = {
      globalDailyLimit: options.globalDailyLimit ?? AI_CHAT_LIMITS.defaultGlobalDailyLimit,
      redis: options.redis,
      telegram: options.telegram,
      nowMs: nowFn,
    }
    instance.localCounters = new BoundedCounterMap(AI_IN_MEMORY_QUOTA_MAX_ENTRIES, nowFn)
    instance.localAlertStore = new BoundedTtlStore(AI_LOCAL_ALERT_STORE_MAX_ENTRIES, nowFn)
    return instance
  }

  getGlobalDailyLimit(): number {
    return this.options.globalDailyLimit
  }

  /** Returns the configured daily live AI quota cap for the given visitor role. */
  getRoleDailyLimit(role: Role): number {
    if (role === ROLES.ADMIN) {
      return AI_CHAT_LIMITS.adminDailyLimit
    }
    if (role === ROLES.USER) {
      return AI_CHAT_LIMITS.userDailyLimit
    }
    return AI_CHAT_LIMITS.guestDailyLimit
  }

  /** Reads the actor's current daily quota status in a single Redis `MGET` round-trip (or in-memory). */
  async getQuotaStatus(actor: AiQuotaActor): Promise<AiQuotaStatus> {
    const dateKey = this.currentDateKey()
    const keys = this.buildKeys(actor, dateKey)
    const dailyLimit = this.getRoleDailyLimit(actor.role)
    const burstLimitPerMinute = this.getRoleBurstLimit(actor.role)
    const globalLimit = this.options.globalDailyLimit

    let guestIpCount = 0
    let guestCookieCount = 0
    let userCount = 0
    let globalCount = 0

    const mgetValues = await this.options.redis?.mget(
      keys.guestIpKey,
      keys.guestCookieKey,
      keys.userKey,
      keys.globalKey,
    )
    if (mgetValues) {
      guestIpCount = parseNonNegInt(mgetValues[0])
      guestCookieCount = keys.hasDistinctCookie ? parseNonNegInt(mgetValues[1]) : 0
      userCount = actor.userId ? parseNonNegInt(mgetValues[2]) : 0
      globalCount = parseNonNegInt(mgetValues[3])
    } else {
      guestIpCount = this.localCounters.get(keys.guestIpKey)
      guestCookieCount = keys.hasDistinctCookie ? this.localCounters.get(keys.guestCookieKey) : 0
      userCount = actor.userId ? this.localCounters.get(keys.userKey) : 0
      globalCount = this.localCounters.get(keys.globalKey)
    }

    const effectiveGuestCount = Math.max(guestIpCount, guestCookieCount)
    let usedToday = 0
    if (actor.role === ROLES.GUEST) {
      usedToday = effectiveGuestCount
    } else if (actor.role === ROLES.USER) {
      usedToday = userCount + Math.min(effectiveGuestCount, AI_CHAT_LIMITS.guestDailyLimit)
    } else {
      usedToday = userCount
    }

    return {
      role: actor.role,
      usedToday: Math.min(usedToday, dailyLimit),
      remainingToday: Math.max(dailyLimit - usedToday, 0),
      dailyLimit,
      burstLimitPerMinute,
      canUpgradeForMore: actor.role === ROLES.GUEST,
      loginBonusRequests: actor.role === ROLES.GUEST ? AI_CHAT_LIMITS.userBonusOnLogin : 0,
      globalDegraded: globalCount >= globalLimit,
    }
  }

  /** Applies the separate `10/min` burst guard for Tier 0 curated starters without decrementing daily quotas. */
  async consumeCuratedBurst(actor: AiQuotaActor): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
    const burstKey = REDIS_KEYS.aiQuotaBurst(`curated:${this.getActorKey(actor)}`)
    const redis = this.options.redis

    if (redis?.isReady()) {
      try {
        const raw = await redis.evalLua(
          AI_CURATED_BURST_LUA_SCRIPT,
          [burstKey],
          [AI_CHAT_LIMITS.curatedBurstPerMinute, AI_BURST_TTL_SECONDS],
        )
        if (Array.isArray(raw) && raw.length >= 2) {
          const allowed = parseNonNegInt(raw[0] as string | number) === 1
          const retryAfterSeconds = Math.max(
            parseNonNegInt(raw[1] as string | number),
            allowed ? 0 : AI_QUOTA_RETRY_FALLBACK_SECONDS.burst,
          )
          return { allowed, retryAfterSeconds }
        }
      } catch (error: unknown) {
        this.logger.debug(`Curated burst Lua fell back to memory: ${String(error)}`)
      }
    }

    const current = this.localCounters.get(burstKey)
    if (current >= AI_CHAT_LIMITS.curatedBurstPerMinute) {
      return {
        allowed: false,
        retryAfterSeconds: this.localCounters.getTtlSeconds(burstKey, AI_BURST_TTL_SECONDS),
      }
    }
    this.localCounters.incr(burstKey, AI_BURST_TTL_SECONDS)
    return { allowed: true, retryAfterSeconds: 0 }
  }

  /** Atomically validates and increments all applicable quota buckets (Redis Lua or in-memory parity). */
  async consumeLiveQuota(actor: AiQuotaActor, options: { consumeGlobal: boolean }): Promise<AiQuotaConsumeResult> {
    const dateKey = this.currentDateKey()
    const keys = this.buildKeys(actor, dateKey)
    const dailyLimit = this.getRoleDailyLimit(actor.role)
    const burstLimit = this.getRoleBurstLimit(actor.role)
    const globalLimit = this.options.globalDailyLimit
    const consumeGlobalFlag = options.consumeGlobal ? 1 : 0
    const distinctCookieFlag = keys.hasDistinctCookie ? 1 : 0

    let result: AiQuotaConsumeResult | undefined
    const redis = this.options.redis

    if (redis?.isReady()) {
      try {
        const raw = await redis.evalLua(
          AI_QUOTA_CONSUME_LUA_SCRIPT,
          [keys.burstKey, keys.guestIpKey, keys.guestCookieKey, keys.userKey, keys.ipAllKey, keys.globalKey],
          [
            actor.role,
            burstLimit,
            AI_BURST_TTL_SECONDS,
            AI_CHAT_LIMITS.guestDailyLimit,
            dailyLimit,
            AI_CHAT_LIMITS.ipDailyUmbrellaLimit,
            AI_DAILY_TTL_SECONDS,
            globalLimit,
            consumeGlobalFlag,
            distinctCookieFlag,
          ],
        )

        if (Array.isArray(raw) && raw.length >= 5) {
          const allowedFlag = parseNonNegInt(raw[0] as string | number)
          const rawCode = String(raw[1])
          if (allowedFlag === 1) {
            result = {
              allowed: true,
              remainingToday: parseNonNegInt(raw[2] as string | number),
              dailyLimit,
              globalUsed: parseNonNegInt(raw[3] as string | number),
              globalLimit: Math.max(parseNonNegInt(raw[4] as string | number), 1),
            }
          } else {
            result = {
              allowed: false,
              code: parseQuotaRejectionCode(rawCode),
              quotaLimit: parseNonNegInt(raw[3] as string | number),
              retryAfterSeconds: Math.max(
                parseNonNegInt(raw[4] as string | number),
                AI_QUOTA_RETRY_FALLBACK_SECONDS.burst,
              ),
            }
          }
        }
      } catch (error: unknown) {
        this.logger.debug(`AI quota Lua fell back to memory: ${String(error)}`)
      }
    }

    if (!result) {
      result = this.consumeLiveQuotaInMemory(actor, keys, burstLimit, dailyLimit, globalLimit, options.consumeGlobal)
    }

    if (result.allowed && options.consumeGlobal) {
      await this.maybeSendGlobalThresholdAlert(dateKey, result.globalUsed, result.globalLimit)
    }

    return result
  }

  private getActorKey(actor: AiQuotaActor): string {
    if (actor.userId) {
      return `u:${actor.userId}`
    }
    // Always key GUEST burst counters by IP hash (never by freshly minted random cookieIdHash)
    // so cookieless clients cannot bypass the 10/min curated burst or pollute Redis with orphan keys.
    return `g:${actor.ipHash}`
  }

  private getRoleBurstLimit(role: Role): number {
    return role === ROLES.ADMIN ? AI_CHAT_LIMITS.adminBurstPerMinute : AI_CHAT_LIMITS.burstPerMinute
  }

  private currentDateKey(): string {
    return getUtcDateKey(new Date((this.options.nowMs ?? Date.now)()))
  }

  private buildKeys(actor: AiQuotaActor, dateKey: string): QuotaRedisKeys {
    const actorKey = this.getActorKey(actor)
    const burstKey = REDIS_KEYS.aiQuotaBurst(actorKey)
    const guestIpKey = REDIS_KEYS.aiQuotaGuestIpDaily(actor.ipHash, dateKey)
    const hasDistinctCookie = Boolean(actor.cookieIdHash)
    const guestCookieKey = actor.cookieIdHash
      ? REDIS_KEYS.aiQuotaGuestCookieDaily(actor.cookieIdHash, dateKey)
      : guestIpKey
    const userKey = actor.userId ? REDIS_KEYS.aiQuotaUserDaily(actor.userId, dateKey) : guestIpKey
    const ipAllKey = REDIS_KEYS.aiQuotaIpAllDaily(actor.ipHash, dateKey)
    const globalKey = REDIS_KEYS.aiQuotaGlobal(dateKey)
    return { burstKey, guestIpKey, guestCookieKey, userKey, ipAllKey, globalKey, hasDistinctCookie }
  }

  /**
   * Parity invariant: MUST mirror `AI_QUOTA_CONSUME_LUA_SCRIPT` check order and math exactly:
   * 1) Role daily limit (using `min(effectiveGuestCount, guestDailyLimit)` on `GUEST -> USER` transition)
   *    and IP umbrella BEFORE burst, so a 4th guest message triggers the login upsell rather than "wait 60s".
   * 2) Per-minute burst limit.
   * 3) Global daily circuit breaker (only when `consumeGlobal` is true).
   */
  private consumeLiveQuotaInMemory(
    actor: AiQuotaActor,
    keys: QuotaRedisKeys,
    burstLimit: number,
    dailyLimit: number,
    globalLimit: number,
    consumeGlobal: boolean,
  ): AiQuotaConsumeResult {
    const guestIpCount = this.localCounters.get(keys.guestIpKey)
    const guestCookieCount = keys.hasDistinctCookie ? this.localCounters.get(keys.guestCookieKey) : 0
    const snapshot: InMemoryQuotaSnapshot = {
      effectiveGuestCount: Math.max(guestIpCount, guestCookieCount),
      userCount: this.localCounters.get(keys.userKey),
      ipAllCount: this.localCounters.get(keys.ipAllKey),
      burstCount: this.localCounters.get(keys.burstKey),
      globalCount: this.localCounters.get(keys.globalKey),
    }

    const rejection = this.checkInMemoryQuotaLimits(
      actor,
      keys,
      snapshot,
      burstLimit,
      dailyLimit,
      globalLimit,
      consumeGlobal,
    )
    if (rejection) {
      return rejection
    }

    return this.incrementInMemoryQuotaCounters(actor, keys, snapshot, dailyLimit, globalLimit, consumeGlobal)
  }

  private checkInMemoryQuotaLimits(
    actor: AiQuotaActor,
    keys: QuotaRedisKeys,
    snapshot: InMemoryQuotaSnapshot,
    burstLimit: number,
    dailyLimit: number,
    globalLimit: number,
    consumeGlobal: boolean,
  ): AiQuotaRejectedResult | null {
    if (actor.role === ROLES.GUEST) {
      if (snapshot.effectiveGuestCount >= AI_CHAT_LIMITS.guestDailyLimit) {
        return {
          allowed: false,
          code: AI_ERROR_CODE.GUEST_DAILY_LIMIT_REACHED,
          quotaLimit: AI_CHAT_LIMITS.guestDailyLimit,
          retryAfterSeconds: Math.max(
            this.localCounters.getTtlSeconds(keys.guestIpKey, AI_QUOTA_RETRY_FALLBACK_SECONDS.daily),
            this.localCounters.getTtlSeconds(keys.guestCookieKey, AI_QUOTA_RETRY_FALLBACK_SECONDS.daily),
            AI_QUOTA_RETRY_FALLBACK_SECONDS.daily,
          ),
        }
      }
    } else if (actor.role === ROLES.USER) {
      const effectiveUsed = snapshot.userCount + Math.min(snapshot.effectiveGuestCount, AI_CHAT_LIMITS.guestDailyLimit)
      if (effectiveUsed >= dailyLimit) {
        return {
          allowed: false,
          code: AI_ERROR_CODE.USER_DAILY_LIMIT_REACHED,
          quotaLimit: dailyLimit,
          retryAfterSeconds: Math.max(
            this.localCounters.getTtlSeconds(keys.userKey, AI_QUOTA_RETRY_FALLBACK_SECONDS.daily),
            AI_QUOTA_RETRY_FALLBACK_SECONDS.daily,
          ),
        }
      }
      if (snapshot.ipAllCount >= AI_CHAT_LIMITS.ipDailyUmbrellaLimit) {
        return {
          allowed: false,
          code: AI_ERROR_CODE.IP_DAILY_UMBRELLA_EXCEEDED,
          quotaLimit: AI_CHAT_LIMITS.ipDailyUmbrellaLimit,
          retryAfterSeconds: Math.max(
            this.localCounters.getTtlSeconds(keys.ipAllKey, AI_QUOTA_RETRY_FALLBACK_SECONDS.daily),
            AI_QUOTA_RETRY_FALLBACK_SECONDS.daily,
          ),
        }
      }
    } else if (snapshot.userCount >= dailyLimit) {
      return {
        allowed: false,
        code: AI_ERROR_CODE.USER_DAILY_LIMIT_REACHED,
        quotaLimit: dailyLimit,
        retryAfterSeconds: Math.max(
          this.localCounters.getTtlSeconds(keys.userKey, AI_QUOTA_RETRY_FALLBACK_SECONDS.daily),
          AI_QUOTA_RETRY_FALLBACK_SECONDS.daily,
        ),
      }
    }

    if (snapshot.burstCount >= burstLimit) {
      return {
        allowed: false,
        code: AI_ERROR_CODE.BURST_EXCEEDED,
        quotaLimit: burstLimit,
        retryAfterSeconds: Math.max(
          this.localCounters.getTtlSeconds(keys.burstKey, AI_BURST_TTL_SECONDS),
          AI_QUOTA_RETRY_FALLBACK_SECONDS.burst,
        ),
      }
    }

    if (consumeGlobal && snapshot.globalCount >= globalLimit) {
      return {
        allowed: false,
        code: AI_ERROR_CODE.GLOBAL_CIRCUIT_OPEN,
        quotaLimit: globalLimit,
        retryAfterSeconds: Math.max(
          this.localCounters.getTtlSeconds(keys.globalKey, AI_QUOTA_RETRY_FALLBACK_SECONDS.global),
          AI_QUOTA_RETRY_FALLBACK_SECONDS.global,
        ),
      }
    }

    return null
  }

  private incrementInMemoryQuotaCounters(
    actor: AiQuotaActor,
    keys: QuotaRedisKeys,
    snapshot: InMemoryQuotaSnapshot,
    dailyLimit: number,
    globalLimit: number,
    consumeGlobal: boolean,
  ): Extract<AiQuotaConsumeResult, { allowed: true }> {
    this.localCounters.incr(keys.burstKey, AI_BURST_TTL_SECONDS)
    this.localCounters.incr(keys.ipAllKey, AI_DAILY_TTL_SECONDS)

    let remainingToday = 0
    if (actor.role === ROLES.GUEST) {
      const nextGuestIp = this.localCounters.incr(keys.guestIpKey, AI_DAILY_TTL_SECONDS)
      const nextGuestCookie = keys.hasDistinctCookie
        ? this.localCounters.incr(keys.guestCookieKey, AI_DAILY_TTL_SECONDS)
        : nextGuestIp
      remainingToday = Math.max(AI_CHAT_LIMITS.guestDailyLimit - Math.max(nextGuestIp, nextGuestCookie), 0)
    } else if (actor.role === ROLES.USER) {
      const nextUser = this.localCounters.incr(keys.userKey, AI_DAILY_TTL_SECONDS)
      remainingToday = Math.max(
        dailyLimit - (nextUser + Math.min(snapshot.effectiveGuestCount, AI_CHAT_LIMITS.guestDailyLimit)),
        0,
      )
    } else {
      const nextAdmin = this.localCounters.incr(keys.userKey, AI_DAILY_TTL_SECONDS)
      remainingToday = Math.max(dailyLimit - nextAdmin, 0)
    }

    const nextGlobal = consumeGlobal
      ? this.localCounters.incr(keys.globalKey, AI_DAILY_TTL_SECONDS)
      : snapshot.globalCount

    return {
      allowed: true,
      remainingToday,
      dailyLimit,
      globalUsed: nextGlobal,
      globalLimit,
    }
  }

  /** Sends a single daily Telegram `#alerts` warning once global utilization crosses 80%. */
  private async maybeSendGlobalThresholdAlert(dateKey: string, globalUsed: number, globalLimit: number): Promise<void> {
    const threshold = Math.ceil(globalLimit * AI_GLOBAL_ALERT_THRESHOLD_RATIO)
    if (globalUsed < threshold) {
      return
    }
    const alertKey = REDIS_KEYS.aiQuotaGlobalAlertSent(dateKey)
    const redisClaim = await this.options.redis?.setIfNotExists(alertKey, '1', AI_GLOBAL_ALERT_TTL_SECONDS)
    const shouldAlert =
      redisClaim !== undefined && redisClaim !== null
        ? redisClaim
        : this.localAlertStore.claim(alertKey, AI_GLOBAL_ALERT_TTL_SECONDS * 1_000)

    if (!shouldAlert || !this.options.telegram) {
      return
    }

    const percent = Math.min(100, Math.round((globalUsed / Math.max(globalLimit, 1)) * 100))
    await this.options.telegram.sendNotification({
      topic: 'alerts',
      dedupKey: alertKey,
      cooldownMs: AI_GLOBAL_ALERT_TTL_SECONDS * 1_000,
      html: [
        '<b>AI Gateway Daily Quota Alert</b>',
        `UTC Day: <code>${escapeTelegramHtml(dateKey)}</code>`,
        `Usage: <b>${globalUsed} / ${globalLimit}</b> (${percent}%)`,
        'Circuit breaker will degrade to Local Fallback at 100%.',
      ].join('\n'),
    })
  }
}
