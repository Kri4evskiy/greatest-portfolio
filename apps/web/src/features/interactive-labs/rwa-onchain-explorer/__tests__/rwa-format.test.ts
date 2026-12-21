// @vitest-environment node
import type { RwaDataPoint } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import { computeSmaSeries, formatUsdCompact, formatUsdPrice } from '../lib/rwa-format'

describe('rwa-format & SMA indicator', () => {
  it('formats USD spot prices and compact volumes accurately across magnitudes', () => {
    expect(formatUsdPrice(96_420.5)).toBe('$96,420.50')
    expect(formatUsdPrice(1.3456)).toBe('$1.3456')
    expect(formatUsdCompact(12_400_000_000)).toBe('$12.40B')
    expect(formatUsdCompact(24_500_000)).toBe('$24.5M')
  })

  it('computes O(N) Simple Moving Average series accurately for SMA-7', () => {
    const points: RwaDataPoint[] = Array.from({ length: 10 }, (_, idx) => ({
      date: `2026-11-${String(idx + 1).padStart(2, '0')}`,
      timestamp: 1_793_491_200_000 + idx * 86_400_000,
      priceUsd: (idx + 1) * 10, // 10, 20, 30, ..., 100
      volumeUsd: 1_000_000,
    }))

    const sma7 = computeSmaSeries(points, 7)
    expect(sma7).toHaveLength(4)
    // First window: avg(10..70) = 40; last window: avg(40..100) = 70
    expect(sma7[0]?.value).toBe(40)
    expect(sma7[3]?.value).toBe(70)
    expect(computeSmaSeries(points, 0)).toEqual([])
    expect(computeSmaSeries(points, 20)).toEqual([])
  })
})
