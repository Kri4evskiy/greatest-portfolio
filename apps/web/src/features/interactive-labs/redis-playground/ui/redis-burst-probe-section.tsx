'use client'

import { API_ENDPOINTS, RedisProbeResponseSchema } from '@repo/shared-schemas'
import { Badge, Button } from '@repo/ui'
import { Loader2, Play, Zap } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { ApiClientError, apiClient } from '@/shared/lib/api-client'

interface BurstAttempt {
  readonly index: number
  readonly httpStatus: number
  readonly outcome: 'MISS' | 'HIT' | 'RATE_LIMITED' | 'ERROR'
  readonly durationMs: number
  readonly serverTiming: string
}

const BURST_REQUEST_COUNT = 10

export function RedisBurstProbeSection() {
  const t = useTranslations('EngineeringLab.redis')
  const [burstRuns, setBurstRuns] = useState<BurstAttempt[]>([])
  const [isBurstRunning, setIsBurstRunning] = useState(false)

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

  const missCount = burstRuns.filter((r) => r.outcome === 'MISS').length
  const hitCount = burstRuns.filter((r) => r.outcome === 'HIT').length
  const throttledCount = burstRuns.filter((r) => r.outcome === 'RATE_LIMITED').length

  return (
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
  )
}
