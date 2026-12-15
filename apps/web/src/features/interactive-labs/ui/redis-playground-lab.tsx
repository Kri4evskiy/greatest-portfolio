'use client'

import {
  API_ENDPOINTS,
  type RedisBatchBenchmarkResponse,
  RedisBatchBenchmarkResponseSchema,
  RedisProbeResponseSchema,
} from '@repo/shared-schemas'
import { Badge, Button } from '@repo/ui'
import { Activity, Database, Gauge, Loader2, Play, ShieldAlert, Zap } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useSystemCapabilities } from '@/shared/api/use-system-capabilities'
import { ApiClientError, apiClient } from '@/shared/lib/api-client'

interface BurstAttempt {
  readonly index: number
  readonly httpStatus: number
  readonly outcome: 'MISS' | 'HIT' | 'RATE_LIMITED' | 'ERROR'
  readonly durationMs: number
  readonly serverTiming: string
}

const BURST_REQUEST_COUNT = 10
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

export function RedisPlaygroundLab() {
  const t = useTranslations('EngineeringLab.redis')
  const { data: capabilities } = useSystemCapabilities()

  const [burstRuns, setBurstRuns] = useState<BurstAttempt[]>([])
  const [isBurstRunning, setIsBurstRunning] = useState(false)

  const [eventCount, setEventCount] = useState<number>(5_000)
  const [bucketCapacity, setBucketCapacity] = useState<number>(1_500)
  const [batchResult, setBatchResult] = useState<RedisBatchBenchmarkResponse | null>(null)
  const [lastRunConfig, setLastRunConfig] = useState<LastBatchConfig | null>(null)
  const [batchError, setBatchError] = useState<string | null>(null)
  const [isBatchRunning, setIsBatchRunning] = useState(false)

  const isRedisLive = capabilities?.integrations.redisCache === true || capabilities?.rateLimiter === 'redis'
  const preview = estimateTokenBucket(eventCount, bucketCapacity)
  const isConfigDirty =
    lastRunConfig !== null &&
    (lastRunConfig.eventCount !== eventCount || lastRunConfig.bucketCapacity !== bucketCapacity)

  const handleRunBurst = async () => {
    setIsBurstRunning(true)
    setBurstRuns([])

    const results: BurstAttempt[] = []
    for (let i = 0; i < BURST_REQUEST_COUNT; i += 1) {
      const started = performance.now()
      try {
        const parsed = await apiClient.get(
          API_ENDPOINTS.labRedisProbe,
          RedisProbeResponseSchema,
          i === 0 ? { params: { bypassCache: 'true' } } : undefined,
        )

        results.push({
          index: i + 1,
          httpStatus: 200,
          outcome: parsed.cacheStatus,
          durationMs: parsed.durationMs,
          serverTiming: parsed.serverTiming,
        })
      } catch (err) {
        const elapsed = Math.round((performance.now() - started) * 10) / 10
        const status = err instanceof ApiClientError ? err.status : 500
        results.push({
          index: i + 1,
          httpStatus: status,
          outcome: status === 429 ? 'RATE_LIMITED' : 'ERROR',
          durationMs: elapsed,
          serverTiming: status === 429 ? 'throttle;desc="429 Too Many Requests"' : 'error',
        })
      }
      setBurstRuns([...results])
    }

    setIsBurstRunning(false)
  }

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

  const missCount = burstRuns.filter((r) => r.outcome === 'MISS').length
  const hitCount = burstRuns.filter((r) => r.outcome === 'HIT').length
  const throttledCount = burstRuns.filter((r) => r.outcome === 'RATE_LIMITED').length

  return (
    <div data-testid="redis-playground-root" className="space-y-6">
      {/* Live Capability Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-surface-subtle/60 px-4 py-3 text-xs">
        <div className="flex items-center gap-2 font-mono">
          <Database aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
          <span className="font-semibold text-foreground">
            {isRedisLive ? t('backendRedisLive') : t('backendFallback')}
          </span>
        </div>
        <span className="font-mono text-[11px] text-muted-foreground">{t('freeTierNote')}</span>
      </div>

      {/* Section 1: Burst 10 Requests (Cache MISS -> Cache HIT -> 429) */}
      <section className="space-y-4 rounded-xl border border-border/80 bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <Zap aria-hidden="true" className="h-4 w-4 text-brand-accent" />
              <span>{t('burstTitle')}</span>
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">{t('burstDescription')}</p>
          </div>
          <Button
            type="button"
            variant="accent"
            size="sm"
            disabled={isBurstRunning}
            onClick={handleRunBurst}
            className="h-8 gap-1.5 font-mono text-xs"
          >
            {isBurstRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isBurstRunning ? t('running') : t('burstCta')}</span>
          </Button>
        </div>

        {burstRuns.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2 font-mono text-[11px]">
              <Badge variant="outline">MISS: {missCount}</Badge>
              <Badge variant="secondary">HIT: {hitCount}</Badge>
              <Badge variant={throttledCount > 0 ? 'destructive' : 'outline'}>429: {throttledCount}</Badge>
            </div>

            <div className="overflow-x-auto rounded-lg border border-border/70">
              <table className="w-full text-left font-mono text-xs">
                <thead className="border-b border-border/70 bg-surface-subtle/60 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">HTTP</th>
                    <th className="px-3 py-2">{t('colOutcome')}</th>
                    <th className="px-3 py-2">{t('colLatency')}</th>
                    <th className="px-3 py-2">Server-Timing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {burstRuns.map((row) => (
                    <tr key={row.index} className="bg-card">
                      <td className="px-3 py-1.5 text-muted-foreground">#{row.index}</td>
                      <td className="px-3 py-1.5 font-semibold">{row.httpStatus}</td>
                      <td className="px-3 py-1.5">
                        <span
                          className={
                            row.outcome === 'HIT'
                              ? 'text-success'
                              : row.outcome === 'RATE_LIMITED'
                                ? 'text-destructive'
                                : 'text-warning'
                          }
                        >
                          {row.outcome}
                        </span>
                      </td>
                      <td className="px-3 py-1.5">{row.durationMs.toFixed(2)} ms</td>
                      <td className="px-3 py-1.5 text-[11px] text-muted-foreground">{row.serverTiming}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-border/80 bg-surface-subtle/40 px-4 py-6 text-center font-mono text-xs text-muted-foreground">
            {t('burstEmptyHint')}
          </p>
        )}
      </section>

      {/* Section 2: Controlled Batch Throughput Benchmark (up to 5 000 events) */}
      <section className="space-y-4 rounded-xl border border-border/80 bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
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

        <div className="space-y-3 border-y border-border/60 py-3 font-mono text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">{t('eventsLabel')}:</span>
              {EVENT_COUNT_OPTIONS.map((count) => (
                <Button
                  key={count}
                  type="button"
                  size="sm"
                  variant={eventCount === count ? 'secondary' : 'ghost'}
                  onClick={() => setEventCount(count)}
                  className="h-7 px-2 font-mono text-[11px]"
                >
                  {count.toLocaleString('en-US')}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">{t('bucketLabel')}:</span>
              {BUCKET_CAPACITY_OPTIONS.map((cap) => (
                <Button
                  key={cap}
                  type="button"
                  size="sm"
                  variant={bucketCapacity === cap ? 'secondary' : 'ghost'}
                  onClick={() => setBucketCapacity(cap)}
                  className="h-7 px-2 font-mono text-[11px]"
                >
                  {cap.toLocaleString('en-US')}
                </Button>
              ))}
            </div>
          </div>

          {/* Instant live configuration preview so changing Events / Bucket cap gives immediate feedback */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface-subtle/60 px-3 py-2 text-[11px] text-muted-foreground">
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
              <Badge variant="outline" className="border-warning/50 font-mono text-[10px] text-warning">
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
              <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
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

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-border/70 bg-surface-subtle/50 p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {t('metricThroughput')}
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-foreground">
                  {batchResult.eventsPerSec.toLocaleString('en-US')}/s
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{batchResult.totalDurationMs} ms total</p>
              </div>

              <div className="rounded-lg border border-border/70 bg-surface-subtle/50 p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {t('metricBackpressure')}
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-foreground">
                  {batchResult.acceptedCount.toLocaleString('en-US')} /{' '}
                  {batchResult.throttledCount.toLocaleString('en-US')}
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('acceptedVsThrottled')}</p>
              </div>

              <div className="rounded-lg border border-border/70 bg-surface-subtle/50 p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {t('metricChunkLatency')}
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-foreground">
                  {batchResult.p50ChunkMs} / {batchResult.p95ChunkMs} ms
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">p50 / p95 (250 events/chunk)</p>
              </div>

              <div className="rounded-lg border border-border/70 bg-surface-subtle/50 p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {t('metricRamDelta')}
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-foreground">
                  {batchResult.ramDeltaMb >= 0 ? `+${batchResult.ramDeltaMb}` : batchResult.ramDeltaMb} MB
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">V8 heap delta · {batchResult.backend}</p>
              </div>
            </div>
          </div>
        ) : (
          <p className="rounded-lg border border-dashed border-border/80 bg-surface-subtle/40 px-4 py-6 text-center font-mono text-xs text-muted-foreground">
            {t('batchEmptyHint')}
          </p>
        )}
      </section>
    </div>
  )
}
