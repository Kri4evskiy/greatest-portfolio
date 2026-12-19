'use client'

import { useVirtualizer } from '@tanstack/react-virtual'
import { useCallback, useDeferredValue, useEffect, useRef, useState } from 'react'
import type { SkuWorkerRequest, SkuWorkerResponse } from '../../lib/sku-catalog.worker'
import {
  applyTicksToCatalog,
  filterAndSortSkuIds,
  filterAndSortSkus,
  generateSkuCatalog,
  generateSyntheticTickBatch,
  RingTickBuffer,
  type SkuFilterCriteria,
  type SkuItem,
  StorefrontCatalogStore,
  unpackTicksFromInt32Array,
} from '../../lib/sku-catalog-engine'

export type RenderMode = 'optimized' | 'naive'
export type CatalogSizeOption = 10_000 | 25_000 | 50_000
export type StreamRateOption = 1_000 | 5_000 | 10_000

export const CATALOG_SIZE_OPTIONS: readonly CatalogSizeOption[] = [10_000, 25_000, 50_000]
export const STREAM_RATE_OPTIONS: readonly StreamRateOption[] = [1_000, 5_000, 10_000]
export const ROW_HEIGHT_PX = 44
/**
 * Safety fuse for Naive mode: rendering 2 500 unvirtualized rows on every tick is
 * heavy enough to drop FPS dramatically while keeping the browser tab recoverable.
 */
export const NAIVE_DOM_CAP = 2_500

const TICK_INTERVAL_MS = 20 // 50 producer ticks/sec => 100 events/tick at 5 000 events/s
const HUD_SAMPLE_WINDOW_MS = 450
const MAX_DISPLAY_FPS_CAP = 360

export interface StorefrontComputeMetrics {
  readonly totalCount: number
  readonly isComputing: boolean
  readonly workerActive: boolean
  readonly generateMs: number
  readonly filterMs: number
  readonly roundTripMs: number
}

export interface StorefrontHudMetrics {
  readonly liveFps: number
  readonly frameTimeP95Ms: number
  readonly longTaskCount: number
  readonly eventsPerSecActual: number
  readonly coalescedPerSec: number
  readonly bufferDrops: number
}

interface NaiveTableState {
  readonly items: SkuItem[]
  readonly tick: number
}

function computeP95(samples: readonly number[]): number {
  if (samples.length === 0) return 0
  const sorted = [...samples].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(0.95 * sorted.length) - 1))
  return Number((sorted[idx] ?? 0).toFixed(1))
}

const INITIAL_FILTERS: SkuFilterCriteria = {
  query: '',
  category: 'all',
  stockStatus: 'all',
  sortBy: 'id',
}

const INITIAL_COMPUTE_METRICS: StorefrontComputeMetrics = {
  totalCount: 10_000,
  isComputing: true,
  workerActive: false,
  generateMs: 0,
  filterMs: 0,
  roundTripMs: 0,
}

const INITIAL_HUD_METRICS: StorefrontHudMetrics = {
  liveFps: 60,
  frameTimeP95Ms: 16.7,
  longTaskCount: 0,
  eventsPerSecActual: 0,
  coalescedPerSec: 0,
  bufferDrops: 0,
}

export function useStorefrontEngine() {
  const [renderMode, setRenderMode] = useState<RenderMode>('optimized')
  const [catalogSize, setCatalogSize] = useState<CatalogSizeOption>(10_000)
  const [streamRate, setStreamRate] = useState<StreamRateOption>(5_000)
  const [isStreaming, setIsStreaming] = useState(false)

  const [filters, setFilters] = useState<SkuFilterCriteria>(INITIAL_FILTERS)
  const [filteredIds, setFilteredIds] = useState<Int32Array>(() => new Int32Array(0))
  const [naiveState, setNaiveState] = useState<NaiveTableState>({ items: [], tick: 0 })
  const [computeMetrics, setComputeMetrics] = useState<StorefrontComputeMetrics>(INITIAL_COMPUTE_METRICS)
  const [hudMetrics, setHudMetrics] = useState<StorefrontHudMetrics>(INITIAL_HUD_METRICS)

  const deferredQuery = useDeferredValue(filters.query)
  const effectiveQuery = renderMode === 'optimized' ? deferredQuery : filters.query

  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const workerRef = useRef<Worker | null>(null)
  const requestIdRef = useRef<number>(0)
  const requestSentAtRef = useRef<number>(0)
  const generatedSizeRef = useRef<number>(0)
  const catalogStoreRef = useRef<StorefrontCatalogStore>(new StorefrontCatalogStore())
  const naiveItemsRef = useRef<SkuItem[]>([])
  const ringBufferRef = useRef<RingTickBuffer>(new RingTickBuffer(2048))
  const frameTickRef = useRef<number>(0)
  const streamSeedRef = useRef<number>(100)
  const streamMetricsRef = useRef<{ ingested: number; coalesced: number }>({ ingested: 0, coalesced: 0 })
  const longTaskCountRef = useRef<number>(0)

  naiveItemsRef.current = naiveState.items

  const updateFilters = useCallback((patch: Partial<SkuFilterCriteria>) => {
    setFilters((prev) => ({ ...prev, ...patch }))
  }, [])

  const toggleStream = useCallback(() => {
    setIsStreaming((prev) => !prev)
  }, [])

  // Initialize dedicated ES-module Web Worker once (with onerror safety fallback)
  useEffect(() => {
    if (typeof Worker === 'undefined') {
      setComputeMetrics((prev) => ({ ...prev, workerActive: false }))
      return
    }

    try {
      const worker = new Worker(new URL('../../lib/sku-catalog.worker.ts', import.meta.url), { type: 'module' })
      workerRef.current = worker
      setComputeMetrics((prev) => ({ ...prev, workerActive: true }))

      worker.onmessage = (event: MessageEvent<SkuWorkerResponse>) => {
        const payload = event.data
        if (payload.type === 'tick_batch') {
          const unpacked = unpackTicksFromInt32Array(payload.packedTicks)
          ringBufferRef.current.pushBatch(unpacked)
          return
        }

        if (payload.requestId !== requestIdRef.current) return
        const rtt = Number((performance.now() - requestSentAtRef.current).toFixed(2))
        if (payload.type === 'catalog_generated') {
          catalogStoreRef.current.setCatalog(payload.catalog)
        }
        setFilteredIds(payload.filteredIds)
        setComputeMetrics((prev) => ({
          ...prev,
          totalCount: payload.totalCount,
          filterMs: payload.filterMs,
          roundTripMs: rtt,
          isComputing: false,
          ...(payload.type === 'catalog_generated' ? { generateMs: payload.generateMs } : {}),
        }))
      }

      worker.onerror = () => {
        worker.terminate()
        workerRef.current = null
        generatedSizeRef.current = 0
        setComputeMetrics((prev) => ({ ...prev, workerActive: false, isComputing: false }))
      }

      return () => {
        worker.postMessage({ type: 'stop_stream' } satisfies SkuWorkerRequest)
        worker.terminate()
        workerRef.current = null
        // Reset generatedSizeRef so React Strict Mode remounts always regenerate inside the fresh Worker
        generatedSizeRef.current = 0
      }
    } catch {
      setComputeMetrics((prev) => ({ ...prev, workerActive: false }))
      return undefined
    }
  }, [])

  // Honest Long Task (>50ms) observer so Main Thread locks are measured rather than assumed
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

  // Reset counters when switching render mode for an apples-to-apples comparison
  const handleModeChange = useCallback(
    (nextMode: RenderMode) => {
      if (nextMode === renderMode) return
      longTaskCountRef.current = 0
      streamMetricsRef.current.ingested = 0
      streamMetricsRef.current.coalesced = 0
      setHudMetrics((prev) => ({
        ...prev,
        longTaskCount: 0,
        eventsPerSecActual: 0,
        coalescedPerSec: 0,
        bufferDrops: 0,
      }))
      ringBufferRef.current.reset()
      catalogStoreRef.current.clearFlashes()
      setRenderMode(nextMode)
    },
    [renderMode],
  )

  // Run catalog generation or faceted filter/sort:
  // - Optimized mode uses Web Worker + zero-copy Transferable Int32Array
  // - Naive mode (or Worker fallback) runs synchronously on the Main Thread
  useEffect(() => {
    const criteria: SkuFilterCriteria = {
      query: effectiveQuery,
      category: filters.category,
      stockStatus: filters.stockStatus,
      sortBy: filters.sortBy,
    }
    const needsGenerate = generatedSizeRef.current !== catalogSize
    requestIdRef.current += 1
    const currentRequestId = requestIdRef.current

    const worker = workerRef.current
    if (renderMode === 'optimized' && worker) {
      setComputeMetrics((prev) => ({ ...prev, isComputing: true }))
      generatedSizeRef.current = catalogSize
      requestSentAtRef.current = performance.now()
      const message: SkuWorkerRequest = needsGenerate
        ? { type: 'generate', requestId: currentRequestId, count: catalogSize, criteria }
        : { type: 'filter', requestId: currentRequestId, count: catalogSize, criteria }
      worker.postMessage(message)
      return
    }

    // Synchronous Main Thread path (Naive mode or non-Worker fallback)
    const syncStart = performance.now()
    let currentCatalog = catalogStoreRef.current.getCatalog()
    let nextGenerateMs: number | undefined
    if (needsGenerate || currentCatalog.length !== catalogSize) {
      const genStart = performance.now()
      const generated = generateSkuCatalog(catalogSize)
      nextGenerateMs = Number((performance.now() - genStart).toFixed(2))
      catalogStoreRef.current.setCatalog(generated)
      currentCatalog = catalogStoreRef.current.getCatalog()
      generatedSizeRef.current = catalogSize
    }

    const filterStart = performance.now()
    if (renderMode === 'optimized') {
      const nextIds = filterAndSortSkuIds(currentCatalog, criteria)
      const nextFilterMs = Number((performance.now() - filterStart).toFixed(2))
      const nextRoundTripMs = Number((performance.now() - syncStart).toFixed(2))
      setFilteredIds(nextIds)
      setComputeMetrics((prev) => ({
        ...prev,
        totalCount: currentCatalog.length,
        filterMs: nextFilterMs,
        roundTripMs: nextRoundTripMs,
        isComputing: false,
        ...(nextGenerateMs !== undefined ? { generateMs: nextGenerateMs } : {}),
      }))
    } else {
      const nextFiltered = filterAndSortSkus(currentCatalog, criteria)
      const nextFilterMs = Number((performance.now() - filterStart).toFixed(2))
      const nextRoundTripMs = Number((performance.now() - syncStart).toFixed(2))
      setNaiveState((prev) => ({ ...prev, items: nextFiltered }))
      setComputeMetrics((prev) => ({
        ...prev,
        totalCount: currentCatalog.length,
        filterMs: nextFilterMs,
        roundTripMs: nextRoundTripMs,
        isComputing: false,
        ...(nextGenerateMs !== undefined ? { generateMs: nextGenerateMs } : {}),
      }))
    }
  }, [renderMode, catalogSize, effectiveQuery, filters.category, filters.stockStatus, filters.sortBy])

  // Continuous live FPS (supports 60 / 120 / 144 / 240Hz+) + p95 frame time monitor & O(U) rAF Ring Buffer flusher
  useEffect(() => {
    let rafId = 0
    let frames = 0
    let prevNow = performance.now()
    let windowStart = prevNow
    const frameDeltas: number[] = []

    const loop = (now: number) => {
      frames += 1
      frameDeltas.push(now - prevNow)
      prevNow = now

      if (isStreaming && renderMode === 'optimized') {
        const { updates, drained, coalesced } = ringBufferRef.current.flushCoalesced()
        if (drained > 0) {
          streamMetricsRef.current.ingested += drained
          streamMetricsRef.current.coalesced += coalesced
          frameTickRef.current += 1
          // Mutate external store & notify ONLY changed visible rows (0 parent re-renders!)
          catalogStoreRef.current.applyTicks(updates, frameTickRef.current)
        }
      }

      const elapsed = now - windowStart
      if (elapsed >= HUD_SAMPLE_WINDOW_MS) {
        const measuredFps = Math.min(MAX_DISPLAY_FPS_CAP, Math.round((frames * 1000) / elapsed))
        const p95Ms = computeP95(frameDeltas)
        const currentLongTasks = longTaskCountRef.current
        if (isStreaming) {
          const factor = 1000 / elapsed
          const ingestedRate = Math.round(streamMetricsRef.current.ingested * factor)
          const coalescedRate = Math.round(streamMetricsRef.current.coalesced * factor)
          const drops = ringBufferRef.current.getStats().overflowDrops
          streamMetricsRef.current.ingested = 0
          streamMetricsRef.current.coalesced = 0
          setHudMetrics({
            liveFps: measuredFps,
            frameTimeP95Ms: p95Ms,
            longTaskCount: currentLongTasks,
            eventsPerSecActual: ingestedRate,
            coalescedPerSec: coalescedRate,
            bufferDrops: drops,
          })
        } else {
          setHudMetrics({
            liveFps: measuredFps,
            frameTimeP95Ms: p95Ms,
            longTaskCount: currentLongTasks,
            eventsPerSecActual: 0,
            coalescedPerSec: 0,
            bufferDrops: 0,
          })
        }
        frames = 0
        frameDeltas.length = 0
        windowStart = now
      }

      rafId = requestAnimationFrame(loop)
    }

    rafId = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafId)
  }, [isStreaming, renderMode])

  // High-frequency synthetic price/stock producer:
  // - Optimized + Worker: runs off-thread inside Web Worker with Transferable Int32Array batches
  // - Naive (or fallback): runs on Main Thread and forces full array reconciliation on every interval
  useEffect(() => {
    const worker = workerRef.current
    if (!isStreaming) {
      worker?.postMessage({ type: 'stop_stream' } satisfies SkuWorkerRequest)
      ringBufferRef.current.reset()
      catalogStoreRef.current.clearFlashes()
      return undefined
    }

    if (renderMode === 'optimized' && worker) {
      worker.postMessage({ type: 'start_stream', rate: streamRate } satisfies SkuWorkerRequest)
      return () => {
        worker.postMessage({ type: 'stop_stream' } satisfies SkuWorkerRequest)
      }
    }

    worker?.postMessage({ type: 'stop_stream' } satisfies SkuWorkerRequest)
    const eventsPerInterval = Math.max(1, Math.round((streamRate * TICK_INTERVAL_MS) / 1000))

    const timerId = window.setInterval(() => {
      if (renderMode === 'optimized') {
        const catalog = catalogStoreRef.current.getCatalog()
        if (catalog.length === 0) return
        streamSeedRef.current += 1
        const batch = generateSyntheticTickBatch(catalog, eventsPerInterval, streamSeedRef.current)
        ringBufferRef.current.pushBatch(batch)
        return
      }

      const currentItems = naiveItemsRef.current
      if (currentItems.length === 0) return

      streamSeedRef.current += 1
      const batch = generateSyntheticTickBatch(currentItems, eventsPerInterval, streamSeedRef.current)
      const naiveUpdates = new Map<number, (typeof batch)[number]>()
      for (let i = 0; i < batch.length; i++) {
        const tick = batch[i]
        if (tick) naiveUpdates.set(tick.id, tick)
      }
      streamMetricsRef.current.ingested += batch.length
      frameTickRef.current += 1
      applyTicksToCatalog(currentItems, naiveUpdates, frameTickRef.current)
      setNaiveState({ items: [...currentItems], tick: frameTickRef.current })
    }, TICK_INTERVAL_MS)

    return () => window.clearInterval(timerId)
  }, [isStreaming, renderMode, streamRate])

  const rowVirtualizer = useVirtualizer({
    count: renderMode === 'optimized' ? filteredIds.length : 0,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => ROW_HEIGHT_PX,
    overscan: 8,
  })

  const virtualRows = rowVirtualizer.getVirtualItems()
  const naiveSlice = renderMode === 'naive' ? naiveState.items.slice(0, NAIVE_DOM_CAP) : []
  const renderedDomCount = renderMode === 'optimized' ? virtualRows.length : naiveSlice.length
  const filteredCount = renderMode === 'optimized' ? filteredIds.length : naiveState.items.length

  return {
    renderMode,
    handleModeChange,
    catalogSize,
    setCatalogSize,
    streamRate,
    setStreamRate,
    isStreaming,
    toggleStream,
    filters,
    updateFilters,
    filteredIds,
    catalogStore: catalogStoreRef.current,
    naiveSlice,
    naiveFilteredCount: naiveState.items.length,
    naiveTick: naiveState.tick,
    computeMetrics,
    hudMetrics,
    scrollContainerRef,
    virtualRows,
    virtualTotalSize: rowVirtualizer.getTotalSize(),
    renderedDomCount,
    filteredCount,
  }
}
