'use client'

import {
  API_ENDPOINTS,
  type RwaMarketPair,
  type RwaMetricsResponse,
  RwaMetricsResponseSchema,
  type RwaRange,
} from '@repo/shared-schemas'
import {
  Badge,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  ToggleGroup,
  ToggleGroupItem,
} from '@repo/ui'
import { Activity, RefreshCw, RotateCcw, ShieldCheck, TrendingUp, Zap } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useState } from 'react'
import { ApiClientError, apiClient } from '@/shared/lib/api-client'
import { formatUsdCompact, formatUsdPrice } from '../lib/rwa-format'
import { RwaD3Chart } from './rwa-d3-chart'

const RWA_PAIRS: readonly { readonly value: RwaMarketPair; readonly label: string }[] = [
  { value: 'PAXGUSDT', label: 'PAXG / USDT (Paxos Gold RWA)' },
  { value: 'ONDOUSDT', label: 'ONDO / USDT (Ondo Finance RWA)' },
  { value: 'ETHUSDT', label: 'ETH / USDT (Ethereum L1)' },
  { value: 'BTCUSDT', label: 'BTC / USDT (Bitcoin)' },
]

const RWA_RANGES: readonly RwaRange[] = ['30d', '90d', '180d']
const SKELETON_BAR_HEIGHTS = [
  '28%',
  '46%',
  '34%',
  '62%',
  '40%',
  '72%',
  '54%',
  '38%',
  '66%',
  '48%',
  '82%',
  '58%',
  '44%',
  '70%',
  '52%',
  '76%',
] as const

function RwaChartSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading market chart"
      className="rounded-xl border border-border/75 bg-surface-subtle/45 p-4 sm:p-5"
    >
      {/* Header Row */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>
        <Skeleton className="h-7 w-44 shrink-0" />
      </div>

      {/* Live Hover Strip */}
      <div className="mb-2 flex min-h-6 items-center">
        <Skeleton className="h-3.5 w-60" />
      </div>

      {/* Focus Chart Area (310px exact match) */}
      <div className="w-full space-y-2">
        <div className="relative flex h-[310px] w-full flex-col justify-between overflow-hidden rounded-md px-2 py-4">
          <div className="pointer-events-none flex flex-1 flex-col justify-between">
            <div className="border-b border-dashed border-border/45" />
            <div className="border-b border-dashed border-border/45" />
            <div className="border-b border-dashed border-border/45" />
            <div className="border-b border-dashed border-border/45" />
          </div>
          <div className="flex h-24 items-end gap-1.5 pt-2">
            {SKELETON_BAR_HEIGHTS.map((height, idx) => (
              <Skeleton key={`rwa-bar-${String(idx)}`} className="flex-1 rounded-xs" style={{ height }} />
            ))}
          </div>
        </div>

        {/* Brush Mini-Chart Footer (62px exact match) */}
        <div className="border-t border-border/50 pt-1">
          <Skeleton className="mb-1 h-3 w-48" />
          <Skeleton className="h-[62px] w-full rounded-md" />
        </div>
      </div>
    </div>
  )
}

export function RwaOnchainExplorerLab() {
  const t = useTranslations('EngineeringLab.rwa')

  const [pair, setPair] = useState<RwaMarketPair>('PAXGUSDT')
  const [range, setRange] = useState<RwaRange>('90d')
  const [metrics, setMetrics] = useState<RwaMetricsResponse | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [brushDomain, setBrushDomain] = useState<[number, number] | null>(null)

  const fetchMetrics = useCallback(
    async (targetPair: RwaMarketPair, targetRange: RwaRange, bypassCache = false) => {
      setIsLoading(true)
      setErrorMessage(null)
      try {
        const data = await apiClient.get(API_ENDPOINTS.labRwaMetrics, RwaMetricsResponseSchema, {
          params: {
            pair: targetPair,
            range: targetRange,
            ...(bypassCache ? { bypassCache: 'true' } : {}),
          },
        })
        setMetrics(data)
        setBrushDomain(null)
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 429) {
          setErrorMessage(t('rateLimited'))
        } else {
          setErrorMessage(t('fetchError'))
        }
      } finally {
        setIsLoading(false)
      }
    },
    [t],
  )

  useEffect(() => {
    void fetchMetrics(pair, range, false)
  }, [pair, range, fetchMetrics])

  return (
    <div data-testid="rwa-onchain-explorer-lab" className="space-y-5">
      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/60 bg-surface-subtle/40 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-64">
            <Select value={pair} onValueChange={(nextValue) => setPair(nextValue as RwaMarketPair)}>
              <SelectTrigger size="sm" aria-label={t('pairLabel')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RWA_PAIRS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <ToggleGroup
            type="single"
            size="xs"
            value={range}
            onValueChange={(nextValue) => {
              if (nextValue === '30d' || nextValue === '90d' || nextValue === '180d') {
                setRange(nextValue)
              }
            }}
            aria-label={t('rangeLabel')}
          >
            {RWA_RANGES.map((r) => (
              <ToggleGroupItem key={r} value={r} className="font-mono data-[state=on]:text-brand-accent">
                {r}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isLoading}
            onClick={() => void fetchMetrics(pair, range, false)}
          >
            <RefreshCw aria-hidden="true" className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            {t('refresh')}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="accent"
            disabled={isLoading}
            onClick={() => void fetchMetrics(pair, range, true)}
          >
            <Zap aria-hidden="true" className="h-3.5 w-3.5" />
            {t('forceLive')}
          </Button>

          {brushDomain ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => setBrushDomain(null)}>
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              {t('resetZoom')}
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {metrics ? (
            <>
              <Badge
                variant={metrics.source === 'binance-live' ? 'secondary' : 'outline'}
                className="font-mono text-[10px]"
              >
                {metrics.source}
              </Badge>
              <Badge
                variant={metrics.circuitState === 'CLOSED' ? 'secondary' : 'outline'}
                className="font-mono text-[10px]"
              >
                CB: {metrics.circuitState}
              </Badge>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{metrics.durationMs}ms</span>
            </>
          ) : null}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-surface-subtle/35 px-3.5 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{t('kpiPrice')}</p>
          {isLoading && !metrics ? (
            <div className="mt-1.5 space-y-1.5">
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-3.5 w-20" />
            </div>
          ) : (
            <>
              <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-foreground">
                {metrics ? formatUsdPrice(metrics.latestPriceUsd) : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{metrics?.assetClass ?? '...'}</p>
            </>
          )}
        </div>

        <div className="bg-surface-subtle/35 px-3.5 py-3">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>{t('kpiChange', { range })}</span>
            <TrendingUp aria-hidden="true" className="h-3.5 w-3.5" />
          </div>
          {isLoading && !metrics ? (
            <div className="mt-1.5 space-y-1.5">
              <Skeleton className="h-7 w-20" />
              <Skeleton className="h-3.5 w-16" />
            </div>
          ) : (
            <>
              <p
                className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
                  metrics && metrics.changePct >= 0 ? 'text-success' : 'text-destructive'
                }`}
              >
                {metrics ? `${metrics.changePct >= 0 ? '+' : ''}${metrics.changePct}%` : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{metrics?.chain ?? '...'}</p>
            </>
          )}
        </div>

        <div className="bg-surface-subtle/35 px-3.5 py-3">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>{t('kpiVolume')}</span>
            <Activity aria-hidden="true" className="h-3.5 w-3.5" />
          </div>
          {isLoading && !metrics ? (
            <div className="mt-1.5 space-y-1.5">
              <Skeleton className="h-7 w-24" />
              <Skeleton className="h-3.5 w-28" />
            </div>
          ) : (
            <>
              <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-foreground">
                {metrics ? formatUsdCompact(metrics.latestVolumeUsd) : '—'}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{t('kpiVolumeHint')}</p>
            </>
          )}
        </div>

        <div className="bg-surface-subtle/35 px-3.5 py-3">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>{t('kpiSafety')}</span>
            <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
          </div>
          <p className="mt-1.5 font-mono text-sm font-semibold text-foreground">{t('kpiSafetyValue')}</p>
          <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
            {t('kpiCacheTtl', { ttl: metrics?.cacheTtlSeconds ?? 60 })}
          </p>
        </div>
      </div>

      {/* Main D3.js Interactive Chart + Volume Histogram + SMA + Brush */}
      {errorMessage ? (
        <div className="flex min-h-[460px] items-center justify-center rounded-xl border border-dashed border-border/75 bg-surface-subtle/45 p-6 text-xs text-destructive">
          {errorMessage}
        </div>
      ) : metrics ? (
        <div className={`transition-opacity ${isLoading ? 'opacity-65' : 'opacity-100'}`}>
          <RwaD3Chart
            chartKey={`${pair}-${range}`}
            title={metrics.pairLabel}
            hint={t('chartHint')}
            brushLabel={t('brushLabel')}
            points={metrics.points}
            brushDomain={brushDomain}
            onBrushDomainChange={setBrushDomain}
          />
        </div>
      ) : (
        <RwaChartSkeleton />
      )}
    </div>
  )
}
