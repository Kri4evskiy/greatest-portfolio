import { describe, expect, it, vi } from 'vitest'
import { redactUrlCredentials } from '../../common/utils/log-sanitizer.util.js'
import { isValidUuid } from '../../common/utils/uuid.util.js'
import { computeJitteredTtlSeconds, type RedisService } from '../redis.service.js'
import { REDIS_KEYS } from '../redis-keys.js'
import { RedisThrottlerStorage, THROTTLER_LUA_SCRIPT } from '../redis-throttler.storage.js'

describe('RedisThrottlerStorage, TTL Jitter & Security Utils', () => {
  it('executes atomic Lua script when Redis is ready and converts ms TTL to seconds', async () => {
    const evalLua = vi.fn().mockResolvedValueOnce([1, 59_400, 0, 0]).mockResolvedValueOnce([6, 42_100, 1, 42_100])
    const redis = {
      isReady: vi.fn().mockReturnValue(true),
      evalLua,
    } as unknown as RedisService

    const storage = new RedisThrottlerStorage(redis)

    const first = await storage.increment('AuthController:issuePass:127.0.0.1:default', 60_000, 5, 0, 'default')
    expect(first).toEqual({
      totalHits: 1,
      timeToExpire: 60,
      isBlocked: false,
      timeToBlockExpire: 0,
    })
    expect(evalLua).toHaveBeenCalledWith(
      THROTTLER_LUA_SCRIPT,
      [
        REDIS_KEYS.throttle('default', 'AuthController:issuePass:127.0.0.1:default'),
        REDIS_KEYS.throttleBlocked('default', 'AuthController:issuePass:127.0.0.1:default'),
      ],
      [60_000, 5, 0],
    )

    const blocked = await storage.increment('AuthController:issuePass:127.0.0.1:default', 60_000, 5, 0, 'default')
    expect(blocked).toEqual({
      totalHits: 6,
      timeToExpire: 43,
      isBlocked: true,
      timeToBlockExpire: 43,
    })
  })

  it('gracefully falls back to bounded In-Memory throttling when Redis is disconnected or Lua throws', async () => {
    const evalLua = vi.fn().mockRejectedValue(new Error('Connection is closed'))
    const redis = {
      isReady: vi.fn().mockReturnValue(true),
      evalLua,
    } as unknown as RedisService

    const storage = new RedisThrottlerStorage(redis)

    const hit1 = await storage.increment('client-ip-1', 60_000, 2, 0, 'default')
    const hit2 = await storage.increment('client-ip-1', 60_000, 2, 0, 'default')
    const hit3 = await storage.increment('client-ip-1', 60_000, 2, 0, 'default')

    expect(hit1.totalHits).toBe(1)
    expect(hit1.isBlocked).toBe(false)
    expect(hit2.totalHits).toBe(2)
    expect(hit2.isBlocked).toBe(false)
    expect(hit3.totalHits).toBe(3)
    expect(hit3.isBlocked).toBe(true)
    expect(hit3.timeToBlockExpire).toBeGreaterThanOrEqual(1)
  })

  it('computes jittered TTL within ±10% bounds and redacts Redis URL credentials', () => {
    for (let i = 0; i < 30; i += 1) {
      const ttl = computeJitteredTtlSeconds(60, 0.1)
      expect(ttl).toBeGreaterThanOrEqual(54)
      expect(ttl).toBeLessThanOrEqual(66)
    }
    expect(computeJitteredTtlSeconds(0, 0.1)).toBe(1)

    expect(redactUrlCredentials('rediss://default:super-secret-token@eu1-demo.upstash.io:6379')).toBe(
      'rediss://eu1-demo.upstash.io:6379',
    )
    expect(redactUrlCredentials('not-a-url')).toBe('[invalid-url]')
  })

  it('validates strict RFC 4122 UUIDs via Zod v4 and rejects nil UUIDs or spoofed runtime objects', () => {
    expect(isValidUuid('550e8400-e29b-41d4-a716-446655440000')).toBe(true)
    expect(isValidUuid('00000000-0000-0000-0000-000000000000')).toBe(false)
    expect(isValidUuid('not-a-uuid')).toBe(false)
    expect(isValidUuid(null)).toBe(false)
    expect(isValidUuid(undefined)).toBe(false)
    expect(isValidUuid(12345)).toBe(false)
    expect(isValidUuid({ toString: () => '550e8400-e29b-41d4-a716-446655440000' })).toBe(false)
  })
})
