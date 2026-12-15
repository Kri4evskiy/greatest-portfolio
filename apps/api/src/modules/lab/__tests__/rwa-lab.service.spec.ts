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

  it('serves cached RWA pair series from Redis when available (Cache HIT) and respects bypassCache', async () => {
    const redis = createMockRedis(true)
    const cachedSnapshot = {
      pair: 'PAXGUSDT',
      pairLabel: 'PAXG / USDT (Paxos Gold)',
      assetClass: 'Tokenized Physical Gold (RWA)',
      chain: 'Ethereum ERC-20',
      range: '30d',
      cacheTtlSeconds: 60,
      latestPriceUsd: 2_710.5,
      changePct: 2.15,
      latestVolumeUsd: 26_000_000,
      points: [
        { date: '2026-11-01', timestamp: 1_793_491_200_000, priceUsd: 2_653.45, volumeUsd: 22_000_000 },
        { date: '2026-11-30', timestamp: 1_795_996_800_000, priceUsd: 2_710.5, volumeUsd: 26_000_000 },
      ],
    }
    vi.mocked(redis.get).mockResolvedValueOnce(JSON.stringify(cachedSnapshot))

    const service = new RwaLabService(redis)
    const cachedResult = await service.getRwaMetrics({ pair: 'PAXGUSDT', range: '30d', bypassCache: false })
    expect(cachedResult.source).toBe('redis-cache')
    expect(cachedResult.circuitState).toBe('CLOSED')

    const sampleKlines = [
      [1_793_491_200_000, '2640.00', '2660.00', '2630.00', '2655.25', '8000', 1_793_577_599_999, '21242000.50'],
      [1_793_577_600_000, '2655.25', '2720.00', '2650.00', '2725.00', '9100', 1_793_663_999_999, '24665550.00'],
    ]
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(sampleKlines), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    )

    const liveResult = await service.getRwaMetrics({ pair: 'PAXGUSDT', range: '30d', bypassCache: true })
    expect(liveResult.source).toBe('binance-live')
    expect(liveResult.latestPriceUsd).toBe(2_725)
  })

  it('trips Circuit Breaker to OPEN after consecutive upstream failures and returns synthetic fallback', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network timeout'))
    const service = new RwaLabService(createMockRedis(false))

    const first = await service.getRwaMetrics({ pair: 'PAXGUSDT', range: '30d', bypassCache: false })
    expect(first.source).toBe('synthetic-fallback')
    expect(first.circuitState).toBe('CLOSED')
    expect(first.points).toHaveLength(30)

    const second = await service.getRwaMetrics({ pair: 'ONDOUSDT', range: '30d', bypassCache: false })
    expect(second.source).toBe('synthetic-fallback')
    expect(second.circuitState).toBe('OPEN')

    const callsBeforeThird = fetchSpy.mock.calls.length
    const third = await service.getRwaMetrics({ pair: 'ETHUSDT', range: '30d', bypassCache: false })
    expect(third.source).toBe('synthetic-fallback')
    expect(third.circuitState).toBe('OPEN')
    expect(fetchSpy.mock.calls.length).toBe(callsBeforeThird)
  })
})
