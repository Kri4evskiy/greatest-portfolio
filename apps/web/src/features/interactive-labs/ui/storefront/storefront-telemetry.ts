'use client'

import { useCallback, useEffect, useRef } from 'react'

/**
 * Pure 95th-percentile helper for frame-time samples (in ms).
 */
export function computeP95(samples: readonly number[]): number {
  if (samples.length === 0) return 0
  const sorted = [...samples].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(0.95 * sorted.length) - 1))
  return Number((sorted[idx] ?? 0).toFixed(1))
}

/**
 * Observes Main Thread Long Tasks (>50ms) via `PerformanceObserver` without
 * forcing React re-renders on every entry; callers poll via `getLongTaskCount()`.
 */
export function useLongTaskCounter() {
  const longTaskCountRef = useRef<number>(0)

  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return undefined
    const supported = PerformanceObserver.supportedEntryTypes
    if (!supported?.includes('longtask')) return undefined

    let observer: PerformanceObserver | null = null
    try {
      observer = new PerformanceObserver((list) => {
        longTaskCountRef.current += list.getEntries().length
      })
      observer.observe({ type: 'longtask', buffered: false })
    } catch {
      return undefined
    }

    return () => {
      observer?.disconnect()
    }
  }, [])

  const getLongTaskCount = useCallback(() => longTaskCountRef.current, [])
  const resetLongTaskCount = useCallback(() => {
    longTaskCountRef.current = 0
  }, [])

  return { getLongTaskCount, resetLongTaskCount }
}
