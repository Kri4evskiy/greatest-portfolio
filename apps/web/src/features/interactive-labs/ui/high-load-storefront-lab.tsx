'use client'

import { Badge, Button } from '@repo/ui'
import { useVirtualizer } from '@tanstack/react-virtual'
import { Activity, AlertTriangle, Cpu, Gauge, Layers, Pause, Play, Search, Zap } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import type { SkuWorkerRequest, SkuWorkerResponse } from '../lib/sku-catalog.worker'
import {
  applyTicksToCatalog,
  filterAndSortSkus,
  formatPriceUsd,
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

function getFpsBadgeClass(fps: number): string {
  if (fps >= 50) return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
  if (fps >= 30) return 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
  return 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
}

function getStockBadgeClass(status: SkuStockStatus): string {
  if (status === 'in_stock') return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
  if (status === 'low_stock') return 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
  return 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
}

interface SkuRowProps {
  readonly item: SkuItem
  readonly currentTick: number
  readonly stockLabels: Readonly<Record<SkuStockStatus, string>>
}

function SkuRowContent({ item, currentTick, stockLabels }: SkuRowProps) {
  const isFresh = currentTick > 0 && currentTick - item.updatedTick <= 3 && item.deltaCents !== 0
  const isPriceUp = item.deltaCents > 0

  return (
    <div
      className={`grid h-full grid-cols-[6.5rem_minmax(0,1.4fr)_6.5rem_7rem_6.5rem_6.5rem] items-center gap-2 border-b border-border/50 px-3 text-xs transition-colors ${
        isFresh ? (isPriceUp ? 'bg-emerald-500/10' : 'bg-rose-500/10') : 'hover:bg-surface-subtle/60'
      }`}
    >
      <span className="font-mono text-[11px] text-muted-foreground">{item.skuCode}</span>
      <span className="truncate font-medium text-foreground">{item.name}</span>
      <span className="truncate font-mono text-[11px] capitalize text-muted-foreground">{item.category}</span>
      <div className="flex items-center justify-end gap-1.5 font-mono">
        <span className="font-semibold text-foreground">{formatPriceUsd(item.priceCents)}</span>
        {item.deltaCents !== 0 ? (
          <span
            className={`text-[10px] ${
              isPriceUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {isPriceUp ? '+' : ''}
            {(item.deltaCents / 100).toFixed(2)}
          </span>
        ) : null}
      </div>
      <span className="text-right font-mono text-[11px] text-foreground">{item.stock}</span>
      <div className="flex justify-end">
        <span
          className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] ${getStockBadgeClass(item.stockStatus)}`}
        >
          {stockLabels[item.stockStatus]}
        </span>
      </div>
    </div>
  )
}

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

      // Naive mode: bypass ring buffer + rAF coalescing and force full React array reconciliation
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
      {/* Performance HUD */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border/80 bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
            <span>{t('hudFps')}</span>
            <Gauge aria-hidden="true" className="h-3.5 w-3.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-foreground">{liveFps}</span>
            <span className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] ${getFpsBadgeClass(liveFps)}`}>
              {liveFps >= 50 ? '60 FPS' : liveFps >= 30 ? 'Degraded' : 'Jank'}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
            <span>{t('hudDomNodes')}</span>
            <Layers aria-hidden="true" className="h-3.5 w-3.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 font-mono">
            <span className="text-2xl font-bold text-foreground">{renderedDomCount.toLocaleString()}</span>
            <span className="text-xs text-muted-foreground">/ {items.length.toLocaleString()}</span>
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
            <span>{t('hudWorkerTime')}</span>
            <Cpu aria-hidden="true" className="h-3.5 w-3.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono">
            <span className="text-lg font-bold text-foreground">
              {generateMs}ms / {filterMs}ms
            </span>
            <span className="text-[10px] text-emerald-600 dark:text-emerald-400">
              {workerActive ? t('hudMainThreadZero') : 'Sync'}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
            <span>{t('hudStream')}</span>
            <Activity aria-hidden="true" className="h-3.5 w-3.5" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono">
            <span className="text-lg font-bold text-foreground">
              {isStreaming ? `${eventsPerSecActual.toLocaleString()}/s` : 'Idle'}
            </span>
            {isStreaming && renderMode === 'optimized' ? (
              <span className="text-[10px] text-muted-foreground">
                {t('hudCoalesced', { count: coalescedPerSec.toLocaleString() })}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="space-y-3 rounded-xl border border-border/80 bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Render Mode Switch */}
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

          {/* Stream Trigger */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-md border border-border/80 bg-surface-subtle/60 p-0.5">
              {STREAM_RATE_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setStreamRate(rate)}
                  className={`rounded-sm px-2 py-1 font-mono text-[11px] transition-colors ${
                    streamRate === rate
                      ? 'bg-card font-semibold text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {(rate / 1000).toFixed(0)}k/s
                </button>
              ))}
            </div>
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
        <div className="grid gap-2.5 border-t border-border/60 pt-3 sm:grid-cols-2 lg:grid-cols-[auto_minmax(0,1.4fr)_auto_auto_auto]">
          <div className="flex items-center gap-1 rounded-md border border-border/80 bg-surface-subtle/60 p-0.5">
            {CATALOG_SIZE_OPTIONS.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => setCatalogSize(size)}
                className={`rounded-sm px-2 py-1 font-mono text-[11px] transition-colors ${
                  catalogSize === size
                    ? 'bg-card font-semibold text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {(size / 1000).toFixed(0)}k SKU
              </button>
            ))}
          </div>

          <label className="relative flex items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('searchPlaceholder')}
              className="h-8 w-full rounded-md border border-border/80 bg-background pl-8 pr-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-brand-accent focus:outline-none"
            />
          </label>

          <select
            aria-label={t('categoryLabel')}
            value={category}
            onChange={(event) => setCategory(event.target.value as SkuCategory | 'all')}
            className="h-8 rounded-md border border-border/80 bg-background px-2.5 text-xs text-foreground focus:border-brand-accent focus:outline-none"
          >
            <option value="all">{t('allCategories')}</option>
            {SKU_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label={t('stockLabel')}
            value={stockStatus}
            onChange={(event) => setStockStatus(event.target.value as SkuStockStatus | 'all')}
            className="h-8 rounded-md border border-border/80 bg-background px-2.5 text-xs text-foreground focus:border-brand-accent focus:outline-none"
          >
            <option value="all">{t('allStock')}</option>
            {SKU_STOCK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {stockLabels[status]}
              </option>
            ))}
          </select>

          <select
            aria-label={t('sortLabel')}
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SkuSortBy)}
            className="h-8 rounded-md border border-border/80 bg-background px-2.5 text-xs text-foreground focus:border-brand-accent focus:outline-none"
          >
            <option value="id">{t('sortById')}</option>
            <option value="price_asc">{t('sortPriceAsc')}</option>
            <option value="price_desc">{t('sortPriceDesc')}</option>
            <option value="stock_asc">{t('sortStockAsc')}</option>
          </select>
        </div>

        {renderMode === 'naive' ? (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{t('naiveWarning', { cap: NAIVE_DOM_CAP.toLocaleString() })}</span>
          </div>
        ) : null}
      </div>

      {/* Storefront Table */}
      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="flex items-center justify-between border-b border-border/70 bg-surface-subtle/60 px-3 py-2 text-[11px] font-mono text-muted-foreground">
          <span>
            {t('showingCount', {
              filtered: items.length.toLocaleString(),
              total: totalCount.toLocaleString(),
            })}
          </span>
          <Badge variant="outline" className="font-mono text-[10px]">
            {isComputing
              ? t('computing')
              : renderMode === 'optimized'
                ? '@tanstack/react-virtual + Worker + rAF'
                : `Unvirtualized DOM (${NAIVE_DOM_CAP.toLocaleString()} cap)`}
          </Badge>
        </div>

        <div className="grid grid-cols-[6.5rem_minmax(0,1.4fr)_6.5rem_7rem_6.5rem_6.5rem] gap-2 border-b border-border/80 bg-surface-subtle/40 px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          <span>SKU</span>
          <span>{t('colProduct')}</span>
          <span>{t('colCategory')}</span>
          <span className="text-right">{t('colPrice')}</span>
          <span className="text-right">{t('colStock')}</span>
          <span className="text-right">{t('colStatus')}</span>
        </div>

        {items.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-xs text-muted-foreground">
            {t('emptyFiltered')}
          </div>
        ) : renderMode === 'optimized' ? (
          <div ref={scrollContainerRef} className="h-[28rem] overflow-y-auto">
            <div
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
                width: '100%',
                position: 'relative',
              }}
            >
              {virtualRows.map((virtualRow) => {
                const item = items[virtualRow.index]
                if (!item) return null
                return (
                  <div
                    key={item.id}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                  >
                    <SkuRowContent item={item} currentTick={frameTick} stockLabels={stockLabels} />
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="h-[28rem] overflow-y-auto">
            {naiveSlice.map((item) => (
              <div key={item.id} style={{ height: `${ROW_HEIGHT_PX}px` }}>
                <SkuRowContent item={item} currentTick={frameTick} stockLabels={stockLabels} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
