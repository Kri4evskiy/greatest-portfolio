import { AI_TURNSTILE_ACTION, ROLES } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import type { RedisService } from '../../../redis/redis.service.js'
import { TurnstileService } from '../services/turnstile.service.js'

describe('TurnstileService (Anti-Abuse & Replay Shield)', () => {
  it('skips verification when TURNSTILE_SECRET_KEY is not configured', async () => {
    const service = TurnstileService.createForTesting({ secretKey: undefined })
    expect(service.isConfigured()).toBe(false)
    expect(service.isRequiredForRole(ROLES.GUEST)).toBe(false)
    expect(await service.verifyToken(undefined)).toEqual({ ok: true, skipped: true })
  })

  it('requires Turnstile only for GUEST when configured', () => {
    const service = TurnstileService.createForTesting({ secretKey: '0x4_secret' })
    expect(service.isRequiredForRole(ROLES.GUEST)).toBe(true)
    expect(service.isRequiredForRole(ROLES.USER)).toBe(false)
    expect(service.isRequiredForRole(ROLES.ADMIN)).toBe(false)
  })

  it('rejects missing token with TURNSTILE_REQUIRED', async () => {
    const service = TurnstileService.createForTesting({ secretKey: '0x4_secret' })
    expect(await service.verifyToken('')).toEqual({
      ok: false,
      code: 'TURNSTILE_REQUIRED',
      reason: 'missing_token',
    })
  })

  it('verifies success, hostname, action, retries transient 5xx with same idempotency_key, and blocks replay', async () => {
    const idempotencyKeys: string[] = []
    let callCount = 0
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { idempotency_key: string }
      idempotencyKeys.push(body.idempotency_key)
      callCount += 1
      if (callCount === 1) {
        return new Response('upstream error', { status: 502 })
      }
      return new Response(
        JSON.stringify({
          success: true,
          hostname: 'workfolio.example',
          action: AI_TURNSTILE_ACTION,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const usedKeys = new Set<string>()
    const redis = {
      setIfNotExists: vi.fn(async (key: string) => {
        if (usedKeys.has(key)) {
          return false
        }
        usedKeys.add(key)
        return true
      }),
    } as unknown as RedisService

    const service = TurnstileService.createForTesting({
      secretKey: '0x4_secret',
      allowedOrigins: ['https://workfolio.example'],
      redis,
      fetchImpl: fetchMock,
    })

    const first = await service.verifyToken('valid-token-123', '203.0.113.5')
    expect(first).toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(idempotencyKeys[0]).toBeTruthy()
    expect(idempotencyKeys[0]).toBe(idempotencyKeys[1])

    const replay = await service.verifyToken('valid-token-123', '203.0.113.5')
    expect(replay).toEqual({ ok: false, code: 'TURNSTILE_FAILED', reason: 'replayed_token' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('fails closed on hostname mismatch or wrong action', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            hostname: 'evil.example',
            action: AI_TURNSTILE_ACTION,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            hostname: 'workfolio.example',
            action: 'other_action',
          }),
          { status: 200 },
        ),
      )

    const service = TurnstileService.createForTesting({
      secretKey: '0x4_secret',
      allowedOrigins: ['https://workfolio.example'],
      fetchImpl: fetchMock,
    })

    expect(await service.verifyToken('token-host')).toEqual({
      ok: false,
      code: 'TURNSTILE_FAILED',
      reason: 'hostname_mismatch',
    })
    expect(await service.verifyToken('token-action')).toEqual({
      ok: false,
      code: 'TURNSTILE_FAILED',
      reason: 'action_mismatch',
    })
  })
})
