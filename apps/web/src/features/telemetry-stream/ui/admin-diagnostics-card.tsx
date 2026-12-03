'use client'

import { API_ENDPOINTS } from '@repo/shared-schemas'
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Skeleton } from '@repo/ui'
import { ExternalLink, Flame, KeyRound, Lock, RefreshCw, ShieldAlert } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { useUIActions } from '@/shared/store/use-ui-store'
import { useAdminDiagnostics, useTriggerAdminTestErrorMutation } from '../queries/use-system-observability'

const SENTRY_DASHBOARD_URL = 'https://kri4evskiy.sentry.io/issues/'
const POSTHOG_DASHBOARD_URL = 'https://eu.posthog.com'

function formatUptime(seconds: number): string {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  if (hours > 0) {
    return `${hours}h ${minutes}m ${secs}s`
  }
  if (minutes > 0) {
    return `${minutes}m ${secs}s`
  }
  return `${secs}s`
}

/**
 * Admin-Only Diagnostics & Observability Control Panel.
 * - Strictly gates `GET /api/telemetry/admin-diagnostics` behind `enabled: isAdmin` in TanStack Query,
 *   guaranteeing ZERO unnecessary `403` network requests for GUEST / USER sessions.
 * - Decorated with `data-ph-no-capture` so PostHog Session Replay never records admin internals.
 */
export function AdminDiagnosticsCard() {
  const t = useTranslations('SystemStatusPage')
  const { profile } = useCachedAuth()
  const { openGuestPassModal } = useUIActions()
  const [smokeStatus, setSmokeStatus] = useState<'idle' | 'triggered'>('idle')

  const isAdmin = profile?.role === 'ADMIN'
  const { data: diagnostics, isLoading, isFetching, isError, refetch } = useAdminDiagnostics(isAdmin)
  const smokeErrorMutation = useTriggerAdminTestErrorMutation()

  const handleSmokeTest = () => {
    setSmokeStatus('idle')
    smokeErrorMutation.mutate(undefined, {
      onSettled: () => {
        setSmokeStatus('triggered')
      },
    })
  }

  return (
    <Card data-ph-no-capture="true" data-testid="admin-diagnostics-card">
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isAdmin ? 'success' : 'warning'} className="font-mono text-[10px]">
              {`GET ${API_ENDPOINTS.telemetryAdminDiagnostics} • @Roles('ADMIN')`}
            </Badge>
          </div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldAlert className="h-4 w-4 text-primary" />
            <span>{t('adminCardTitle')}</span>
          </CardTitle>
          <CardDescription>{t('adminCardSubtitle')}</CardDescription>
        </div>

        {isAdmin ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="gap-1.5 font-mono text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>{t('refreshBtn')}</span>
          </Button>
        ) : null}
      </CardHeader>

      <CardContent>
        {!isAdmin ? (
          <div className="relative overflow-hidden rounded-xl border border-dashed border-border bg-surface-subtle/60 p-5">
            <div
              aria-hidden="true"
              className="pointer-events-none grid select-none grid-cols-2 gap-3 blur-[5px] sm:grid-cols-4"
            >
              <div className="rounded-lg border border-border/60 bg-background p-3">
                <p className="font-mono text-[10px] text-muted-foreground">SSE Slots</p>
                <p className="mt-1 font-mono text-base font-bold">2 / 50</p>
              </div>
              <div className="rounded-lg border border-border/60 bg-background p-3">
                <p className="font-mono text-[10px] text-muted-foreground">Memory Sessions</p>
                <p className="mt-1 font-mono text-base font-bold">14</p>
              </div>
              <div className="rounded-lg border border-border/60 bg-background p-3">
                <p className="font-mono text-[10px] text-muted-foreground">Events Processed</p>
                <p className="mt-1 font-mono text-base font-bold">128</p>
              </div>
              <div className="rounded-lg border border-border/60 bg-background p-3">
                <p className="font-mono text-[10px] text-muted-foreground">API Uptime</p>
                <p className="mt-1 font-mono text-base font-bold">12h 40m</p>
              </div>
            </div>

            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/70 p-4 text-center backdrop-blur-[2px]">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-3 py-1 font-mono text-[11px] font-medium text-warning">
                <Lock className="h-3.5 w-3.5" />
                <span>{t('adminLockedBadge')}</span>
              </div>
              <p className="max-w-md text-xs text-muted-foreground">{t('adminLockedHint')}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openGuestPassModal(APP_ROUTES.systemStatus)}
                className="gap-1.5 font-mono text-xs"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{t('adminUnlockBtn')}</span>
              </Button>
            </div>
          </div>
        ) : isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, idx) => (
              <div key={`admin-skel-${String(idx)}`} className="space-y-2 rounded-lg border border-border/70 p-3.5">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-6 w-16" />
              </div>
            ))}
          </div>
        ) : isError || !diagnostics ? (
          <div className="rounded-lg border border-warning/40 bg-warning/10 p-4 text-xs text-muted-foreground">
            {t('adminFetchError')}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-border/80 bg-background p-3.5">
                <p className="font-mono text-[11px] text-muted-foreground">{t('adminSseSlotsLabel')}</p>
                <p className="mt-1 font-mono text-base font-bold text-foreground">
                  {diagnostics.activeSseStreams} / {diagnostics.maxSseStreamsGlobal}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                  max {diagnostics.maxSseStreamsPerIp}/IP
                </p>
              </div>
              <div className="rounded-lg border border-border/80 bg-background p-3.5">
                <p className="font-mono text-[11px] text-muted-foreground">{t('adminMemoryLabel')}</p>
                <p className="mt-1 font-mono text-base font-bold text-foreground">
                  {diagnostics.trackedSessionsInMemory} / {diagnostics.trackedMetricsInMemory}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">sessions / metrics</p>
              </div>
              <div className="rounded-lg border border-border/80 bg-background p-3.5">
                <p className="font-mono text-[11px] text-muted-foreground">{t('adminEventsLabel')}</p>
                <p className="mt-1 font-mono text-base font-bold text-foreground">{diagnostics.totalEventsProcessed}</p>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                  DB: {diagnostics.databaseConnected ? 'PG' : 'RAM'}
                </p>
              </div>
              <div className="rounded-lg border border-border/80 bg-background p-3.5">
                <p className="font-mono text-[11px] text-muted-foreground">{t('adminUptimeLabel')}</p>
                <p className="mt-1 font-mono text-base font-bold text-foreground">
                  {formatUptime(diagnostics.uptimeSeconds)}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">NestJS 12 ESM</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-surface-subtle px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button asChild variant="outline" size="sm" className="gap-1.5 font-mono text-xs">
                  <a href={SENTRY_DASHBOARD_URL} target="_blank" rel="noopener noreferrer">
                    <span>Sentry Issues</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5 font-mono text-xs">
                  <a href={POSTHOG_DASHBOARD_URL} target="_blank" rel="noopener noreferrer">
                    <span>PostHog EU</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </Button>
              </div>

              <div className="flex items-center gap-2">
                {smokeStatus === 'triggered' ? (
                  <Badge variant="warning" className="font-mono text-[10px]">
                    {t('adminSmokeSent')}
                  </Badge>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={smokeErrorMutation.isPending}
                  onClick={handleSmokeTest}
                  className="gap-1.5 font-mono text-xs"
                >
                  <Flame className="h-3.5 w-3.5 text-warning" />
                  <span>{t('adminSmokeBtn')}</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
