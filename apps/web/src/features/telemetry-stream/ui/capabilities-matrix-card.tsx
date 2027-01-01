'use client'

import type { SupportedLocale } from '@repo/shared-schemas'
import { Button, EditorialSectionHeader, Skeleton, Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui'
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

  return (
    <section aria-labelledby="capabilities-matrix-heading" className="space-y-5">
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
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, idx) => (
            <div key={`node-skeleton-${String(idx)}`} className="space-y-3 bg-background p-4">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3.5 w-full" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      ) : isCapabilitiesError ? (
        <div className="rounded-lg border border-warning/35 bg-warning/10 p-4 text-sm text-foreground">
          <p className="font-medium">{t('apiOfflineTitle')}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t('apiOfflineHint')}</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div
            data-testid="capabilities-nodes-grid"
            className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-2 lg:grid-cols-4"
          >
            {nodes.map((node) => {
              const Icon = NODE_ICONS[node.id]
              const statusLabel =
                node.statusKind === 'online'
                  ? t('statusOnline')
                  : node.statusKind === 'fallback'
                    ? t('statusFallback')
                    : t('statusCapabilityGated')
              const statusDotClass =
                node.statusKind === 'online'
                  ? 'bg-success'
                  : node.statusKind === 'fallback'
                    ? 'bg-warning'
                    : 'bg-muted-foreground/50'
              const statusTextClass =
                node.statusKind === 'online'
                  ? 'font-medium text-foreground'
                  : node.statusKind === 'fallback'
                    ? 'text-warning'
                    : 'text-muted-foreground'

              return (
                <div
                  key={node.id}
                  className={`flex flex-col justify-between gap-4 p-4 transition-colors ${
                    node.capabilityGated ? 'bg-surface-subtle/50' : 'bg-background'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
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
                      {node.capabilityGated ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              type="button"
                              variant="locked"
                              size="icon-xs"
                              aria-label={t('capabilityGatedTooltip')}
                              className="shrink-0"
                            >
                              <Lock className="h-3 w-3" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="top">{t('capabilityGatedTooltip')}</TooltipContent>
                        </Tooltip>
                      ) : null}
                    </div>

                    <p className="text-xs leading-relaxed text-muted-foreground">{t(`nodes.${node.id}.desc`)}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-[11px]">
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${statusDotClass}`} />
                      <span className={statusTextClass}>{statusLabel}</span>
                    </span>
                    {node.metaValue ? (
                      <span className="tabular-nums text-muted-foreground">{node.metaValue}</span>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>

          {capabilities ? (
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border/60 pb-3 font-mono text-[11px] text-muted-foreground">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  {t('rateLimiterLabel')}:{' '}
                  <strong className="font-medium text-foreground">{capabilities.rateLimiter}</strong>
                </span>
                <span aria-hidden="true" className="text-border">
                  ·
                </span>
                <span>
                  {t('telemetryModeLabel')}:{' '}
                  <strong className="font-medium text-foreground">{capabilities.telemetryMode}</strong>
                </span>
                <span aria-hidden="true" className="text-border">
                  ·
                </span>
                <span>
                  {t('sentryLabel')}:{' '}
                  <strong className="font-medium text-foreground">
                    {capabilities.integrations.sentryObservability ? t('configured') : t('noApiKeyShort')}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-border">
                  ·
                </span>
                <span>
                  {t('posthogLabel')}:{' '}
                  <strong className="font-medium text-foreground">
                    {capabilities.integrations.posthogAnalytics ? t('configured') : t('noApiKeyShort')}
                  </strong>
                </span>
              </div>
              <span>
                {t('tcpProcessedLabel')}:{' '}
                <strong className="font-medium tabular-nums text-foreground">{stats?.totalEventsProcessed ?? 0}</strong>
              </span>
            </div>
          ) : null}
        </div>
      )}
    </section>
  )
}
