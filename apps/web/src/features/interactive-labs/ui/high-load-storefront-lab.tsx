'use client'

import {
  Button,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ToggleGroup,
  ToggleGroupItem,
} from '@repo/ui'
import { useVirtualizer } from '@tanstack/react-virtual'
import { AlertTriangle, Pause, Play, Zap } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import type { SkuWorkerRequest, SkuWorkerResponse } from '../lib/sku-catalog.worker'
import {
  applyTicksToCatalog,
  filterAndSortSkus,
  generateSkuCatalog,
  generateSyntheticTickBatch,
  RingTickBuffer,
  SKU_CATEGORIES,
  SKU_STOCK_STATUSES,
  type SkuCategory,
  type SkuFilterCriteria,
  type SkuItem,
  type SkuSortBy,
  type SkuStockStatus,
} from '../lib/sku-catalog-engine'
import { StorefrontPerformanceHud } from './storefront/storefront-performance-hud'
import { StorefrontVirtualTable } from './storefront/storefront-virtual-table'

type RenderMode = 'optimized' | 'naive'
type CatalogSizeOption = 10_000 | 25_000 | 50_000
type StreamRateOption = 1_000 | 5_000 | 10_000

const CATALOG_SIZE_OPTIONS: readonly CatalogSizeOption[] = [10_000, 25_000, 50_000]
const STREAM_RATE_OPTIONS: readonly StreamRateOption[] = [1_000, 5_000, 10_000]
const ROW_HEIGHT_PX = 44
/**
 * Safety fuse for Naive mode: rendering 2 500 unvirtualized rows on every tick is
 * heavy enough to drop FPS dramatically while keeping the browser tab recoverable.
 */
const NAIVE_DOM_CAP = 2_500
const TICK_INTERVAL_MS = 20 // 50 producer ticks/sec => 100 events/tick at 5 000 events/s

export function HighLoadStorefrontLab() {
  const t = useTranslations('EngineeringLab.storefront')

  const [renderMode, setRenderMode] = useState<RenderMode>('optimized')
  const [catalogSize, setCatalogSize] = useState<CatalogSizeOption>(10_000)
  const [streamRate, setStreamRate] = useState<StreamRateOption>(5_000)
  const [isStreaming, setIsStreaming] = useState(false)

  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<SkuCategory | 'all'>('all')
  const [stockStatus, setStockStatus] = useState<SkuStockStatus | 'all'>('all')
  const [sortBy, setSortBy] = useState<SkuSortBy>('id')

  const [items, setItems] = useState<SkuItem[]>([])
  const [totalCount, setTotalCount] = useState<number>(10_000)
  const [isComputing, setIsComputing] = useState<boolean>(true)
  const [workerActive, setWorkerActive] = useState<boolean>(false)
  const [generateMs, setGenerateMs] = useState<number>(0)
  const [filterMs, setFilterMs] = useState<number>(0)

  const [liveFps, setLiveFps] = useState<number>(60)
  const [frameTick, setFrameTick] = useState<number>(0)
  const [eventsPerSecActual, setEventsPerSecActual] = useState<number>(0)
  const [coalescedPerSec, setCoalescedPerSec] = useState<number>(0)

  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const workerRef = useRef<Worker | null>(null)
  const requestIdRef = useRef<number>(0)
  const generatedSizeRef = useRef<number>(0)
  const fallbackCatalogRef = useRef<SkuItem[]>([])
  const itemsRef = useRef<SkuItem[]>([])
  const ringBufferRef = useRef<RingTickBuffer>(new RingTickBuffer(2048))
  const frameTickRef = useRef<number>(0)
  const streamSeedRef = useRef<number>(100)
  const streamMetricsRef = useRef<{ ingested: number; coalesced: number }>({ ingested: 0, coalesced: 0 })

  itemsRef.current = items

  // Initialize dedicated Web Worker once (gracefully falls back if Worker is unavailable)
  useEffect(() => {
    if (typeof Worker === 'undefined') {
      setWorkerActive(false)
      return
    }

    try {
      const worker = new Worker(new URL('../lib/sku-catalog.worker.ts', import.meta.url), { type: 'module' })
      workerRef.current = worker
      setWorkerActive(true)

      worker.onmessage = (event: MessageEvent<SkuWorkerResponse>) => {
        const payload = event.data
        if (payload.requestId !== requestIdRef.current) return
        setTotalCount(payload.totalCount)
        setItems(payload.filteredItems)
        if (payload.generateMs > 0) {
          setGenerateMs(payload.generateMs)
        }
        setFilterMs(payload.filterMs)
        setIsComputing(false)
      }

      return () => {
        worker.terminate()
        workerRef.current = null
        // Reset generatedSizeRef so React Strict Mode remounts always regenerate inside the fresh Worker
        generatedSizeRef.current = 0
      }
    } catch {
      setWorkerActive(false)
      return undefined
    }
  }, [])

  // Run catalog generation or faceted filter/sort whenever size or filter criteria change
  useEffect(() => {
    const criteria: SkuFilterCriteria = { query, category, stockStatus, sortBy }
    const needsGenerate = generatedSizeRef.current !== catalogSize
    requestIdRef.current += 1
    const currentRequestId = requestIdRef.current
    setIsComputing(true)

    const worker = workerRef.current
    if (worker) {
      generatedSizeRef.current = catalogSize
      const message: SkuWorkerRequest = needsGenerate
        ? { type: 'generate', requestId: currentRequestId, count: catalogSize, criteria }
        : { type: 'filter', requestId: currentRequestId, count: catalogSize, criteria }
      worker.postMessage(message)
      return
    }

    // Fallback path (non-Worker environments)
    if (needsGenerate) {
      const genStart = performance.now()
      fallbackCatalogRef.current = generateSkuCatalog(catalogSize)
      setGenerateMs(Number((performance.now() - genStart).toFixed(2)))
      generatedSizeRef.current = catalogSize
    }
    const filterStart = performance.now()
    const nextFiltered = filterAndSortSkus(fallbackCatalogRef.current, criteria)
    setFilterMs(Number((performance.now() - filterStart).toFixed(2)))
    setTotalCount(fallbackCatalogRef.current.length)
    setItems(nextFiltered)
    setIsComputing(false)
  }, [catalogSize, query, category, stockStatus, sortBy])

  // Continuous live FPS monitor + Optimized rAF Ring Buffer flusher
  useEffect(() => {
    let rafId = 0
    let frames = 0
    let windowStart = performance.now()

    const loop = (now: number) => {
      frames += 1

      if (isStreaming && renderMode === 'optimized') {
        const { updates, drained, coalesced } = ringBufferRef.current.flushCoalesced()
        if (drained > 0) {
          streamMetricsRef.current.ingested += drained
          streamMetricsRef.current.coalesced += coalesced
          frameTickRef.current += 1
          const applied = applyTicksToCatalog(itemsRef.current, updates, frameTickRef.current)
          if (applied > 0) {
            setFrameTick(frameTickRef.current)
          }
        }
      }

      const elapsed = now - windowStart
      if (elapsed >= 450) {
        const measuredFps = Math.min(120, Math.round((frames * 1000) / elapsed))
        setLiveFps(measuredFps)
        if (isStreaming) {
          const factor = 1000 / elapsed
          setEventsPerSecActual(Math.round(streamMetricsRef.current.ingested * factor))
          setCoalescedPerSec(Math.round(streamMetricsRef.current.coalesced * factor))
          streamMetricsRef.current.ingested = 0
          streamMetricsRef.current.coalesced = 0
        } else {
          setEventsPerSecActual(0)
          setCoalescedPerSec(0)
        }
        frames = 0
        windowStart = now
      }

      rafId = requestAnimationFrame(loop)
    }

    rafId = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(rafId)
  }, [isStreaming, renderMode])

  // High-frequency synthetic price/stock producer (1 000 / 5 000 / 10 000 events/s)
  useEffect(() => {
    if (!isStreaming) {
      ringBufferRef.current.reset()
      return
    }

    const eventsPerInterval = Math.max(1, Math.round((streamRate * TICK_INTERVAL_MS) / 1000))

    const timerId = window.setInterval(() => {
      const currentItems = itemsRef.current
      if (currentItems.length === 0) return

      streamSeedRef.current += 1
      const batch = generateSyntheticTickBatch(currentItems, eventsPerInterval, streamSeedRef.current)

      if (renderMode === 'optimized') {
        ringBufferRef.current.pushBatch(batch)
        return
      }

      const naiveUpdates = new Map<number, (typeof batch)[number]>()
      for (let i = 0; i < batch.length; i++) {
        const tick = batch[i]
        if (tick) naiveUpdates.set(tick.id, tick)
      }
      streamMetricsRef.current.ingested += batch.length
      frameTickRef.current += 1
      applyTicksToCatalog(currentItems, naiveUpdates, frameTickRef.current)
      setItems([...currentItems])
      setFrameTick(frameTickRef.current)
    }, TICK_INTERVAL_MS)

    return () => window.clearInterval(timerId)
  }, [isStreaming, renderMode, streamRate])

  const rowVirtualizer = useVirtualizer({
    count: renderMode === 'optimized' ? items.length : 0,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => ROW_HEIGHT_PX,
    overscan: 8,
  })

  const virtualRows = rowVirtualizer.getVirtualItems()
  const naiveSlice = renderMode === 'naive' ? items.slice(0, NAIVE_DOM_CAP) : []
  const renderedDomCount = renderMode === 'optimized' ? virtualRows.length : naiveSlice.length

  const stockLabels: Readonly<Record<SkuStockStatus, string>> = {
    in_stock: t('stockInStock'),
    low_stock: t('stockLowStock'),
    out_of_stock: t('stockOutOfStock'),
  }

  return (
    <div data-testid="high-load-storefront-lab" className="space-y-5">
      <StorefrontPerformanceHud
        liveFps={liveFps}
        renderedDomCount={renderedDomCount}
        filteredCount={items.length}
        generateMs={generateMs}
        filterMs={filterMs}
        workerActive={workerActive}
        isStreaming={isStreaming}
        renderMode={renderMode}
        eventsPerSecActual={eventsPerSecActual}
        coalescedPerSec={coalescedPerSec}
      />

      {/* Controls Bar */}
      <div className="space-y-3 rounded-xl border border-border/80 bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              {t('modeLabel')}:
            </span>
            <Button
              type="button"
              size="sm"
              variant={renderMode === 'optimized' ? 'accent' : 'outline'}
              onClick={() => setRenderMode('optimized')}
            >
              <Zap aria-hidden="true" className="h-3.5 w-3.5" />
              {t('modeOptimized')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={renderMode === 'naive' ? 'secondary' : 'outline'}
              onClick={() => setRenderMode('naive')}
            >
              <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
              {t('modeNaive')}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ToggleGroup
              type="single"
              size="xs"
              value={String(streamRate)}
              onValueChange={(nextValue) => {
                if (!nextValue) return
                const parsed = Number(nextValue) as StreamRateOption
                if (STREAM_RATE_OPTIONS.includes(parsed)) {
                  setStreamRate(parsed)
                }
              }}
              aria-label={t('hudStream')}
            >
              {STREAM_RATE_OPTIONS.map((rate) => (
                <ToggleGroupItem key={rate} value={String(rate)} className="font-mono">
                  {(rate / 1000).toFixed(0)}k/s
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Button
              type="button"
              size="sm"
              variant={isStreaming ? 'outline' : 'accent'}
              onClick={() => setIsStreaming((prev) => !prev)}
            >
              {isStreaming ? (
                <>
                  <Pause aria-hidden="true" className="h-3.5 w-3.5" />
                  {t('pauseStream')}
                </>
              ) : (
                <>
                  <Play aria-hidden="true" className="h-3.5 w-3.5" />
                  {t('startStream', { rate: streamRate.toLocaleString() })}
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Catalog Size + Faceted Filters */}
        <div className="grid gap-2.5 border-t border-border/60 pt-3 sm:grid-cols-2 lg:grid-cols-[auto_minmax(0,1.4fr)_10.5rem_10.5rem_11rem] lg:items-center">
          <ToggleGroup
            type="single"
            size="xs"
            value={String(catalogSize)}
            onValueChange={(nextValue) => {
              if (!nextValue) return
              const parsed = Number(nextValue) as CatalogSizeOption
              if (CATALOG_SIZE_OPTIONS.includes(parsed)) {
                setCatalogSize(parsed)
              }
            }}
            aria-label="Catalog size"
          >
            {CATALOG_SIZE_OPTIONS.map((size) => (
              <ToggleGroupItem key={size} value={String(size)} className="font-mono">
                {(size / 1000).toFixed(0)}k SKU
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <SearchInput
            value={query}
            onValueChange={setQuery}
            placeholder={t('searchPlaceholder')}
            className="h-8 text-xs"
          />

          <Select value={category} onValueChange={(nextValue) => setCategory(nextValue as SkuCategory | 'all')}>
            <SelectTrigger size="sm" aria-label={t('categoryLabel')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allCategories')}</SelectItem>
              {SKU_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat} className="capitalize">
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={stockStatus}
            onValueChange={(nextValue) => setStockStatus(nextValue as SkuStockStatus | 'all')}
          >
            <SelectTrigger size="sm" aria-label={t('stockLabel')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('allStock')}</SelectItem>
              {SKU_STOCK_STATUSES.map((status) => (
                <SelectItem key={status} value={status}>
                  {stockLabels[status]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sortBy} onValueChange={(nextValue) => setSortBy(nextValue as SkuSortBy)}>
            <SelectTrigger size="sm" aria-label={t('sortLabel')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="id">{t('sortById')}</SelectItem>
              <SelectItem value="price_asc">{t('sortPriceAsc')}</SelectItem>
              <SelectItem value="price_desc">{t('sortPriceDesc')}</SelectItem>
              <SelectItem value="stock_asc">{t('sortStockAsc')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {renderMode === 'naive' ? (
          <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{t('naiveWarning', { cap: NAIVE_DOM_CAP.toLocaleString() })}</span>
          </div>
        ) : null}
      </div>

      <StorefrontVirtualTable
        items={items}
        totalCount={totalCount}
        renderMode={renderMode}
        isComputing={isComputing}
        frameTick={frameTick}
        rowHeightPx={ROW_HEIGHT_PX}
        naiveDomCap={NAIVE_DOM_CAP}
        scrollContainerRef={scrollContainerRef}
        virtualRows={virtualRows}
        virtualTotalSize={rowVirtualizer.getTotalSize()}
        naiveSlice={naiveSlice}
        stockLabels={stockLabels}
      />
    </div>
  )
}
