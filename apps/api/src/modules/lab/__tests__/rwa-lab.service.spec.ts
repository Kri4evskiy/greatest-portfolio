import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RedisService } from '../../../redis/redis.service.js'
import { RwaLabService } from '../rwa-lab.service.js'

function createMockRedis(ready = false) {
  const store = new Map<string, string>()
  return {
    isReady: vi.fn(() => ready),
    get: vi.fn(async (key: string) => store.get(key) ?? null),
    set: vi.fn(async (key: string, value: string) => {
      store.set(key, value)
      return true
    }),
  } as unknown as RedisService
}

describe('RwaLabService', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('serves cached RWA series from Redis when available (Cache HIT)', async () => {
    const redis = createMockRedis(true)
    const cachedSnapshot = {
      protocol: 'ondo-finance',
      protocolName: 'Ondo Finance (OUSG / USDY)',
      assetClass: 'Tokenized US Treasuries',
      chain: 'Ethereum · Multi-chain',
      range: '30d',
      cacheTtlSeconds: 60,
      latestTvlUsd: 650_000_000,
      changePct: 3.12,
      currentApyPct: 4.85,
      points: [
        { date: '2026-11-01', timestamp: 1_793_491_200_000, tvlUsd: 630_000_000, apyPct: 4.8 },
        { date: '2026-11-30', timestamp: 1_795_996_800_000, tvlUsd: 650_000_000, apyPct: 4.85 },
      ],
    }
    vi.mocked(redis.get).mockResolvedValueOnce(JSON.stringify(cachedSnapshot))

    const service = new RwaLabService(redis)
    const result = await service.getRwaMetrics({ protocol: 'ondo-finance', range: '30d' })

    expect(result.source).toBe('redis-cache')
    expect(result.circuitState).toBe('CLOSED')
    expect(result.points).toHaveLength(2)
  })

  it('trips Circuit Breaker to OPEN after consecutive upstream failures and returns synthetic fallback', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network timeout'))
    const redis = createMockRedis(false)
    const service = new RwaLabService(redis)

    const first = await service.getRwaMetrics({ protocol: 'ondo-finance', range: '30d' })
    expect(first.source).toBe('synthetic-fallback')
    expect(first.circuitState).toBe('CLOSED')
    expect(first.points).toHaveLength(30)

    const second = await service.getRwaMetrics({ protocol: 'blackrock-buidl', range: '30d' })
    expect(second.source).toBe('synthetic-fallback')
    expect(second.circuitState).toBe('OPEN')

    // Third call with different key must bypass fetch completely while Circuit Breaker is OPEN
    const callsBeforeThird = fetchSpy.mock.calls.length
    const third = await service.getRwaMetrics({ protocol: 'centrifuge', range: '30d' })
    expect(third.source).toBe('synthetic-fallback')
    expect(third.circuitState).toBe('OPEN')
    expect(fetchSpy.mock.calls.length).toBe(callsBeforeThird)
  })

  it('validates EIP-4361 SIWE messages strictly for format, domain, version, and expiration', () => {
    const service = new RwaLabService(createMockRedis(false))
    const futureIso = new Date(Date.now() + 3_600_000).toISOString()
    const pastIso = new Date(Date.now() - 3_600_000).toISOString()

    const validMessage = [
      'greatest-workfolio.vercel.app wants you to sign in with your Ethereum account:',
      '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
      '',
      'Read-only RWA Analytics Lab verification (0 transactions, 0 gas).',
      '',
      'URI: https://greatest-workfolio.vercel.app/lab/rwa-onchain-explorer',
      'Version: 1',
      'Chain ID: 11155111',
      'Nonce: a8f9c2d1e4b7',
      `Issued At: ${new Date().toISOString()}`,
      `Expiration Time: ${futureIso}`,
    ].join('\n')

    const validRes = service.verifySiweMessage({
      message: validMessage,
      expectedDomain: 'greatest-workfolio.vercel.app',
    })
    expect(validRes.valid).toBe(true)
    expect(validRes.parsed?.chainId).toBe(11155111)
    expect(validRes.errorReason).toBeNull()

    const expiredRes = service.verifySiweMessage({
      message: validMessage.replace(futureIso, pastIso),
      expectedDomain: 'greatest-workfolio.vercel.app',
    })
    expect(expiredRes.valid).toBe(false)
    expect(expiredRes.checks.notExpired).toBe(false)

    const wrongDomainRes = service.verifySiweMessage({
      message: validMessage,
      expectedDomain: 'evil.example.com',
    })
    expect(wrongDomainRes.valid).toBe(false)
    expect(wrongDomainRes.checks.domainMatches).toBe(false)
  })
})
