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
    <section className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-brand-accent">
            01 / CACHE-ASIDE &amp; 429 BURST
          </p>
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
            <Badge variant="warning" size="sm" className="font-mono text-[10px] tabular-nums">
              MISS: {missCount}
            </Badge>
            <Badge variant="success" size="sm" className="font-mono text-[10px] tabular-nums">
              HIT: {hitCount}
            </Badge>
            <Badge
              variant={throttledCount > 0 ? 'destructive' : 'outline'}
              size="sm"
              className="font-mono text-[10px] tabular-nums"
            >
              429: {throttledCount}
            </Badge>
          </div>

          <div className="overflow-x-auto border-y border-border/60">
            <table className="w-full text-left font-mono text-xs">
              <thead className="border-b border-border/70 bg-surface-subtle/40 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                <tr>
                  <th className="w-px whitespace-nowrap px-3 py-2 font-medium">#</th>
                  <th className="w-px whitespace-nowrap px-3 py-2 font-medium">HTTP</th>
                  <th className="w-px whitespace-nowrap px-3 py-2 font-medium">{t('colOutcome')}</th>
                  <th className="w-px whitespace-nowrap px-3 py-2 font-medium">{t('colLatency')}</th>
                  <th className="w-full px-3 py-2 font-medium">Server-Timing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {burstRuns.map((row) => (
                  <tr key={row.index} className="bg-background transition-colors hover:bg-surface-subtle/50">
                    <td className="w-px whitespace-nowrap px-3 py-1.5 tabular-nums text-muted-foreground">
                      #{row.index}
                    </td>
                    <td className="w-px whitespace-nowrap px-3 py-1.5 font-semibold tabular-nums">{row.httpStatus}</td>
                    <td className="w-px whitespace-nowrap px-3 py-1.5">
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
                    <td className="w-px whitespace-nowrap px-3 py-1.5 tabular-nums">{row.durationMs.toFixed(2)} ms</td>
                    <td className="w-full min-w-0 px-3 py-1.5 text-[11px] text-muted-foreground">{row.serverTiming}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-lg border border-border/60 border-l-2 border-l-brand-accent/50 bg-surface-subtle/35 px-4 py-3.5 font-mono text-xs text-muted-foreground">
          <span aria-hidden="true" className="select-none text-brand-accent">
            ›
          </span>
          <span>{t('burstEmptyHint')}</span>
        </div>
      )}
    </section>
  )
}
