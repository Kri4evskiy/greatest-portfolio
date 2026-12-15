'use client'

import { Database } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useSystemCapabilities } from '@/shared/api/use-system-capabilities'
import { RedisBatchBenchmarkSection } from './redis/redis-batch-benchmark-section'
import { RedisBurstProbeSection } from './redis/redis-burst-probe-section'

export function RedisPlaygroundLab() {
  const t = useTranslations('EngineeringLab.redis')
  const { data: capabilities } = useSystemCapabilities()

  const isRedisLive = capabilities?.integrations.redisCache === true || capabilities?.rateLimiter === 'redis'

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

      <RedisBurstProbeSection />
      <RedisBatchBenchmarkSection />
    </div>
  )
}
