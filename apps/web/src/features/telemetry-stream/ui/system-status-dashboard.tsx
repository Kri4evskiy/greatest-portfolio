'use client'

import { EXPLORATION_STEPS, type SupportedLocale } from '@repo/shared-schemas'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui'
import { Activity, ArrowLeft } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useTrackExploration } from '@/shared/hooks/use-track-exploration'
import { Link } from '@/shared/i18n/navigation'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { useTelemetryStream } from '../use-telemetry-stream'
import { AdminDiagnosticsCard } from './admin-diagnostics-card'
import { AdminFinopsControlPlane } from './admin-finops-control-plane'
import { CapabilitiesMatrixCard } from './capabilities-matrix-card'
import { KnowledgeLeaderboardCard } from './knowledge-leaderboard-card'
import { LiveEventLogCard } from './live-event-log-card'

type InspectorTab = 'all' | 'capabilities' | 'events' | 'leaderboard'

export function SystemStatusDashboard({ locale }: { locale: SupportedLocale }) {
  const t = useTranslations('SystemStatusPage')
  const { sseConnected, recentEvents } = useTelemetryStream()

  useTrackExploration(EXPLORATION_STEPS.SYSTEM_STATUS)

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      <header className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={APP_ROUTES.home}
            className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t('backToWorkfolio')}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
            <span>{t('readOnlyBadge')}</span>
            <span aria-hidden="true" className="text-border">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                {sseConnected ? (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-70" />
                ) : null}
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${sseConnected ? 'bg-success' : 'bg-warning'}`}
                />
              </span>
              <span className={sseConnected ? 'font-medium text-foreground' : 'text-warning'}>
                {sseConnected ? 'SSE LIVE' : 'SSE STANDBY'}
              </span>
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          <p className="inline-flex items-center gap-2 font-mono text-xs font-medium text-brand-accent">
            <Activity aria-hidden="true" className="h-3.5 w-3.5" />
            <span>/[locale]/system-status</span>
          </p>
          <h1 className="max-w-3xl text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
            {t('heroTitle')}
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{t('heroSubtitle')}</p>
        </div>
      </header>

      {/* Interactive Inspector Tabs */}
      <Tabs defaultValue={'all' satisfies InspectorTab} className="space-y-6">
        <div className="overflow-x-auto overflow-y-hidden border-b border-border/70">
          <TabsList variant="underline" className="w-max border-b-0">
            <TabsTrigger value="all" variant="underline" className="font-mono">
              {t('tabAll')}
            </TabsTrigger>
            <TabsTrigger value="capabilities" variant="underline" className="font-mono">
              {t('tabCapabilities')}
            </TabsTrigger>
            <TabsTrigger value="events" variant="underline" className="font-mono">
              {t('tabEvents')}
            </TabsTrigger>
            <TabsTrigger value="leaderboard" variant="underline" className="font-mono">
              {t('tabLeaderboard')}
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="all" className="mt-0 space-y-12 pt-2 sm:space-y-14">
          <CapabilitiesMatrixCard locale={locale} />
          <AdminDiagnosticsCard />
          <AdminFinopsControlPlane />
          <LiveEventLogCard locale={locale} sseConnected={sseConnected} recentLiveEvents={recentEvents} />
          <KnowledgeLeaderboardCard locale={locale} />
        </TabsContent>

        <TabsContent value="capabilities" className="mt-0 space-y-12 pt-2">
          <CapabilitiesMatrixCard locale={locale} />
          <AdminDiagnosticsCard />
          <AdminFinopsControlPlane />
        </TabsContent>

        <TabsContent value="events" className="mt-0 pt-2">
          <LiveEventLogCard locale={locale} sseConnected={sseConnected} recentLiveEvents={recentEvents} />
        </TabsContent>

        <TabsContent value="leaderboard" className="mt-0 pt-2">
          <KnowledgeLeaderboardCard locale={locale} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
