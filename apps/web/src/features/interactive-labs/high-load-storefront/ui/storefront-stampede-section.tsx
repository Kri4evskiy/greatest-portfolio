'use client'

import { API_ENDPOINTS, type StorefrontStampedeResponse, StorefrontStampedeResponseSchema } from '@repo/shared-schemas'
import { Badge, Button, ToggleGroup, ToggleGroupItem } from '@repo/ui'
import { Loader2, Play, Server, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { ApiClientError, apiClient } from '@/shared/lib/api-client'

const CONCURRENT_OPTIONS = [10, 25, 50] as const
const ORIGIN_LATENCY_OPTIONS = [15, 20, 30] as const
const DEFAULT_SKU_CODE = 'SKU-00001'

interface LastStampedeConfig {
  readonly concurrentRequests: number
  readonly originLatencyMs: number
}

export function StorefrontStampedeSection() {
  const t = useTranslations('EngineeringLab.storefront')

  const [concurrentRequests, setConcurrentRequests] = useState<number>(50)
  const [originLatencyMs, setOriginLatencyMs] = useState<number>(20)
  const [result, setResult] = useState<StorefrontStampedeResponse | null>(null)
  const [lastRunConfig, setLastRunConfig] = useState<LastStampedeConfig | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [isRunning, setIsRunning] = useState(false)

  const isConfigDirty =
    lastRunConfig !== null &&
    (lastRunConfig.concurrentRequests !== concurrentRequests || lastRunConfig.originLatencyMs !== originLatencyMs)

  const handleRunProbe = async () => {
    setIsRunning(true)
    setErrorMsg(null)
    try {
      const data = await apiClient.post(API_ENDPOINTS.labStorefrontStampedeProbe, StorefrontStampedeResponseSchema, {
        concurrentRequests,
        originLatencyMs,
        skuCode: DEFAULT_SKU_CODE,
      })
      setResult(data)
      setLastRunConfig({ concurrentRequests, originLatencyMs })
    } catch (err) {
      const status = err instanceof ApiClientError ? err.status : undefined
      setErrorMsg(status === 429 ? t('stampedeRateLimited') : t('stampedeError'))
    } finally {
      setIsRunning(false)
    }
  }

  const sfPressurePercent = result
    ? Math.max(2, Math.round((result.singleFlight.originCalls / result.concurrentRequests) * 100))
    : 2

  return (
    <section data-testid="storefront-stampede-section" className="space-y-4 border-t border-border/60 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-brand-accent">
            02 / CACHE STAMPEDE VS SINGLE-FLIGHT
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <Server aria-hidden="true" className="h-4 w-4 text-brand-accent" />
              <span>{t('stampedeTitle')}</span>
            </h2>
            <Badge variant="outline" size="sm" className="font-mono">
              {t('stampedeFreeTierBadge')}
            </Badge>
          </div>
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">{t('stampedeDescription')}</p>
        </div>

        <Button
          type="button"
          variant="accent"
          size="sm"
          disabled={isRunning}
          onClick={handleRunProbe}
          className="h-8 gap-1.5 font-mono text-xs"
        >
          {isRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
          <span>{isRunning ? t('stampedeRunning') : t('stampedeCta')}</span>
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border/60 bg-surface-subtle/40 px-4 py-3 font-mono text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-muted-foreground">{t('stampedeConcurrencyLabel')}:</span>
          <ToggleGroup
            type="single"
            size="xs"
            value={String(concurrentRequests)}
            onValueChange={(nextValue) => {
              if (!nextValue) return
              const parsed = Number(nextValue)
              if (Number.isFinite(parsed)) setConcurrentRequests(parsed)
            }}
            aria-label={t('stampedeConcurrencyLabel')}
          >
            {CONCURRENT_OPTIONS.map((count) => (
              <ToggleGroupItem
                key={count}
                value={String(count)}
                className="font-mono data-[state=on]:text-brand-accent"
              >
                {count} req
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-muted-foreground">{t('stampedeOriginLatencyLabel')}:</span>
          <ToggleGroup
            type="single"
            size="xs"
            value={String(originLatencyMs)}
            onValueChange={(nextValue) => {
              if (!nextValue) return
              const parsed = Number(nextValue)
              if (Number.isFinite(parsed)) setOriginLatencyMs(parsed)
            }}
            aria-label={t('stampedeOriginLatencyLabel')}
          >
            {ORIGIN_LATENCY_OPTIONS.map((ms) => (
              <ToggleGroupItem key={ms} value={String(ms)} className="font-mono data-[state=on]:text-brand-accent">
                {ms} ms
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        {isConfigDirty ? (
          <Badge variant="warning" size="sm" className="font-mono">
            {t('stampedeConfigChanged')}
          </Badge>
        ) : null}
      </div>

      {errorMsg ? (
        <div className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 font-mono text-xs text-warning">
          <ShieldAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {result ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <Badge variant="success" size="sm" className="font-mono">
              {t('stampedeLoadReduction', { factor: result.dbLoadReductionFactor })}
            </Badge>
            <Badge variant="info" size="sm" className="font-mono">
              {t('stampedeP95Speedup', { factor: result.p95SpeedupFactor })}
            </Badge>
            <Badge variant="outline" size="sm" className="font-mono">
              pool max = {result.dbPoolSize}
            </Badge>
            <Badge variant="outline" size="sm" className="font-mono">
              {result.backend}
            </Badge>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {/* Arm 1: Naive Cache Stampede */}
            <div className="space-y-3 rounded-lg border border-border/70 border-l-2 border-l-warning bg-surface-subtle/45 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
                  <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5 text-warning" />
                  <span>{t('stampedeNaiveTitle')}</span>
                </p>
                <Badge variant="warning" size="sm" className="font-mono tabular-nums">
                  {result.naive.originCalls} / {result.concurrentRequests} DB hits
                </Badge>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div className="h-full w-full bg-warning/80 transition-all" />
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">p50 / p95</p>
                  <p className="font-semibold text-foreground">
                    {result.naive.p50LatencyMs} / {result.naive.p95LatencyMs} ms
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {t('stampedeTotalDuration')}
                  </p>
                  <p className="font-semibold text-foreground">{result.naive.totalDurationMs} ms</p>
                </div>
              </div>
            </div>

            {/* Arm 2: Single-Flight Promise Coalescing */}
            <div className="space-y-3 rounded-lg border border-border/70 border-l-2 border-l-success bg-surface-subtle/45 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
                  <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-success" />
                  <span>{t('stampedeSingleFlightTitle')}</span>
                </p>
                <Badge variant="success" size="sm" className="font-mono tabular-nums">
                  {result.singleFlight.originCalls} / {result.concurrentRequests} DB hit
                </Badge>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
                <div className="h-full bg-success transition-all" style={{ width: `${sfPressurePercent}%` }} />
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">p50 / p95</p>
                  <p className="font-semibold text-foreground">
                    {result.singleFlight.p50LatencyMs} / {result.singleFlight.p95LatencyMs} ms
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{t('stampedeCoalesced')}</p>
                  <p className="font-semibold text-success">{result.singleFlight.coalescedCallers}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {t('stampedeTotalDuration')}
                  </p>
                  <p className="font-semibold text-foreground">{result.singleFlight.totalDurationMs} ms</p>
                </div>
              </div>
            </div>
          </div>

          <p className="font-mono text-[10px] text-muted-foreground">Server-Timing: {result.serverTiming}</p>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-lg border border-border/60 border-l-2 border-l-brand-accent/50 bg-surface-subtle/35 px-4 py-3.5 font-mono text-xs text-muted-foreground">
          <span aria-hidden="true" className="select-none text-brand-accent">
            ›
          </span>
          <span>{t('stampedeEmptyHint')}</span>
        </div>
      )}
    </section>
  )
}
