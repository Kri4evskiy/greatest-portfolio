'use client'

import { EXPLORATION_STEPS } from '@repo/shared-schemas'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@repo/ui'
import { FileText, LayoutList } from 'lucide-react'
import { Activity, type ReactNode, useEffect, useState } from 'react'
import { useTrackExploration } from '@/shared/hooks/use-track-exploration'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useCvPdfVariant, useCvViewMode, useUIActions } from '@/shared/store/use-ui-store'
import type { CvDocumentsCollection, CvDocumentVariant } from '../../cv-file'
import { CvDownloadActions, CvPdfViewer, type CvPdfViewerLabels } from './cv-pdf-viewer'

export interface CvWorkspaceLabels extends CvPdfViewerLabels {
  updatedLabel: string
  missingPdfBadge: string
  tabPdfPreview: string
  tabStructuredCv: string
  mobileViewerHint: string
}

interface CvDocumentWorkspaceProps {
  cvDocs: CvDocumentsCollection
  labels: CvWorkspaceLabels
  backLinkSlot: ReactNode
  identitySlot: ReactNode
  contactsSlot: ReactNode
  discoverabilitySlot: ReactNode
  structuredSlot: ReactNode
}

/**
 * Thin Client Shell keeping the active PDF variant (`ats` default vs `visual`)
 * and view mode (`pdf` vs `structured`) synchronized while receiving server-rendered
 * slots with `0 KB` profile JS.
 */
export function CvDocumentWorkspace({
  cvDocs,
  labels,
  backLinkSlot,
  identitySlot,
  contactsSlot,
  discoverabilitySlot,
  structuredSlot,
}: CvDocumentWorkspaceProps) {
  const viewMode = useCvViewMode()
  const storedVariant = useCvPdfVariant()
  const { setCvViewMode, setCvPdfVariant } = useUIActions()

  const selectedVariant: CvDocumentVariant =
    storedVariant && cvDocs.variants.some((doc) => doc.variant === storedVariant)
      ? storedVariant
      : cvDocs.defaultVariant
  const [mountedVariants, setMountedVariants] = useState<readonly CvDocumentVariant[]>(() => [selectedVariant])

  useTrackExploration(EXPLORATION_STEPS.CV_VIEW)

  const ensureVariantMounted = (variant: CvDocumentVariant) => {
    setMountedVariants((prev) => (prev.includes(variant) ? prev : [...prev, variant]))
  }

  useEffect(() => {
    let outerRaf = 0
    let innerRaf = 0

    const syncHash = () => {
      if (window.location.hash.replace(/^#/, '') !== 'certifications') {
        return
      }
      setCvViewMode('structured')
      window.cancelAnimationFrame(outerRaf)
      window.cancelAnimationFrame(innerRaf)
      outerRaf = window.requestAnimationFrame(() => {
        innerRaf = window.requestAnimationFrame(() => {
          document.getElementById('certifications')?.scrollIntoView({ behavior: 'auto', block: 'start' })
        })
      })
    }

    syncHash()
    window.addEventListener('hashchange', syncHash)
    return () => {
      window.removeEventListener('hashchange', syncHash)
      window.cancelAnimationFrame(outerRaf)
      window.cancelAnimationFrame(innerRaf)
    }
  }, [setCvViewMode])

  const activeDoc = cvDocs.variants.find((doc) => doc.variant === selectedVariant) ?? cvDocs.primary

  const handleDownloadClick = (source: string) => {
    trackEvent(CLIENT_ANALYTICS_EVENTS.cvPdfDownloaded, {
      source,
      fileName: activeDoc.fileName,
    })
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      {/* Top Editorial Header */}
      <header className="space-y-6 border-b border-border/60 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          {backLinkSlot}

          <span className="font-mono text-[11px] text-muted-foreground">
            {activeDoc.exists
              ? `PDF · ${activeDoc.sizeKb} KB · ${labels.updatedLabel} ${activeDoc.updatedAt}`
              : labels.missingPdfBadge}
          </span>
        </div>

        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          {identitySlot}
          <CvDownloadActions
            cvMeta={activeDoc}
            downloadLabel={labels.downloadPdfBtn}
            openFullscreenLabel={labels.openFullscreenBtn}
          />
        </div>

        {contactsSlot}
      </header>

      {/* Mode Switcher: Visual PDF Document vs Full Structured Web Resume */}
      <Tabs
        value={viewMode}
        onValueChange={(nextValue) => {
          if (nextValue === 'pdf' || nextValue === 'structured') {
            setCvViewMode(nextValue)
          }
        }}
        className="space-y-6 pt-2 sm:pt-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 print:hidden">
          <TabsList variant="underline" className="w-auto border-b-0">
            <TabsTrigger variant="underline" value="pdf" className="gap-1.5 text-xs sm:text-sm">
              <FileText className="h-3.5 w-3.5" />
              <span>{labels.tabPdfPreview}</span>
            </TabsTrigger>

            <TabsTrigger variant="underline" value="structured" className="gap-1.5 text-xs sm:text-sm">
              <LayoutList className="h-3.5 w-3.5" />
              <span>{labels.tabStructuredCv}</span>
            </TabsTrigger>
          </TabsList>

          <span className="hidden pb-2 font-mono text-[11px] text-muted-foreground md:inline">
            {labels.mobileViewerHint}
          </span>
        </div>

        <TabsContent value="pdf" forceMount className="mt-0 space-y-4 data-[state=inactive]:hidden">
          <Activity mode={viewMode === 'pdf' ? 'visible' : 'hidden'}>
            <CvPdfViewer
              cvDocs={cvDocs}
              activeDoc={activeDoc}
              mountedVariants={mountedVariants}
              labels={labels}
              tabStructuredCvLabel={labels.tabStructuredCv}
              onSelectVariant={setCvPdfVariant}
              onEnsureVariantMounted={ensureVariantMounted}
              onSwitchToStructured={() => setCvViewMode('structured')}
              onTrackDownload={handleDownloadClick}
            />
          </Activity>
        </TabsContent>

        <TabsContent value="structured" forceMount className="mt-0 data-[state=inactive]:hidden">
          <Activity mode={viewMode === 'structured' ? 'visible' : 'hidden'}>{structuredSlot}</Activity>
        </TabsContent>
      </Tabs>

      <div className="pt-6 sm:pt-8 lg:mx-10">{discoverabilitySlot}</div>
    </div>
  )
}
