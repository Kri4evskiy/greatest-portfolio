'use client'

import { Button, ToggleGroup, ToggleGroupItem } from '@repo/ui'
import { Download, ExternalLink, FileText, LayoutList } from 'lucide-react'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import type { CvDocumentOption, CvDocumentsCollection, CvDocumentVariant, CvFileMetadata } from '../../cv-file'

export interface CvPdfViewerLabels {
  downloadPdfBtn: string
  openFullscreenBtn: string
  pdfVariantAria: string
  variantAtsLabel: string
  variantAtsHint: string
  variantVisualLabel: string
  variantVisualHint: string
  mobilePdfBanner: string
  pdfFallbackText: string
}

export function CvDownloadActions({
  cvMeta,
  downloadLabel,
  openFullscreenLabel,
}: {
  cvMeta: CvFileMetadata
  downloadLabel: string
  openFullscreenLabel: string
}) {
  const handleDownloadClick = (source: string) => {
    trackEvent(CLIENT_ANALYTICS_EVENTS.cvPdfDownloaded, {
      source,
      fileName: cvMeta.fileName,
    })
  }

  return (
    <div className="flex flex-col gap-2 print:hidden sm:flex-row sm:flex-wrap sm:items-center">
      <Button asChild variant="accent" className="h-9 gap-2 px-4 text-xs sm:text-sm">
        <a
          href={cvMeta.publicUrl}
          download={cvMeta.downloadFileName}
          onClick={() => handleDownloadClick('cv_page_primary_btn')}
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>{downloadLabel}</span>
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
          <span>{openFullscreenLabel}</span>
        </a>
      </Button>
    </div>
  )
}

interface CvPdfViewerProps {
  cvDocs: CvDocumentsCollection
  activeDoc: CvDocumentOption
  mountedVariants: readonly CvDocumentVariant[]
  labels: CvPdfViewerLabels
  tabStructuredCvLabel: string
  onSelectVariant: (variant: CvDocumentVariant) => void
  onEnsureVariantMounted: (variant: CvDocumentVariant) => void
  onSwitchToStructured: () => void
  onTrackDownload: (source: string) => void
}

export function CvPdfViewer({
  cvDocs,
  activeDoc,
  mountedVariants,
  labels,
  tabStructuredCvLabel,
  onSelectVariant,
  onEnsureVariantMounted,
  onSwitchToStructured,
  onTrackDownload,
}: CvPdfViewerProps) {
  const activeVariantHint = activeDoc.variant === 'ats' ? labels.variantAtsHint : labels.variantVisualHint

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      {cvDocs.variants.length > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <ToggleGroup
            type="single"
            variant="segmented"
            size="sm"
            value={activeDoc.variant}
            aria-label={labels.pdfVariantAria}
            onValueChange={(next) => {
              if (next === 'ats' || next === 'visual') {
                onEnsureVariantMounted(next)
                onSelectVariant(next)
              }
            }}
          >
            {cvDocs.variants.map((doc) => (
              <ToggleGroupItem
                key={doc.variant}
                value={doc.variant}
                className="border border-transparent data-[state=on]:border-brand-accent/45"
                onPointerEnter={() => onEnsureVariantMounted(doc.variant)}
                onFocus={() => onEnsureVariantMounted(doc.variant)}
              >
                {doc.variant === 'ats' ? labels.variantAtsLabel : labels.variantVisualLabel}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <span className="font-mono text-[11px] text-muted-foreground">{activeVariantHint}</span>
        </div>
      ) : null}

      {/* Mobile Helper Banner (< md): Native Fullscreen / Download for Multi-Page PDFs */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-brand-accent/25 bg-brand-accent/5 p-3.5 text-xs md:hidden">
        <p className="leading-relaxed text-foreground/90">{labels.mobilePdfBanner}</p>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="accent" size="sm" className="h-8 gap-1.5 font-mono text-xs">
            <a
              href={activeDoc.publicUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => onTrackDownload('cv_mobile_open_new_tab')}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{labels.openFullscreenBtn}</span>
            </a>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onSwitchToStructured}
            className="h-8 gap-1.5 font-mono text-xs"
          >
            <LayoutList className="h-3.5 w-3.5" />
            <span>{tabStructuredCvLabel}</span>
          </Button>
        </div>
      </div>

      {/* Dual-Mounted Embedded PDF Frame (A4 sheet width ~100% zoom, zero PDFium unmount flicker) */}
      <div className="relative h-[72dvh] min-h-130 w-full overflow-hidden rounded-xl border border-border/80 bg-surface-subtle/50 shadow-xs md:h-[84dvh] md:min-h-190">
        {cvDocs.variants
          .filter((doc) => mountedVariants.includes(doc.variant))
          .map((doc) => {
            const isActive = doc.variant === activeDoc.variant
            const variantLabel = doc.variant === 'ats' ? labels.variantAtsLabel : labels.variantVisualLabel
            return (
              <object
                key={doc.variant}
                data={`${doc.publicUrl}#navpanes=0&view=FitH`}
                type="application/pdf"
                aria-label={`Stanislav Krychevskyi CV (${variantLabel})`}
                aria-hidden={!isActive}
                tabIndex={isActive ? undefined : -1}
                className={`absolute inset-0 h-full w-full transition-opacity duration-200 ${
                  isActive ? 'visible z-10 opacity-100' : 'invisible pointer-events-none z-0 opacity-0'
                }`}
              >
                <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
                  <FileText className="h-10 w-10 text-brand-accent" />
                  <p className="max-w-md text-sm text-muted-foreground">{labels.pdfFallbackText}</p>
                  <Button asChild variant="accent" className="gap-2">
                    <a
                      href={doc.publicUrl}
                      download={doc.downloadFileName}
                      onClick={() =>
                        trackEvent(CLIENT_ANALYTICS_EVENTS.cvPdfDownloaded, {
                          source: 'cv_object_fallback',
                          fileName: doc.fileName,
                        })
                      }
                    >
                      <Download className="h-4 w-4" />
                      <span>{labels.downloadPdfBtn}</span>
                    </a>
                  </Button>
                </div>
              </object>
            )
          })}
      </div>
    </div>
  )
}
