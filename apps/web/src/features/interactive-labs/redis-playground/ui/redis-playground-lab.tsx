'use client'

import { Button } from '@repo/ui'
import { ArrowRight, Cpu, Database } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useSystemCapabilities } from '@/shared/api/use-system-capabilities'
import { Link } from '@/shared/i18n/navigation'
import { buildLabPath } from '@/shared/routes/app-routes'
import { RedisBatchBenchmarkSection } from './redis-batch-benchmark-section'
import { RedisBurstProbeSection } from './redis-burst-probe-section'

export function RedisPlaygroundLab() {
  const t = useTranslations('EngineeringLab.redis')
  const { data: capabilities } = useSystemCapabilities()

  const isRedisLive = capabilities?.integrations.redisCache === true || capabilities?.rateLimiter === 'redis'

  return (
    <div data-testid="redis-playground-root" className="space-y-8">
      {/* Live Capability Strip */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 border-l-2 bg-surface-subtle/40 px-3.5 py-2.5 text-xs ${
          isRedisLive ? 'border-l-success' : 'border-l-warning'
        }`}
      >
        <div className="flex items-center gap-2 font-mono">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${isRedisLive ? 'bg-success' : 'bg-warning'}`}
          />
          <Database aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className={`font-medium ${isRedisLive ? 'text-foreground' : 'text-warning'}`}>
            {isRedisLive ? t('backendRedisLive') : t('backendFallback')}
          </span>
        </div>
        <span className="font-mono text-[11px] text-muted-foreground">{t('freeTierNote')}</span>
      </div>

      <RedisBurstProbeSection />
      <RedisBatchBenchmarkSection />

      {/* Mutual Cross-Link to Client-Side High-Load Companion Lab */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-5">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-foreground">
            <Cpu aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
            <span>{t('companionTitle')}</span>
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">{t('companionBody')}</p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href={buildLabPath('high-load-storefront')}>
            <span>{t('companionCta')}</span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  )
}
