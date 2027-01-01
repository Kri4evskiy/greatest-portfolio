'use client'

import { Badge } from '@repo/ui'
import { Activity, Cpu, Gauge, Layers } from 'lucide-react'
import { useTranslations } from 'next-intl'

interface StorefrontPerformanceHudProps {
  readonly liveFps: number
  readonly frameTimeP95Ms: number
  readonly renderedDomCount: number
  readonly filteredCount: number
  readonly generateMs: number
  readonly filterMs: number
  readonly roundTripMs: number
  readonly longTaskCount: number
  readonly workerActive: boolean
  readonly isStreaming: boolean
  readonly renderMode: 'optimized' | 'naive'
  readonly eventsPerSecActual: number
  readonly coalescedPerSec: number
  readonly bufferDrops: number
}

function getFpsBadgeVariant(fps: number): 'success' | 'warning' | 'destructive' {
  if (fps >= 50) return 'success'
  if (fps >= 30) return 'warning'
  return 'destructive'
}

function getLongTaskBadgeVariant(count: number): 'success' | 'warning' | 'destructive' {
  if (count === 0) return 'success'
  if (count <= 3) return 'warning'
  return 'destructive'
}

export function StorefrontPerformanceHud({
  liveFps,
  frameTimeP95Ms,
  renderedDomCount,
  filteredCount,
  generateMs,
  filterMs,
  roundTripMs,
  longTaskCount,
  workerActive,
  isStreaming,
  renderMode,
  eventsPerSecActual,
  coalescedPerSec,
  bufferDrops,
}: StorefrontPerformanceHudProps) {
  const t = useTranslations('EngineeringLab.storefront')

  const isOptimizedWorker = workerActive && renderMode === 'optimized'
  const fpsLabel = liveFps >= 50 ? t('fpsSmooth') : liveFps >= 30 ? t('fpsDegraded') : t('fpsJank')

  return (
    <div className="grid gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-2 lg:grid-cols-4">
      <div className="bg-surface-subtle/35 px-3.5 py-3">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          <span>{t('hudFps')}</span>
          <Gauge aria-hidden="true" className="h-3.5 w-3.5" />
        </div>
        <div className="mt-2 flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-2xl font-bold tabular-nums text-foreground">{liveFps}</span>
          <Badge size="sm" variant={getFpsBadgeVariant(liveFps)} className="font-mono">
            {fpsLabel}
          </Badge>
        </div>
        <p className="mt-1 font-mono text-[10px] tabular-nums text-muted-foreground">
          {t('hudFrameP95', { ms: frameTimeP95Ms })}
        </p>
      </div>

      <div className="bg-surface-subtle/35 px-3.5 py-3">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          <span>{t('hudDomNodes')}</span>
          <Layers aria-hidden="true" className="h-3.5 w-3.5" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5 font-mono tabular-nums">
          <span className="text-2xl font-bold text-foreground">{renderedDomCount.toLocaleString()}</span>
          <span className="text-xs text-muted-foreground">/ {filteredCount.toLocaleString()}</span>
        </div>
        <p className="mt-1 font-mono text-[10px] text-muted-foreground">
          {renderMode === 'optimized' ? t('hudDomOptimized') : t('hudDomNaive')}
        </p>
      </div>

      <div className="bg-surface-subtle/35 px-3.5 py-3">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          <span>{t('hudWorkerTime')}</span>
          <Cpu aria-hidden="true" className="h-3.5 w-3.5" />
        </div>
        <div className="mt-2 flex flex-wrap items-baseline gap-2 font-mono tabular-nums">
          <span className="text-lg font-bold text-foreground">
            {generateMs}ms / {filterMs}ms
          </span>
          <Badge size="sm" variant={getLongTaskBadgeVariant(longTaskCount)} className="font-mono tabular-nums">
            {t('hudLongTasks', { count: longTaskCount })}
          </Badge>
        </div>
        <p className="mt-1 font-mono text-[10px] tabular-nums text-muted-foreground">
          {isOptimizedWorker ? t('hudWorkerRtt', { ms: roundTripMs }) : t('hudMainThreadSync')}
        </p>
      </div>

      <div className="bg-surface-subtle/35 px-3.5 py-3">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          <span>{t('hudStream')}</span>
          <Activity aria-hidden="true" className="h-3.5 w-3.5" />
        </div>
        <div className="mt-2 flex flex-wrap items-baseline gap-2 font-mono tabular-nums">
          <span className="text-lg font-bold text-foreground">
            {isStreaming ? `${eventsPerSecActual.toLocaleString()}/s` : 'Idle'}
          </span>
          {isStreaming && renderMode === 'optimized' ? (
            <span className="text-[10px] text-muted-foreground">
              {t('hudCoalesced', { count: coalescedPerSec.toLocaleString() })}
            </span>
          ) : null}
        </div>
        <p
          className={`mt-1 font-mono text-[10px] tabular-nums ${bufferDrops > 0 ? 'text-warning' : 'text-muted-foreground'}`}
        >
          {isStreaming && renderMode === 'optimized'
            ? t('hudDrops', { count: bufferDrops.toLocaleString() })
            : renderMode === 'optimized'
              ? 'Ring Buffer · rAF'
              : 'Direct setState'}
        </p>
      </div>
    </div>
  )
}
