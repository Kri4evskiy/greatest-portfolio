'use client'

import {
  API_ENDPOINTS,
  type RedisBatchBenchmarkResponse,
  RedisBatchBenchmarkResponseSchema,
} from '@repo/shared-schemas'
import { Badge, Button, ToggleGroup, ToggleGroupItem } from '@repo/ui'
import { Activity, Gauge, Loader2, ShieldAlert } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { ApiClientError, apiClient } from '@/shared/lib/api-client'

const BENCHMARK_CHUNK_SIZE = 250
const BENCHMARK_REFILL_PER_CHUNK = 150
const EVENT_COUNT_OPTIONS = [1_000, 2_500, 5_000] as const
const BUCKET_CAPACITY_OPTIONS = [500, 1_500, 3_000] as const

interface LastBatchConfig {
  readonly eventCount: number
  readonly bucketCapacity: number
}

function estimateTokenBucket(eventCount: number, bucketCapacity: number) {
  const chunks = Math.ceil(eventCount / BENCHMARK_CHUNK_SIZE)
  let tokens = bucketCapacity
  let accepted = 0
  for (let i = 0; i < chunks; i += 1) {
    const chunkSize = Math.min(BENCHMARK_CHUNK_SIZE, eventCount - i * BENCHMARK_CHUNK_SIZE)
    if (i > 0) {
      tokens = Math.min(bucketCapacity, tokens + BENCHMARK_REFILL_PER_CHUNK)
    }
    const take = Math.min(chunkSize, tokens)
    tokens -= take
    accepted += take
  }
  return { chunks, accepted, throttled: eventCount - accepted }
}

export function RedisBatchBenchmarkSection() {
  const t = useTranslations('EngineeringLab.redis')

  const [eventCount, setEventCount] = useState<number>(5_000)
  const [bucketCapacity, setBucketCapacity] = useState<number>(1_500)
  const [batchResult, setBatchResult] = useState<RedisBatchBenchmarkResponse | null>(null)
  const [lastRunConfig, setLastRunConfig] = useState<LastBatchConfig | null>(null)
  const [batchError, setBatchError] = useState<string | null>(null)
  const [isBatchRunning, setIsBatchRunning] = useState(false)

  const preview = estimateTokenBucket(eventCount, bucketCapacity)
  const isConfigDirty =
    lastRunConfig !== null &&
    (lastRunConfig.eventCount !== eventCount || lastRunConfig.bucketCapacity !== bucketCapacity)

  const handleRunBatchBenchmark = async () => {
    setIsBatchRunning(true)
    setBatchError(null)
    try {
      const data = await apiClient.post(API_ENDPOINTS.labRedisBatchBenchmark, RedisBatchBenchmarkResponseSchema, {
        eventCount,
        bucketCapacity,
        refillPerChunk: BENCHMARK_REFILL_PER_CHUNK,
      })
      setBatchResult(data)
      setLastRunConfig({ eventCount, bucketCapacity })
    } catch (err) {
      const status = err instanceof ApiClientError ? err.status : undefined
      setBatchError(status === 429 ? t('batchRateLimited') : t('batchError'))
    } finally {
      setIsBatchRunning(false)
    }
  }

  return (
    <section className="space-y-4 border-t border-border/60 pt-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-brand-accent">
            02 / TOKEN BUCKET BENCHMARK
          </p>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Gauge aria-hidden="true" className="h-4 w-4 text-brand-accent" />
            <span>{t('batchTitle')}</span>
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">{t('batchDescription')}</p>
        </div>
        <Button
          type="button"
          variant="accent"
          size="sm"
          disabled={isBatchRunning}
          onClick={handleRunBatchBenchmark}
          className="h-8 gap-1.5 font-mono text-xs"
        >
          {isBatchRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
          <span>{isBatchRunning ? t('running') : t('batchCta')}</span>
        </Button>
      </div>

      {/* Unified Calm Control Strip */}
      <div className="space-y-3 rounded-lg border border-border/60 bg-surface-subtle/40 px-4 py-3 font-mono text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted-foreground">{t('eventsLabel')}:</span>
            <ToggleGroup
              type="single"
              size="xs"
              value={String(eventCount)}
              onValueChange={(nextValue) => {
                if (!nextValue) return
                const parsed = Number(nextValue)
                if (Number.isFinite(parsed)) setEventCount(parsed)
              }}
              aria-label={t('eventsLabel')}
            >
              {EVENT_COUNT_OPTIONS.map((count) => (
                <ToggleGroupItem
                  key={count}
                  value={String(count)}
                  className="font-mono data-[state=on]:text-brand-accent"
                >
                  {count.toLocaleString('en-US')}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted-foreground">{t('bucketLabel')}:</span>
            <ToggleGroup
              type="single"
              size="xs"
              value={String(bucketCapacity)}
              onValueChange={(nextValue) => {
                if (!nextValue) return
                const parsed = Number(nextValue)
                if (Number.isFinite(parsed)) setBucketCapacity(parsed)
              }}
              aria-label={t('bucketLabel')}
            >
              {BUCKET_CAPACITY_OPTIONS.map((cap) => (
                <ToggleGroupItem key={cap} value={String(cap)} className="font-mono data-[state=on]:text-brand-accent">
                  {cap.toLocaleString('en-US')}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        {/* Instant live configuration preview so changing Events / Bucket cap gives immediate feedback */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2.5 text-[11px] tabular-nums text-muted-foreground">
          <span>
            {t('batchPreview', {
              events: eventCount.toLocaleString('en-US'),
              chunks: preview.chunks,
              bucket: bucketCapacity.toLocaleString('en-US'),
              accepted: preview.accepted.toLocaleString('en-US'),
              throttled: preview.throttled.toLocaleString('en-US'),
            })}
          </span>
          {isConfigDirty ? (
            <Badge variant="warning" size="sm" className="font-mono text-[10px]">
              {t('configChangedHint')}
            </Badge>
          ) : null}
        </div>
      </div>

      {batchError ? (
        <div className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 font-mono text-xs text-warning">
          <ShieldAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span>{batchError}</span>
        </div>
      ) : null}

      {batchResult ? (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-muted-foreground">
              <span>
                {t('metricBackpressure')}: {Math.round((batchResult.acceptedCount / batchResult.eventCount) * 100)}%{' '}
                {t('acceptedLabel')}
              </span>
              <span>
                {batchResult.acceptedCount.toLocaleString('en-US')} / {batchResult.eventCount.toLocaleString('en-US')}
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                className="bg-success transition-all"
                style={{ width: `${(batchResult.acceptedCount / batchResult.eventCount) * 100}%` }}
              />
              <div
                className="bg-warning/80 transition-all"
                style={{ width: `${(batchResult.throttledCount / batchResult.eventCount) * 100}%` }}
              />
            </div>
          </div>

          <div className="grid gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-surface-subtle/35 px-3.5 py-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {t('metricThroughput')}
              </p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">
                {batchResult.eventsPerSec.toLocaleString('en-US')}/s
              </p>
              <p className="font-mono text-[10px] tabular-nums text-muted-foreground">
                {batchResult.totalDurationMs} ms total
              </p>
            </div>

            <div className="bg-surface-subtle/35 px-3.5 py-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {t('metricBackpressure')}
              </p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">
                {batchResult.acceptedCount.toLocaleString('en-US')} /{' '}
                {batchResult.throttledCount.toLocaleString('en-US')}
              </p>
              <p className="font-mono text-[10px] text-muted-foreground">{t('acceptedVsThrottled')}</p>
            </div>

            <div className="bg-surface-subtle/35 px-3.5 py-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {t('metricChunkLatency')}
              </p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">
                {batchResult.p50ChunkMs} / {batchResult.p95ChunkMs} ms
              </p>
              <p className="font-mono text-[10px] text-muted-foreground">p50 / p95 (250 events/chunk)</p>
            </div>

            <div className="bg-surface-subtle/35 px-3.5 py-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {t('metricRamDelta')}
              </p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-foreground">
                {batchResult.ramDeltaMb >= 0 ? `+${batchResult.ramDeltaMb}` : batchResult.ramDeltaMb} MB
              </p>
              <p className="font-mono text-[10px] text-muted-foreground">V8 heap delta · {batchResult.backend}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-lg border border-border/60 border-l-2 border-l-brand-accent/50 bg-surface-subtle/35 px-4 py-3.5 font-mono text-xs text-muted-foreground">
          <span aria-hidden="true" className="select-none text-brand-accent">
            ›
          </span>
          <span>{t('batchEmptyHint')}</span>
        </div>
      )}
    </section>
  )
}
