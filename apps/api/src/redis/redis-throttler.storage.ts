import { Inject, Injectable, Logger } from '@nestjs/common'
import type { ThrottlerStorage } from '@nestjs/throttler'
import { RedisService } from './redis.service.js'
import { REDIS_KEYS } from './redis-keys.js'

type ThrottlerStorageRecord = Awaited<ReturnType<ThrottlerStorage['increment']>>

const MAX_IN_MEMORY_THROTTLE_KEYS = 5_000
const FALLBACK_WARN_COOLDOWN_MS = 30_000

/**
 * Atomic fixed-window + optional block-duration Lua script.
 * Guarantees INCR + PEXPIRE happen in a single Redis tick without orphaned TTL-less keys.
 *
 * KEYS[1] = hit counter key
 * KEYS[2] = block marker key
 * ARGV[1] = ttlMs (window duration in ms)
 * ARGV[2] = limit (max allowed hits in window)
 * ARGV[3] = blockDurationMs (optional penalty duration in ms; 0 = block until window resets)
 *
 * Returns: { totalHits, timeToExpireMs, isBlocked (0|1), timeToBlockExpireMs }
 */
export const THROTTLER_LUA_SCRIPT = `
local hitKey = KEYS[1]
local blockKey = KEYS[2]
local ttlMs = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockDurationMs = tonumber(ARGV[3])

if blockDurationMs > 0 then
  local blockTtlMs = redis.call('PTTL', blockKey)
  if blockTtlMs > 0 then
    local currentHits = tonumber(redis.call('GET', hitKey) or '0')
    local hitTtlMs = redis.call('PTTL', hitKey)
    if hitTtlMs < 0 then hitTtlMs = blockTtlMs end
    return { currentHits + 1, hitTtlMs, 1, blockTtlMs }
  end
end

local totalHits = redis.call('INCR', hitKey)
local hitTtlMs = ttlMs
if totalHits == 1 then
  redis.call('PEXPIRE', hitKey, ttlMs)
else
  hitTtlMs = redis.call('PTTL', hitKey)
  if hitTtlMs < 0 then
    redis.call('PEXPIRE', hitKey, ttlMs)
    hitTtlMs = ttlMs
  end
end

local isBlocked = 0
local timeToBlockExpireMs = 0

if totalHits > limit then
  isBlocked = 1
  if blockDurationMs > 0 then
    redis.call('SET', blockKey, '1', 'PX', blockDurationMs)
    timeToBlockExpireMs = blockDurationMs
  else
    timeToBlockExpireMs = hitTtlMs
  end
end

return { totalHits, hitTtlMs, isBlocked, timeToBlockExpireMs }
`.trim()

interface InMemoryThrottleEntry {
  totalHits: number
  expiresAt: number
  blockExpiresAt: number
}

function parseLuaRecord(rawResult: unknown, fallbackTtlMs: number): ThrottlerStorageRecord {
  if (!Array.isArray(rawResult) || rawResult.length < 4) {
    throw new Error('Unexpected Redis throttler Lua script response')
  }

  const totalHits = Number(rawResult[0])
  const timeToExpireMs = Number(rawResult[1])
  const isBlockedFlag = Number(rawResult[2])
  const timeToBlockExpireMs = Number(rawResult[3])

  if (!Number.isFinite(totalHits) || !Number.isFinite(timeToExpireMs) || !Number.isFinite(timeToBlockExpireMs)) {
    throw new Error('Non-numeric Redis throttler Lua script response')
  }

  const isBlocked = isBlockedFlag === 1
  const safeExpireMs = timeToExpireMs > 0 ? timeToExpireMs : fallbackTtlMs

  return {
    totalHits,
    timeToExpire: Math.max(1, Math.ceil(safeExpireMs / 1_000)),
    isBlocked,
    timeToBlockExpire: isBlocked ? Math.max(1, Math.ceil(Math.max(timeToBlockExpireMs, 1) / 1_000)) : 0,
  }
}

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name)
  private readonly fallbackBuckets = new Map<string, InMemoryThrottleEntry>()
  private lastFallbackWarnAt = 0

  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const safeTtlMs = Math.max(1, Math.floor(ttl))
    const safeLimit = Math.max(1, Math.floor(limit))
    const safeBlockDurationMs = Math.max(0, Math.floor(blockDuration))

    if (this.redis.isReady()) {
      const hitKey = REDIS_KEYS.throttle(throttlerName, key)
      const blockKey = REDIS_KEYS.throttleBlocked(throttlerName, key)

      try {
        const raw = await this.redis.evalLua(
          THROTTLER_LUA_SCRIPT,
          [hitKey, blockKey],
          [safeTtlMs, safeLimit, safeBlockDurationMs],
        )
        return parseLuaRecord(raw, safeTtlMs)
      } catch (error: unknown) {
        this.logThrottledFallbackWarning(error)
      }
    }

    return this.incrementInMemory(key, safeTtlMs, safeLimit, safeBlockDurationMs, throttlerName)
  }

  private incrementInMemory(
    key: string,
    ttlMs: number,
    limit: number,
    blockDurationMs: number,
    throttlerName: string,
  ): ThrottlerStorageRecord {
    const now = Date.now()
    const bucketKey = `${throttlerName}:${key}`
    let entry = this.fallbackBuckets.get(bucketKey)

    if (entry && entry.blockExpiresAt > now) {
      entry.totalHits += 1
      const hitRemainingMs = entry.expiresAt > now ? entry.expiresAt - now : entry.blockExpiresAt - now
      return {
        totalHits: entry.totalHits,
        timeToExpire: Math.max(1, Math.ceil(hitRemainingMs / 1_000)),
        isBlocked: true,
        timeToBlockExpire: Math.max(1, Math.ceil((entry.blockExpiresAt - now) / 1_000)),
      }
    }

    if (!entry || entry.expiresAt <= now) {
      this.evictIfNeeded(now)
      entry = {
        totalHits: 0,
        expiresAt: now + ttlMs,
        blockExpiresAt: 0,
      }
      this.fallbackBuckets.set(bucketKey, entry)
    }

    entry.totalHits += 1
    const remainingMs = Math.max(1, entry.expiresAt - now)
    const isBlocked = entry.totalHits > limit

    if (isBlocked && blockDurationMs > 0) {
      entry.blockExpiresAt = now + blockDurationMs
    }

    const blockRemainingMs = isBlocked ? (blockDurationMs > 0 ? blockDurationMs : remainingMs) : 0

    return {
      totalHits: entry.totalHits,
      timeToExpire: Math.max(1, Math.ceil(remainingMs / 1_000)),
      isBlocked,
      timeToBlockExpire: isBlocked ? Math.max(1, Math.ceil(blockRemainingMs / 1_000)) : 0,
    }
  }

  private evictIfNeeded(now: number): void {
    if (this.fallbackBuckets.size < MAX_IN_MEMORY_THROTTLE_KEYS) {
      return
    }

    for (const [key, entry] of this.fallbackBuckets) {
      if (entry.expiresAt <= now && entry.blockExpiresAt <= now) {
        this.fallbackBuckets.delete(key)
      }
    }

    if (this.fallbackBuckets.size >= MAX_IN_MEMORY_THROTTLE_KEYS) {
      const oldestKey = this.fallbackBuckets.keys().next().value
      if (oldestKey !== undefined) {
        this.fallbackBuckets.delete(oldestKey)
      }
    }
  }

  private logThrottledFallbackWarning(error: unknown): void {
    const now = Date.now()
    if (now - this.lastFallbackWarnAt < FALLBACK_WARN_COOLDOWN_MS) {
      return
    }
    this.lastFallbackWarnAt = now
    const message = error instanceof Error ? error.message : String(error)
    this.logger.warn(`Redis throttler failed — falling back to In-Memory bucket: ${message}`)
  }
}
