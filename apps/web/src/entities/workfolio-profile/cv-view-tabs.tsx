'use client'

import { type AuthModalOpenSource, EXPLORATION_STEPS } from '@repo/shared-schemas'
import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui'
import { ArrowUpRight, Download, ExternalLink, FileText, LayoutList, Lock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Activity, type ReactNode, useState } from 'react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { useTrackExploration } from '@/shared/hooks/use-track-exploration'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { Link, useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useUIActions } from '@/shared/store/use-ui-store'
import type { CvFileMetadata } from './cv-file'

type CvViewMode = 'pdf' | 'structured'

export function CvDownloadActions({ cvMeta }: { cvMeta: CvFileMetadata }) {
  const t = useTranslations('CvPage')

  const handleDownloadClick = (source: string) => {
    trackEvent(CLIENT_ANALYTICS_EVENTS.cvPdfDownloaded, {
      source,
      fileName: cvMeta.fileName,
    })
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <Button asChild variant="accent" className="h-9 gap-2 px-4 text-xs sm:text-sm">
        <a
          href={cvMeta.publicUrl}
          download={cvMeta.downloadFileName}
          onClick={() => handleDownloadClick('cv_page_primary_btn')}
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>{t('downloadPdfBtn')}</span>
        </a>
      </Button>

      <Button asChild variant="outline" className="h-9 gap-2 px-3.5 text-xs sm:text-sm">
        <a
          href={cvMeta.publicUrl}
          target="_blank"
          rel="noreferrer"
          onClick={() => handleDownloadClick('cv_page_open_new_tab')}
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span>{t('openFullscreenBtn')}</span>
        </a>
      </Button>
    </div>
  )
}

interface CvViewTabsProps {
  cvMeta: CvFileMetadata
  structuredSlot: ReactNode
}

/**
 * Lightweight Client Island for switching between embedded PDF preview and the
 * Server-rendered ATS resume (`structuredSlot`). Uses React 19 `<Activity>` +
 * Radix `forceMount` so crawlers always receive the full structured resume HTML
 * on SSR while hidden tab state stays preserved without re-mounting.
 */
export function CvViewTabs({ cvMeta, structuredSlot }: CvViewTabsProps) {
  const t = useTranslations('CvPage')
  const [viewMode, setViewMode] = useState<CvViewMode>('pdf')

  useTrackExploration(EXPLORATION_STEPS.CV_VIEW)

  const handleDownloadClick = (source: string) => {
    trackEvent(CLIENT_ANALYTICS_EVENTS.cvPdfDownloaded, {
      source,
      fileName: cvMeta.fileName,
    })
  }

  return (
    <Tabs
      value={viewMode}
      onValueChange={(nextValue) => {
        if (nextValue === 'pdf' || nextValue === 'structured') {
          setViewMode(nextValue)
        }
      }}
      className="space-y-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70">
        <TabsList variant="underline" className="w-auto border-b-0">
          <TabsTrigger variant="underline" value="pdf" className="gap-1.5 text-xs sm:text-sm">
            <FileText className="h-3.5 w-3.5" />
            <span>{t('tabPdfPreview')}</span>
          </TabsTrigger>

          <TabsTrigger variant="underline" value="structured" className="gap-1.5 text-xs sm:text-sm">
            <LayoutList className="h-3.5 w-3.5" />
            <span>{t('tabStructuredCv')}</span>
          </TabsTrigger>
        </TabsList>

        <span className="hidden pb-2 font-mono text-[11px] text-muted-foreground md:inline">
          {t('mobileViewerHint')}
        </span>
      </div>

      <TabsContent value="pdf" forceMount className="mt-0 space-y-4 data-[state=inactive]:hidden">
        <Activity mode={viewMode === 'pdf' ? 'visible' : 'hidden'}>
          {/* Mobile Helper Banner (< md): Native Fullscreen / Download for Multi-Page PDFs */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-brand-accent/25 bg-brand-accent/5 p-3.5 text-xs md:hidden">
            <p className="leading-relaxed text-foreground/90">{t('mobilePdfBanner')}</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="accent" size="sm" className="h-8 gap-1.5 font-mono text-xs">
                <a href={cvMeta.publicUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{t('openFullscreenBtn')}</span>
                </a>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setViewMode('structured')}
                className="h-8 gap-1.5 font-mono text-xs"
              >
                <LayoutList className="h-3.5 w-3.5" />
                <span>{t('tabStructuredCv')}</span>
              </Button>
            </div>
          </div>

          {/* Embedded PDF Frame */}
          <div className="overflow-hidden rounded-xl border border-border/80 bg-surface-subtle/50 shadow-xs">
            <object
              data={`${cvMeta.publicUrl}#navpanes=0&view=FitH`}
              type="application/pdf"
              aria-label="Stanislav Krychevskyi CV PDF"
              className="h-[72dvh] min-h-130 w-full md:h-[84dvh] md:min-h-190"
            >
              <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
                <FileText className="h-10 w-10 text-brand-accent" />
                <p className="max-w-md text-sm text-muted-foreground">{t('pdfFallbackText')}</p>
                <Button asChild variant="accent" className="gap-2">
                  <a
                    href={cvMeta.publicUrl}
                    download={cvMeta.downloadFileName}
                    onClick={() => handleDownloadClick('cv_object_fallback')}
                  >
                    <Download className="h-4 w-4" />
                    <span>{t('downloadPdfBtn')}</span>
                  </a>
                </Button>
              </div>
            </object>
          </div>
        </Activity>
      </TabsContent>

      <TabsContent value="structured" forceMount className="mt-0 data-[state=inactive]:hidden">
        <Activity mode={viewMode === 'structured' ? 'visible' : 'hidden'}>{structuredSlot}</Activity>
      </TabsContent>
    </Tabs>
  )
}

interface CvDiscoverabilityLinksProps {
  notesLabel: string
  statusLabel: string
  radarLabel: string
}

export function CvDiscoverabilityLinks({ notesLabel, statusLabel, radarLabel }: CvDiscoverabilityLinksProps) {
  const router = useRouter()
  const { isUnlocked } = useCachedAuth()
  const { openAuthModal } = useUIActions()

  const handleProtectedNavigate = (targetHref: string, source: AuthModalOpenSource) => {
    if (isUnlocked) {
      router.push(targetHref)
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source })
    openAuthModal(targetHref)
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium">
      <Button
        type="button"
        variant="ghost"
        size="inline"
        onClick={() => handleProtectedNavigate(`${APP_ROUTES.knowledgeBase}/this-project`, 'cv_discoverability_notes')}
        className="group gap-1 text-foreground hover:bg-transparent hover:text-brand-accent"
      >
        {!isUnlocked ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground" /> : null}
        <span>{notesLabel}</span>
        <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="inline"
        onClick={() => handleProtectedNavigate(APP_ROUTES.systemStatus, 'cv_discoverability_status')}
        className="group gap-1 text-foreground hover:bg-transparent hover:text-brand-accent"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
        {!isUnlocked ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground" /> : null}
        <span>{statusLabel}</span>
        <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </Button>

      <Link
        href={`${APP_ROUTES.architecture}#tech-radar`}
        className="group inline-flex items-center gap-1 text-foreground transition-colors hover:text-brand-accent"
      >
        <span>{radarLabel}</span>
        <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </Link>
    </div>
  )
}
