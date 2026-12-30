import { ROLES } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import type { TelegramNotifierService } from '../../../common/observability/telegram-notifier.service.js'
import type { RedisService } from '../../../redis/redis.service.js'
import { AiQuotaService } from '../services/ai-quota.service.js'
import {
  hashClientIpForAi,
  mintAiGuestCookie,
  signAiGuestCookie,
  verifyAiGuestCookie,
} from '../utils/ai-guest-cookie.util.js'

describe('AiQuotaService & Guest Anti-VPN Cookie', () => {
  it('signs and verifies kb_ai_guest_id HMAC cookies and rejects tampered values', () => {
    const secret = 'test-jwt-secret-key-at-least-32-chars'
    const minted = mintAiGuestCookie(secret)
    const verified = verifyAiGuestCookie(minted.cookieValue, secret)
    expect(verified).toEqual({ uuid: minted.uuid, cookieIdHash: minted.cookieIdHash })

    const forged = signAiGuestCookie(minted.uuid, 'wrong-secret')
    expect(verifyAiGuestCookie(forged, secret)).toBeNull()
    expect(verifyAiGuestCookie('not-a-uuid.deadbeef', secret)).toBeNull()
    expect(hashClientIpForAi('127.0.0.1', secret)).toHaveLength(24)
  })

  it('enforces MAX(IP, Cookie) <= 3 for GUEST and returns GUEST_DAILY_LIMIT_REACHED on 4th request even within 60s', async () => {
    const service = AiQuotaService.createForTesting({ globalDailyLimit: 180 })
    const guestA = { role: ROLES.GUEST, ipHash: 'ip-1', cookieIdHash: 'cid-1' }

    expect((await service.consumeLiveQuota(guestA, { consumeGlobal: true })).allowed).toBe(true)
    expect((await service.consumeLiveQuota(guestA, { consumeGlobal: true })).allowed).toBe(true)
    const third = await service.consumeLiveQuota(guestA, { consumeGlobal: true })
    expect(third.allowed).toBe(true)
    if (third.allowed) {
      expect(third.remainingToday).toBe(0)
    }

    // 4th request immediately within 60s MUST trigger GUEST_DAILY_LIMIT_REACHED (not BURST_EXCEEDED)
    const fourth = await service.consumeLiveQuota(guestA, { consumeGlobal: true })
    expect(fourth).toMatchObject({ allowed: false, code: 'GUEST_DAILY_LIMIT_REACHED' })

    // Switching VPN (new IP) with the same signed cookie is STILL blocked
    const vpnBypass = await service.consumeLiveQuota(
      { role: ROLES.GUEST, ipHash: 'ip-2-vpn', cookieIdHash: 'cid-1' },
      { consumeGlobal: true },
    )
    expect(vpnBypass).toMatchObject({ allowed: false, code: 'GUEST_DAILY_LIMIT_REACHED' })

    // Clearing cookie on same IP is STILL blocked
    const cookieClear = await service.consumeLiveQuota(
      { role: ROLES.GUEST, ipHash: 'ip-1', cookieIdHash: 'cid-2-new' },
      { consumeGlobal: true },
    )
    expect(cookieClear).toMatchObject({ allowed: false, code: 'GUEST_DAILY_LIMIT_REACHED' })
  })

  it('grants +7 bonus requests to USER (carrying over guest count up to 3) and fires 1-shot 80% global Telegram alert', async () => {
    let now = 1_765_000_000_000
    const telegram = {
      sendNotification: vi.fn(async () => true),
    } as unknown as TelegramNotifierService

    const service = AiQuotaService.createForTesting({
      globalDailyLimit: 5,
      telegram,
      nowMs: () => now,
    })

    const guest = { role: ROLES.GUEST, ipHash: 'ip-u', cookieIdHash: 'cid-u' }
    await service.consumeLiveQuota(guest, { consumeGlobal: true })
    await service.consumeLiveQuota(guest, { consumeGlobal: true })
    await service.consumeLiveQuota(guest, { consumeGlobal: true })

    // Login as USER carries over 3 used guest requests -> 7 remaining out of 10
    const user = {
      role: ROLES.USER,
      userId: '550e8400-e29b-41d4-a716-446655440000',
      ipHash: 'ip-u',
      cookieIdHash: 'cid-u',
    }
    const status = await service.getQuotaStatus(user)
    expect(status.usedToday).toBe(3)
    expect(status.remainingToday).toBe(7)
    expect(status.dailyLimit).toBe(10)

    // 4th global call crosses 80% threshold (4/5) -> fires alert once
    await service.consumeLiveQuota(user, { consumeGlobal: true })
    expect(telegram.sendNotification).toHaveBeenCalledTimes(1)
    await service.consumeLiveQuota(user, { consumeGlobal: true })
    expect(telegram.sendNotification).toHaveBeenCalledTimes(1)

    // 6th global call trips GLOBAL_CIRCUIT_OPEN
    const circuit = await service.consumeLiveQuota(user, { consumeGlobal: true })
    expect(circuit).toMatchObject({ allowed: false, code: 'GLOBAL_CIRCUIT_OPEN' })

    // Advance clock past burst TTL and confirm curated burst uses separate 10/min bucket
    now += 61_000
    for (let i = 0; i < 10; i += 1) {
      expect((await service.consumeCuratedBurst(guest)).allowed).toBe(true)
    }
    expect((await service.consumeCuratedBurst(guest)).allowed).toBe(false)
  })

  it('uses Redis Lua evalLua path when Redis is ready', async () => {
    const evalLua = vi.fn(async () => [1, 'ALLOWED', 2, 1, 180])
    const redis = {
      isReady: () => true,
      evalLua,
      setIfNotExists: vi.fn(async () => false),
      mget: vi.fn(async () => ['1', '1', '0', '1']),
    } as unknown as RedisService

    const service = AiQuotaService.createForTesting({ redis, globalDailyLimit: 180 })
    const result = await service.consumeLiveQuota(
      { role: ROLES.GUEST, ipHash: 'ip-r', cookieIdHash: 'cid-r' },
      { consumeGlobal: true },
    )
    expect(result).toEqual({
      allowed: true,
      remainingToday: 2,
      dailyLimit: 3,
      globalUsed: 1,
      globalLimit: 180,
    })
    expect(evalLua).toHaveBeenCalledTimes(1)
  })

  it('binds GUEST curated burst strictly to ipHash so rotating/omitting cookies cannot bypass 10/min', async () => {
    const service = AiQuotaService.createForTesting({ globalDailyLimit: 180 })
    for (let i = 0; i < 10; i += 1) {
      const res = await service.consumeCuratedBurst({
        role: ROLES.GUEST,
        ipHash: 'ip-cookieless',
        cookieIdHash: `fresh-random-cid-${i}`,
      })
      expect(res.allowed).toBe(true)
    }

    const eleventh = await service.consumeCuratedBurst({
      role: ROLES.GUEST,
      ipHash: 'ip-cookieless',
      cookieIdHash: 'fresh-random-cid-10',
    })
    expect(eleventh.allowed).toBe(false)
  })
})
