import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common'
import { Redis } from 'ioredis'
import { redactUrlCredentials } from '../common/utils/log-sanitizer.util.js'
import {
  DEFAULT_REDIS_CONNECT_TIMEOUT_MS,
  DEFAULT_REDIS_KEEP_ALIVE_MS,
  DEFAULT_REDIS_MAX_RETRIES_PER_REQUEST,
  REDIS_KEY_PREFIX,
  REDIS_SHUTDOWN_TIMEOUT_MS,
  type RedisModuleOptions,
} from './redis.constants.js'
import { MODULE_OPTIONS_TOKEN } from './redis.module-definition.js'

const ERROR_LOG_COOLDOWN_MS = 30_000

export interface RedisLeaderboardEntry {
  member: string
  score: number
}

export interface RedisServerInfoMetrics {
  dbSize: number
  usedMemoryHuman: string
  usedMemoryBytes: number | null
  keyspaceHits: number
  keyspaceMisses: number
  hitRatioPercent: number | null
  totalCommandsProcessed: number | null
}

function parseRedisInfoMap(raw: string): Record<string, string> {
  const map: Record<string, string> = {}
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) {
      continue
    }
    const separatorIdx = trimmed.indexOf(':')
    if (separatorIdx <= 0) {
      continue
    }
    const key = trimmed.slice(0, separatorIdx).trim()
    const value = trimmed.slice(separatorIdx + 1).trim()
    map[key] = value
  }
  return map
}

function parseOptionalInt(value: string | undefined): number | null {
  if (!value) {
    return null
  }
  const parsed = Number.parseInt(value, 10)
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}

/**
 * Adds symmetric random jitter (default ±10%) to a base TTL to prevent synchronized
 * Cache Stampede / Thundering Herd expirations under concurrent traffic.
 */
export function computeJitteredTtlSeconds(baseTtlSeconds: number, jitterRatio = 0.1): number {
  const safeBase = Math.max(1, baseTtlSeconds)
  const clampedRatio = Math.min(Math.max(jitterRatio, 0), 0.5)
  const spread = safeBase * clampedRatio
  const offset = (Math.random() * 2 - 1) * spread
  return Math.max(1, Math.round(safeBase + offset))
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name)
  private readonly keyPrefix: string
  private readonly redactedEndpoint: string | null
  private client: Redis | null = null
  private isShuttingDown = false
  private lastErrorLogAt = 0

  constructor(@Inject(MODULE_OPTIONS_TOKEN) options: RedisModuleOptions) {
    this.keyPrefix = options.keyPrefix ?? REDIS_KEY_PREFIX
    const url = options.url?.trim()

    if (!url) {
      this.redactedEndpoint = null
      return
    }

    this.redactedEndpoint = redactUrlCredentials(url)
    this.client = new Redis(url, {
      lazyConnect: true,
      enableOfflineQueue: false,
      maxRetriesPerRequest: DEFAULT_REDIS_MAX_RETRIES_PER_REQUEST,
      connectTimeout: options.connectTimeoutMs ?? DEFAULT_REDIS_CONNECT_TIMEOUT_MS,
      keepAlive: options.keepAliveMs ?? DEFAULT_REDIS_KEEP_ALIVE_MS,
      retryStrategy: (attempt: number) => {
        if (this.isShuttingDown) {
          return null
        }
        return Math.min(attempt * 250, 5_000)
      },
    })

    this.client.on('ready', () => {
      this.logger.log(`Redis connected and ready (${this.redactedEndpoint})`)
    })

    this.client.on('reconnecting', (delayMs: number) => {
      if (!this.isShuttingDown) {
        this.logger.debug(`Redis reconnecting in ${delayMs}ms (${this.redactedEndpoint})`)
      }
    })

    this.client.on('error', (error: unknown) => {
      if (this.isShuttingDown) {
        return
      }
      this.logThrottledError('Redis client error', error)
    })
  }

  async onModuleInit(): Promise<void> {
    if (!this.client) {
      this.logger.log('REDIS_URL not configured — running in graceful In-Memory fallback mode')
      return
    }

    try {
      await this.client.connect()
    } catch (error: unknown) {
      this.logThrottledError(
        `Initial Redis connection failed (${this.redactedEndpoint}) — continuing in graceful In-Memory fallback mode`,
        error,
      )
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.isShuttingDown = true
    const client = this.client
    this.client = null

    if (!client) {
      return
    }

    try {
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined
      const timeoutPromise = new Promise<void>((resolve) => {
        timeoutHandle = setTimeout(() => {
          resolve()
        }, REDIS_SHUTDOWN_TIMEOUT_MS)
        timeoutHandle.unref()
      })

      await Promise.race([client.quit().then(() => undefined), timeoutPromise])

      if (timeoutHandle) {
        clearTimeout(timeoutHandle)
      }
    } catch {
      // Ignore graceful quit errors during shutdown
    } finally {
      client.disconnect()
    }
  }

  isConfigured(): boolean {
    return this.redactedEndpoint !== null
  }

  isReady(): boolean {
    return !this.isShuttingDown && this.client?.status === 'ready'
  }

  getClient(): Redis | null {
    return this.isReady() ? this.client : null
  }

  prefixKey(key: string): string {
    return `${this.keyPrefix}${key}`
  }

  async get(key: string): Promise<string | null> {
    const client = this.getClient()
    if (!client) {
      return null
    }

    try {
      return await client.get(this.prefixKey(key))
    } catch (error: unknown) {
      this.logThrottledError(`Redis GET failed for key "${key}"`, error)
      return null
    }
  }

  /**
   * Performs a single-RTT batch read (`MGET`) over namespace-prefixed keys to conserve
   * Upstash Free Tier commands (1 command instead of N sequential `GET` round-trips).
   * Currently used by `AiQuotaService.getQuotaStatus()` (`GET /api/ai/config`) to read
   * guest IP, guest cookie, user, and global daily quota counters in a single call.
   * Returns `null` when Redis is disconnected or `keys` is empty so callers gracefully
   * fall back to bounded in-memory counters.
   */
  async mget(...keys: string[]): Promise<Array<string | null> | null> {
    const client = this.getClient()
    if (!client || keys.length === 0) {
      return null
    }

    try {
      const prefixed = keys.map((key) => this.prefixKey(key))
      return await client.mget(...prefixed)
    } catch (error: unknown) {
      this.logThrottledError('Redis MGET failed', error)
      return null
    }
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<boolean> {
    const client = this.getClient()
    if (!client) {
      return false
    }

    try {
      const prefixed = this.prefixKey(key)
      if (ttlSeconds !== undefined && ttlSeconds > 0) {
        await client.set(prefixed, value, 'EX', Math.ceil(ttlSeconds))
      } else {
        await client.set(prefixed, value)
      }
      return true
    } catch (error: unknown) {
      this.logThrottledError(`Redis SET failed for key "${key}"`, error)
      return false
    }
  }

  /**
   * Cache-Aside JSON reader with self-healing eviction on malformed payloads.
   */
  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.get(key)
    if (raw === null) {
      return null
    }

    try {
      return JSON.parse(raw) as T
    } catch (error: unknown) {
      this.logThrottledError(`Corrupted JSON in Redis key "${key}" — evicting`, error)
      await this.del(key)
      return null
    }
  }

  /**
   * Cache-Aside JSON writer with TTL Jitter (default ±10%) against Cache Stampede.
   */
  async setJsonWithJitter(key: string, value: unknown, baseTtlSeconds: number, jitterRatio = 0.1): Promise<boolean> {
    try {
      const serialized = JSON.stringify(value)
      const jitteredTtl = computeJitteredTtlSeconds(baseTtlSeconds, jitterRatio)
      return await this.set(key, serialized, jitteredTtl)
    } catch (error: unknown) {
      this.logThrottledError(`Failed to serialize JSON for Redis key "${key}"`, error)
      return false
    }
  }

  /**
   * Reads a lightweight version counter used for O(1) namespace cache invalidation
   * (avoids O(N) blocking `KEYS *` / `SCAN` sweeps on mutations).
   */
  async getNamespaceVersion(versionKey: string): Promise<string> {
    const current = await this.get(versionKey)
    return current ?? '1'
  }

  async bumpNamespaceVersion(versionKey: string): Promise<void> {
    await this.incr(versionKey)
  }

  /**
   * Atomically sets a key only if it does not already exist (SET NX EX).
   * Returns `true` if newly set, `false` if key already existed, or `null` if Redis is unavailable.
   */
  async setIfNotExists(key: string, value: string, ttlSeconds: number): Promise<boolean | null> {
    const client = this.getClient()
    if (!client) {
      return null
    }

    try {
      const result = await client.set(this.prefixKey(key), value, 'EX', Math.max(1, Math.ceil(ttlSeconds)), 'NX')
      return result === 'OK'
    } catch (error: unknown) {
      this.logThrottledError(`Redis SET NX failed for key "${key}"`, error)
      return null
    }
  }

  async del(...keys: string[]): Promise<number | null> {
    const client = this.getClient()
    if (!client || keys.length === 0) {
      return null
    }

    try {
      const prefixed = keys.map((key) => this.prefixKey(key))
      return await client.del(...prefixed)
    } catch (error: unknown) {
      this.logThrottledError('Redis DEL failed', error)
      return null
    }
  }

  async incr(key: string): Promise<number | null> {
    const client = this.getClient()
    if (!client) {
      return null
    }

    try {
      return await client.incr(this.prefixKey(key))
    } catch (error: unknown) {
      this.logThrottledError(`Redis INCR failed for key "${key}"`, error)
      return null
    }
  }

  /**
   * Executes an atomic Lua script against Redis with automatic namespace prefixing on all KEYS.
   * Throws when Redis is unavailable or command execution fails so callers (e.g. ThrottlerStorage)
   * can decide their explicit fallback strategy.
   */
  async evalLua(script: string, keys: string[], args: Array<string | number>): Promise<unknown> {
    const client = this.getClient()
    if (!client) {
      throw new Error('Redis client is not ready')
    }

    const prefixedKeys = keys.map((key) => this.prefixKey(key))
    return client.eval(script, prefixedKeys.length, ...prefixedKeys, ...args)
  }

  async exists(key: string): Promise<boolean> {
    const client = this.getClient()
    if (!client) {
      return false
    }

    try {
      const count = await client.exists(this.prefixKey(key))
      return count > 0
    } catch (error: unknown) {
      this.logThrottledError(`Redis EXISTS failed for key "${key}"`, error)
      return false
    }
  }

  async zAddBatch(key: string, entries: ReadonlyArray<RedisLeaderboardEntry>, ttlSeconds?: number): Promise<boolean> {
    const client = this.getClient()
    if (!client || entries.length === 0) {
      return false
    }

    try {
      const scoreMemberArgs: Array<string | number> = []
      for (const entry of entries) {
        scoreMemberArgs.push(entry.score, entry.member)
      }
      const prefixedKey = this.prefixKey(key)
      await client.zadd(prefixedKey, ...scoreMemberArgs)
      if (ttlSeconds !== undefined && ttlSeconds > 0) {
        await client.expire(prefixedKey, Math.ceil(ttlSeconds))
      }
      return true
    } catch (error: unknown) {
      this.logThrottledError(`Redis ZADD batch failed for key "${key}"`, error)
      return false
    }
  }

  async zIncrBy(key: string, increment: number, member: string): Promise<number | null> {
    const client = this.getClient()
    if (!client) {
      return null
    }

    try {
      const rawScore = await client.zincrby(this.prefixKey(key), increment, member)
      const parsed = Number(rawScore)
      return Number.isFinite(parsed) ? parsed : null
    } catch (error: unknown) {
      this.logThrottledError(`Redis ZINCRBY failed for key "${key}"`, error)
      return null
    }
  }

  async zRevRangeWithScores(key: string, start: number, stop: number): Promise<RedisLeaderboardEntry[] | null> {
    const client = this.getClient()
    if (!client) {
      return null
    }

    try {
      const raw = await client.zrevrange(this.prefixKey(key), start, stop, 'WITHSCORES')
      const entries: RedisLeaderboardEntry[] = []
      for (let i = 0; i + 1 < raw.length; i += 2) {
        const member = raw[i]
        const rawScore = raw[i + 1]
        if (member !== undefined && rawScore !== undefined) {
          const score = Number(rawScore)
          if (Number.isFinite(score)) {
            entries.push({ member, score })
          }
        }
      }
      return entries
    } catch (error: unknown) {
      this.logThrottledError(`Redis ZREVRANGE failed for key "${key}"`, error)
      return null
    }
  }

  /**
   * Collects lightweight server statistics (`DBSIZE` + single combined `INFO`)
   * strictly on-demand for the ADMIN-only FinOps Control Plane (never polled in background).
   * Uses `Promise.allSettled` and a single `INFO` call to cut Upstash command usage (2 vs 3)
   * and avoid falsely reporting Redis as disconnected when one command is restricted.
   */
  async getServerInfoMetrics(): Promise<RedisServerInfoMetrics | null> {
    const client = this.getClient()
    if (!client) {
      return null
    }

    const [dbSizeResult, infoResult] = await Promise.allSettled([client.dbsize(), client.info()])

    if (dbSizeResult.status === 'rejected' && infoResult.status === 'rejected') {
      this.logThrottledError('Redis INFO/DBSIZE inspection failed', infoResult.reason ?? dbSizeResult.reason)
      return null
    }

    const infoMap = infoResult.status === 'fulfilled' ? parseRedisInfoMap(infoResult.value) : {}
    const dbSize = dbSizeResult.status === 'fulfilled' && Number.isFinite(dbSizeResult.value) ? dbSizeResult.value : 0

    const keyspaceHits = parseOptionalInt(infoMap.keyspace_hits) ?? 0
    const keyspaceMisses = parseOptionalInt(infoMap.keyspace_misses) ?? 0
    const totalLookups = keyspaceHits + keyspaceMisses
    const hitRatioPercent = totalLookups > 0 ? Math.round((keyspaceHits / totalLookups) * 1000) / 10 : null

    return {
      dbSize,
      usedMemoryHuman: infoMap.used_memory_human ?? 'n/a',
      usedMemoryBytes: parseOptionalInt(infoMap.used_memory),
      keyspaceHits,
      keyspaceMisses,
      hitRatioPercent,
      totalCommandsProcessed: parseOptionalInt(infoMap.total_commands_processed),
    }
  }

  private logThrottledError(context: string, error: unknown): void {
    const now = Date.now()
    if (now - this.lastErrorLogAt < ERROR_LOG_COOLDOWN_MS) {
      return
    }
    this.lastErrorLogAt = now
    const message = error instanceof Error ? error.message : String(error)
    this.logger.warn(`${context}: ${message}`)
  }
}
