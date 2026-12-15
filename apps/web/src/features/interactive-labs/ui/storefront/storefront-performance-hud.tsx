'use client'

import { Activity, Cpu, Gauge, Layers } from 'lucide-react'
import { useTranslations } from 'next-intl'

interface StorefrontPerformanceHudProps {
  readonly liveFps: number
  readonly renderedDomCount: number
  readonly filteredCount: number
  readonly generateMs: number
  readonly filterMs: number
  readonly workerActive: boolean
  readonly isStreaming: boolean
  readonly renderMode: 'optimized' | 'naive'
  readonly eventsPerSecActual: number
  readonly coalescedPerSec: number
}

function getFpsBadgeClass(fps: number): string {
  if (fps >= 50) return 'border-success/40 bg-success/10 text-success'
  if (fps >= 30) return 'border-warning/40 bg-warning/10 text-warning'
  return 'border-destructive/40 bg-destructive/10 text-destructive'
}

export function StorefrontPerformanceHud({
  liveFps,
  renderedDomCount,
  filteredCount,
  generateMs,
  filterMs,
  workerActive,
  isStreaming,
  renderMode,
  eventsPerSecActual,
  coalescedPerSec,
}: StorefrontPerformanceHudProps) {
  const t = useTranslations('EngineeringLab.storefront')

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="rounded-xl border border-border/80 bg-card p-3.5">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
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
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          <span>{t('hudDomNodes')}</span>
          <Layers aria-hidden="true" className="h-3.5 w-3.5" />
        </div>
        <div className="mt-2 flex items-baseline gap-1.5 font-mono">
          <span className="text-2xl font-bold text-foreground">{renderedDomCount.toLocaleString()}</span>
          <span className="text-xs text-muted-foreground">/ {filteredCount.toLocaleString()}</span>
        </div>
      </div>

      <div className="rounded-xl border border-border/80 bg-card p-3.5">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          <span>{t('hudWorkerTime')}</span>
          <Cpu aria-hidden="true" className="h-3.5 w-3.5" />
        </div>
        <div className="mt-2 flex items-baseline gap-2 font-mono">
          <span className="text-lg font-bold text-foreground">
            {generateMs}ms / {filterMs}ms
          </span>
          <span className="text-[10px] text-success">{workerActive ? t('hudMainThreadZero') : 'Sync'}</span>
        </div>
      </div>

      <div className="rounded-xl border border-border/80 bg-card p-3.5">
        <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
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
  )
}
