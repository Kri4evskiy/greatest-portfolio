import type { RwaDataPoint } from '@repo/shared-schemas'

export type SmaWindow = 0 | 7 | 20

export interface SmaPoint {
  readonly timestamp: number
  readonly value: number
}

export function formatUsdPrice(value: number): string {
  if (value >= 1_000) {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
  if (value >= 10) {
    return `$${value.toFixed(2)}`
  }
  return `$${value.toFixed(4)}`
}

export function formatUsdCompact(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`
  return `$${value.toFixed(0)}`
}

/**
 * Computes a Simple Moving Average (SMA) series in O(N) using a sliding window sum.
 */
export function computeSmaSeries(points: readonly RwaDataPoint[], window: SmaWindow): SmaPoint[] {
  if (window <= 0 || points.length < window) {
    return []
  }

  const result: SmaPoint[] = []
  let runningSum = 0

  for (let i = 0; i < points.length; i++) {
    const curr = points[i]
    if (!curr) continue
    runningSum += curr.priceUsd
    if (i >= window) {
      const dropped = points[i - window]
      if (dropped) runningSum -= dropped.priceUsd
    }
    if (i >= window - 1) {
      result.push({
        timestamp: curr.timestamp,
        value: runningSum / window,
      })
    }
  }

  return result
}
