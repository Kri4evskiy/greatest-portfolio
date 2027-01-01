'use client'

import {
  ADMIN_FINOPS_PROVIDERS,
  type AdminFinopsProvider,
  type AdminFinopsTabResponse,
  type AdminFinopsTone,
} from '@repo/shared-schemas'
import { Badge, Button, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui'
import { ArrowUpRight, RefreshCw, Shield } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { Activity, useState } from 'react'
import { useVisitorProfile } from '@/features/auth/queries/use-visitor-profile'
import { useAdminFinopsTab, useRefreshAdminFinopsMutation } from '../queries/use-system-observability'

function getToneClass(tone: AdminFinopsTone | undefined): string {
  switch (tone) {
    case 'success':
      return 'text-success'
    case 'warning':
      return 'text-warning'
    case 'destructive':
      return 'text-destructive'
    default:
      return 'text-foreground'
  }
}

function getStatusBadgeVariant(status: AdminFinopsTabResponse['status']): 'success' | 'warning' | 'secondary' {
  switch (status) {
    case 'ok':
      return 'success'
    case 'degraded':
      return 'warning'
    case 'not_configured':
      return 'secondary'
  }
}

function FinopsTabPanel({ provider, isActive }: { provider: AdminFinopsProvider; isActive: boolean }) {
  const t = useTranslations('SystemStatusPage.finops')
  const locale = useLocale()
  const dateLocale = locale === 'uk' ? 'uk-UA' : locale === 'ru' ? 'ru-RU' : 'en-US'

  // Zero Idle Polling: inactive tabs remain completely disabled until opened by an authenticated ADMIN
  const { data, isPending, isError } = useAdminFinopsTab(provider, isActive)
  const { mutate: refreshTab, isPending: isRefreshing } = useRefreshAdminFinopsMutation(provider)

  if (isPending && !data) {
    return (
      <div className="pt-4">
        <div className="grid gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2 bg-background px-4 py-3.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-6 w-20" />
          </div>
          <div className="space-y-2 bg-background px-4 py-3.5">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-6 w-24" />
          </div>
          <div className="space-y-2 bg-background px-4 py-3.5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-16" />
          </div>
        </div>
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className="mt-4 rounded-xl border border-warning/30 bg-warning/5 p-4 text-xs text-muted-foreground">
        {t('fetchError')}
      </div>
    )
  }

  const cacheSourceLabel =
    data.cacheSource === 'redis' ? t('cacheRedis') : data.cacheSource === 'memory' ? t('cacheMemory') : t('cacheLive')

  const ttlBadgeText =
    data.ttlSeconds > 0
      ? `${cacheSourceLabel} · TTL ${Math.max(1, Math.round(data.ttlSeconds / 60))}m`
      : t('noCacheLabel')

  return (
    <div className="space-y-5 pt-4">
      {/* Summary & Controls Strip */}
      <div className="flex flex-col justify-between gap-3 border-b border-border/50 pb-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <Badge variant={getStatusBadgeVariant(data.status)} size="sm" className="font-mono text-[10px]">
              {t(`status.${data.status}`)}
            </Badge>
            <span aria-hidden="true" className="text-border">
              ·
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">{ttlBadgeText}</span>
            <span aria-hidden="true" className="text-border">
              ·
            </span>
            <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
              {new Date(data.cachedAt).toLocaleTimeString(dateLocale, {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-[13px]">{data.summary}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {data.dashboardUrl ? (
            <Button asChild variant="ghost" size="sm" className="h-8 gap-1 font-mono text-xs text-muted-foreground">
              <a href={data.dashboardUrl} target="_blank" rel="noreferrer">
                <span>{t('openConsole')}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={() => refreshTab()}
            className="h-8 gap-1.5 font-mono text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{t('refreshBtn')}</span>
          </Button>
        </div>
      </div>

      {/* KPI Metrics Grid */}
      {data.metrics.length > 0 ? (
        <div className="grid gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-2 lg:grid-cols-3">
          {data.metrics.map((metric) => (
            <div key={metric.label} className="bg-background px-4 py-3.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">{metric.label}</p>
              <p
                className={`mt-1 font-mono text-lg font-semibold tracking-tight tabular-nums ${getToneClass(metric.tone)}`}
              >
                {metric.value}
              </p>
              {metric.hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{metric.hint}</p> : null}
            </div>
          ))}
        </div>
      ) : null}

      {/* Recent Deploys / Issues / Top Events */}
      {data.items && data.items.length > 0 ? (
        <div className="space-y-2">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t('recentActivityHeading')}
          </p>
          <div className="divide-y divide-border/50 border-y border-border/50">
            {data.items.map((item) => (
              <div
                key={`${item.title}-${item.timestamp ?? ''}`}
                className="flex flex-col justify-between gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{item.title}</p>
                  {item.subtitle ? <p className="truncate text-[11px] text-muted-foreground">{item.subtitle}</p> : null}
                </div>
                <div className="flex shrink-0 items-center gap-2 font-mono text-[11px]">
                  {item.badge ? <span className={getToneClass(item.tone)}>{item.badge}</span> : null}
                  {item.timestamp ? <span className="tabular-nums text-muted-foreground">{item.timestamp}</span> : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Capability-Gated Missing Env Keys Notice (env var names only, never values) */}
      {data.missingEnvKeys && data.missingEnvKeys.length > 0 ? (
        <div className="rounded-lg border border-dashed border-border/80 bg-surface-subtle/50 px-3.5 py-2.5 text-xs text-muted-foreground">
          <span className="font-mono font-medium text-foreground">{t('missingEnvPrefix')}</span>{' '}
          <code className="font-mono text-[11px] text-brand-accent">{data.missingEnvKeys.join(', ')}</code>
        </div>
      ) : null}
    </div>
  )
}

export function AdminFinopsControlPlane() {
  const t = useTranslations('SystemStatusPage.finops')
  const { data: profile } = useVisitorProfile()
  const [activeProvider, setActiveProvider] = useState<AdminFinopsProvider>('redis')

  // Strictly ADMIN-only: renders nothing and issues 0 HTTP requests for GUEST or USER
  if (profile?.role !== 'ADMIN') {
    return null
  }

  return (
    <section
      data-testid="admin-finops-control-plane"
      data-ph-no-capture="true"
      className="overflow-hidden rounded-xl border border-brand-accent/35 border-l-4 border-l-brand-accent bg-surface-subtle/40 p-4 sm:p-6"
    >
      <div className="flex flex-col justify-between gap-2 pb-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-accent">
            <Shield className="h-3.5 w-3.5" />
            <span>{t('eyebrow')}</span>
          </div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">{t('title')}</h2>
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">{t('subtitle')}</p>
        </div>

        <Badge variant="outline" className="w-fit font-mono text-[10px]">
          {t('zeroIdleBadge')}
        </Badge>
      </div>

      <Tabs
        value={activeProvider}
        onValueChange={(nextValue) => {
          if (ADMIN_FINOPS_PROVIDERS.includes(nextValue as AdminFinopsProvider)) {
            setActiveProvider(nextValue as AdminFinopsProvider)
          }
        }}
        className="w-full"
      >
        <div className="overflow-x-auto overflow-y-hidden border-b border-border/70">
          <TabsList variant="underline" className="w-max border-b-0">
            {ADMIN_FINOPS_PROVIDERS.map((provider) => (
              <TabsTrigger key={provider} value={provider} variant="underline" className="font-mono">
                {t(`tabs.${provider}`)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {ADMIN_FINOPS_PROVIDERS.map((provider) => {
          const isActive = activeProvider === provider
          return (
            <TabsContent
              key={provider}
              value={provider}
              forceMount
              hidden={!isActive}
              className={isActive ? 'mt-0 block' : 'mt-0 hidden'}
            >
              <Activity mode={isActive ? 'visible' : 'hidden'}>
                <FinopsTabPanel provider={provider} isActive={isActive} />
              </Activity>
            </TabsContent>
          )
        })}
      </Tabs>
    </section>
  )
}
