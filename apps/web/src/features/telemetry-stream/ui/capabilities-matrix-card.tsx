'use client'

import type { SupportedLocale } from '@repo/shared-schemas'
import { Badge, Button, EditorialSectionHeader, Skeleton, Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui'
import { Bot, Database, HardDrive, Lock, Network, RefreshCw, Server, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useSystemCapabilities } from '@/shared/api/use-system-capabilities'
import { type ArchitectureNodeId, buildArchitectureNodes, formatSystemTimestamp } from '../lib/system-status-helpers'
import { useTelemetryStats } from '../queries/use-system-observability'

const NODE_ICONS: Record<ArchitectureNodeId, typeof Server> = {
  'edge-proxy': ShieldCheck,
  'nestjs-api': Server,
  persistence: Database,
  'telemetry-tcp': Network,
  'redis-cache': Zap,
  'ai-assistant': Sparkles,
  's3-storage': HardDrive,
  'telegram-auth': Bot,
}

export function CapabilitiesMatrixCard({ locale }: { locale: SupportedLocale }) {
  const t = useTranslations('SystemStatusPage')
  const {
    data: capabilities,
    isLoading,
    isError: isCapabilitiesError,
    isFetching: isFetchingCapabilities,
    refetch: refetchCapabilities,
  } = useSystemCapabilities()
  const { data: stats, isFetching: isFetchingStats, refetch: refetchStats } = useTelemetryStats()

  const isFetching = isFetchingCapabilities || isFetchingStats

  const handleRefresh = () => {
    void refetchCapabilities()
    void refetchStats()
  }

  const nodes = capabilities ? buildArchitectureNodes(capabilities, stats?.totalEventsProcessed) : []
  const onlineCount = nodes.filter((node) => node.statusKind === 'online').length
  const fallbackCount = nodes.filter((node) => node.statusKind === 'fallback').length
  const gatedCount = nodes.length - onlineCount - fallbackCount

  return (
    <section aria-labelledby="capabilities-matrix-heading" className="space-y-4">
      <EditorialSectionHeader
        headingId="capabilities-matrix-heading"
        indexLabel={t('module1Index')}
        title={t('module1Title')}
        description={t('module1Subtitle')}
        action={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {capabilities ? (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      capabilities.persistence === 'postgresql' ? 'bg-success' : 'bg-warning'
                    }`}
                  />
                  <span
                    className={
                      capabilities.persistence === 'postgresql' ? 'font-medium text-foreground' : 'text-warning'
                    }
                  >
                    {capabilities.persistence === 'postgresql' ? t('persistencePostgres') : t('persistenceMemory')}
                  </span>
                </span>
                <span aria-hidden="true" className="text-border">
                  ·
                </span>
                <span className="tabular-nums">
                  {t('updatedAtLabel')} {formatSystemTimestamp(capabilities.timestamp, locale)}
                </span>
              </div>
            ) : null}

            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isFetching}
              className="h-8 gap-1.5 font-mono text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>{t('refreshBtn')}</span>
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-11 w-full rounded-lg" />
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {Array.from({ length: 8 }, (_, idx) => (
              <div key={`node-skeleton-${String(idx)}`} className="space-y-2.5 rounded-lg border border-border/60 p-4">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3.5 w-full" />
                <Skeleton className="h-3.5 w-2/3" />
              </div>
            ))}
          </div>
        </div>
      ) : isCapabilitiesError ? (
        <div className="rounded-lg border border-warning/35 bg-warning/10 p-4 text-sm text-foreground">
          <p className="font-medium">{t('apiOfflineTitle')}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t('apiOfflineHint')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* System Posture Strip */}
          <div className="flex flex-col gap-3 rounded-lg border border-border/60 bg-surface-subtle/40 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="flex items-center gap-1" aria-hidden="true">
                {nodes.map((node) => {
                  const statusLabel =
                    node.statusKind === 'online'
                      ? t('statusOnline')
                      : node.statusKind === 'fallback'
                        ? t('statusFallback')
                        : t('statusCapabilityGated')
                  const segmentClass =
                    node.statusKind === 'online'
                      ? 'bg-success'
                      : node.statusKind === 'fallback'
                        ? 'bg-warning'
                        : 'bg-border'

                  return (
                    <span
                      key={`posture-${node.id}`}
                      title={`${t(`nodes.${node.id}.title`)}: ${statusLabel}`}
                      className={`h-4 w-1.5 rounded-xs ${segmentClass}`}
                    />
                  )
                })}
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success" />
                  <span>
                    {onlineCount}/{nodes.length} {t('statusOnline')}
                  </span>
                </span>
                {fallbackCount > 0 ? (
                  <>
                    <span aria-hidden="true" className="text-border">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-warning">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-warning" />
                      <span>
                        {fallbackCount} {t('statusFallback')}
                      </span>
                    </span>
                  </>
                ) : null}
                {gatedCount > 0 ? (
                  <>
                    <span aria-hidden="true" className="text-border">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />
                      <span>
                        {gatedCount} {t('statusCapabilityGated')}
                      </span>
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            {capabilities ? (
              <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                {capabilities.mode}
              </span>
            ) : null}
          </div>

          {/* 2-Column Operational Nodes Grid */}
          <div data-testid="capabilities-nodes-grid" className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {nodes.map((node) => {
              const Icon = NODE_ICONS[node.id]
              const statusLabel =
                node.statusKind === 'online'
                  ? t('statusOnline')
                  : node.statusKind === 'fallback'
                    ? t('statusFallback')
                    : t('statusCapabilityGated')
              const cardToneClass =
                node.statusKind === 'online'
                  ? 'border-l-success bg-surface-subtle/45 hover:border-border hover:bg-surface-subtle/70'
                  : node.statusKind === 'fallback'
                    ? 'border-l-warning bg-surface-subtle/45 hover:border-border hover:bg-surface-subtle/70'
                    : 'border-l-border bg-surface-subtle/20 hover:bg-surface-subtle/35'

              return (
                <div
                  key={node.id}
                  className={`flex flex-col justify-between rounded-lg border border-border/70 border-l-2 p-4 transition-colors ${cardToneClass}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2">
                        <Icon
                          aria-hidden="true"
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            node.capabilityGated ? 'text-muted-foreground' : 'text-brand-accent'
                          }`}
                        />
                        <h3 className="text-sm font-semibold leading-snug text-foreground">
                          {t(`nodes.${node.id}.title`)}
                        </h3>
                      </div>

                      <div className="shrink-0">
                        {node.capabilityGated ? (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="inline"
                                aria-label={t('capabilityGatedTooltip')}
                                className="h-auto p-0 hover:bg-transparent"
                              >
                                <Badge variant="outline" size="sm" className="cursor-help gap-1 font-mono text-[10px]">
                                  <Lock className="h-2.5 w-2.5" />
                                  <span>{statusLabel}</span>
                                </Badge>
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent side="top">{t('capabilityGatedTooltip')}</TooltipContent>
                          </Tooltip>
                        ) : (
                          <Badge
                            variant={node.statusKind === 'online' ? 'success' : 'warning'}
                            size="sm"
                            className="gap-1.5 font-mono text-[10px]"
                          >
                            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
                            <span>{statusLabel}</span>
                          </Badge>
                        )}
                      </div>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t(`nodes.${node.id}.desc`)}</p>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-border/50 pt-2.5 font-mono text-[11px]">
                    <span className="truncate text-muted-foreground/75">{node.id}</span>
                    {node.metaValue ? (
                      <span
                        className={`shrink-0 tabular-nums ${
                          node.capabilityGated ? 'text-muted-foreground' : 'font-medium text-foreground'
                        }`}
                      >
                        {node.metaValue}
                      </span>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Structured 5-Column Runtime Parameters Strip */}
          {capabilities ? (
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-3 lg:grid-cols-5">
              <div className="bg-surface-subtle/35 px-3.5 py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t('rateLimiterLabel')}
                </dt>
                <dd className="mt-1 truncate font-mono text-xs font-medium tabular-nums text-foreground">
                  {capabilities.rateLimiter}
                </dd>
              </div>
              <div className="bg-surface-subtle/35 px-3.5 py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t('telemetryModeLabel')}
                </dt>
                <dd className="mt-1 truncate font-mono text-xs font-medium tabular-nums text-foreground">
                  {capabilities.telemetryMode}
                </dd>
              </div>
              <div className="bg-surface-subtle/35 px-3.5 py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t('sentryLabel')}
                </dt>
                <dd
                  className={`mt-1 truncate font-mono text-xs font-medium tabular-nums ${
                    capabilities.integrations.sentryObservability ? 'text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {capabilities.integrations.sentryObservability ? t('configured') : t('noApiKeyShort')}
                </dd>
              </div>
              <div className="bg-surface-subtle/35 px-3.5 py-2.5">
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t('posthogLabel')}
                </dt>
                <dd
                  className={`mt-1 truncate font-mono text-xs font-medium tabular-nums ${
                    capabilities.integrations.posthogAnalytics ? 'text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {capabilities.integrations.posthogAnalytics ? t('configured') : t('noApiKeyShort')}
                </dd>
              </div>
              <div className="col-span-2 bg-surface-subtle/35 px-3.5 py-2.5 sm:col-span-1">
                <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t('tcpProcessedLabel')}
                </dt>
                <dd className="mt-1 truncate font-mono text-xs font-medium tabular-nums text-brand-accent">
                  {stats?.totalEventsProcessed ?? 0}
                </dd>
              </div>
            </dl>
          ) : null}
        </div>
      )}
    </section>
  )
}
