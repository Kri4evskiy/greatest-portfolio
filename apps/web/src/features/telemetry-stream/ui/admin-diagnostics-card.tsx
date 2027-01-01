'use client'

import { Badge, Button, Skeleton } from '@repo/ui'
import { ExternalLink, KeyRound, Lock, RefreshCw, ShieldAlert } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useSystemCapabilities } from '@/shared/api/use-system-capabilities'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { useUIActions } from '@/shared/store/use-ui-store'
import { useAdminDiagnostics } from '../queries/use-system-observability'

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
  const { openAuthModal } = useUIActions()

  const isAdmin = profile?.role === 'ADMIN'
  const { data: capabilities } = useSystemCapabilities()
  const showProductionDashboards = capabilities?.mode === 'production'
  const { data: diagnostics, isLoading, isFetching, isError, refetch } = useAdminDiagnostics(isAdmin)

  return (
    <section
      data-ph-no-capture="true"
      data-testid="admin-diagnostics-card"
      aria-labelledby="admin-diagnostics-heading"
      className={
        isAdmin
          ? 'overflow-hidden rounded-xl border border-brand-accent/35 border-l-4 border-l-brand-accent bg-surface-subtle/40'
          : 'overflow-hidden rounded-xl border border-warning/35 border-l-4 border-l-warning bg-surface-subtle/50'
      }
    >
      {/* Top Security Clearance Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 font-mono text-[11px] sm:px-5 ${
          isAdmin
            ? 'border-brand-accent/20 bg-brand-accent/10 text-brand-accent'
            : 'border-warning/25 bg-warning/10 text-warning'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 font-medium uppercase tracking-[0.12em]">
          <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          <span>{t('adminClearanceBanner')}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em]">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${isAdmin ? 'bg-success' : 'bg-warning'}`}
          />
          <span>{isAdmin ? t('adminStatusUnlocked') : t('adminStatusLocked')}</span>
        </span>
      </div>

      {/* Panel Body */}
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <p
              className={`font-mono text-[11px] font-medium uppercase tracking-[0.14em] ${
                isAdmin ? 'text-brand-accent' : 'text-warning'
              }`}
            >
              {t('adminIndex')}
            </p>
            <h2
              id="admin-diagnostics-heading"
              className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
            >
              {t('adminCardTitle')}
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {t('adminCardSubtitle')}
            </p>
          </div>

          {isAdmin ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="h-8 shrink-0 gap-1.5 font-mono text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              <span>{t('refreshBtn')}</span>
            </Button>
          ) : null}
        </div>

        {!isAdmin ? (
          <div className="relative overflow-hidden rounded-lg border border-dashed border-warning/40 bg-background/70">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 grid select-none grid-cols-2 gap-3 p-4 opacity-45 blur-[6px] sm:grid-cols-4"
            >
              <div className="rounded-md border border-border/60 bg-surface-subtle p-3">
                <p className="font-mono text-[10px] text-muted-foreground">SSE Slots</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">2 / 50</p>
              </div>
              <div className="rounded-md border border-border/60 bg-surface-subtle p-3">
                <p className="font-mono text-[10px] text-muted-foreground">Memory Sessions</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">14</p>
              </div>
              <div className="rounded-md border border-border/60 bg-surface-subtle p-3">
                <p className="font-mono text-[10px] text-muted-foreground">Events Processed</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">128</p>
              </div>
              <div className="rounded-md border border-border/60 bg-surface-subtle p-3">
                <p className="font-mono text-[10px] text-muted-foreground">API Uptime</p>
                <p className="mt-1 font-mono text-base font-bold tabular-nums">12h 40m</p>
              </div>
            </div>

            <div className="relative z-10 flex flex-col items-center justify-center gap-3 bg-background/60 px-4 py-6 text-center backdrop-blur-[2px]">
              <Badge variant="warning" className="gap-1.5 font-mono text-[11px]">
                <Lock className="h-3 w-3" />
                <span>{t('adminLockedBadge')}</span>
              </Badge>
              <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">{t('adminLockedHint')}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openAuthModal(APP_ROUTES.systemStatus)}
                className="h-8 gap-1.5 border-warning/40 font-mono text-xs hover:border-warning/70"
              >
                <KeyRound className="h-3.5 w-3.5 text-warning" />
                <span>{t('adminUnlockBtn')}</span>
              </Button>
            </div>
          </div>
        ) : isLoading ? (
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, idx) => (
              <div key={`admin-skel-${String(idx)}`} className="space-y-2 bg-background px-4 py-3.5">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-6 w-16" />
              </div>
            ))}
          </div>
        ) : isError || !diagnostics ? (
          <div className="rounded-lg border border-warning/35 bg-warning/10 p-4 text-xs text-muted-foreground">
            {t('adminFetchError')}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-4">
              <div className="bg-background px-4 py-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t('adminSseSlotsLabel')}
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tracking-tight tabular-nums text-foreground">
                  {diagnostics.activeSseStreams} / {diagnostics.maxSseStreamsGlobal}
                </p>
                <p className="mt-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                  max {diagnostics.maxSseStreamsPerIp}/IP
                </p>
              </div>
              <div className="bg-background px-4 py-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t('adminMemoryLabel')}
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tracking-tight tabular-nums text-foreground">
                  {diagnostics.trackedSessionsInMemory} / {diagnostics.trackedMetricsInMemory}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">sessions / metrics</p>
              </div>
              <div className="bg-background px-4 py-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t('adminEventsLabel')}
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tracking-tight tabular-nums text-foreground">
                  {diagnostics.totalEventsProcessed}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                  DB: {diagnostics.databaseConnected ? 'PG' : 'RAM'}
                </p>
              </div>
              <div className="bg-background px-4 py-3.5">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {t('adminUptimeLabel')}
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tracking-tight tabular-nums text-foreground">
                  {formatUptime(diagnostics.uptimeSeconds)}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">NestJS 12 ESM</p>
              </div>
            </div>

            {showProductionDashboards ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 font-mono text-xs">
                  <a href={SENTRY_DASHBOARD_URL} target="_blank" rel="noopener noreferrer">
                    <span>Sentry Issues</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 font-mono text-xs">
                  <a href={POSTHOG_DASHBOARD_URL} target="_blank" rel="noopener noreferrer">
                    <span>PostHog EU</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </Button>
              </div>
            ) : (
              <p className="border-l-2 border-border pl-3 font-mono text-[11px] text-muted-foreground">
                {t('adminLocalDashboardsHidden')}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
