'use client'

import { type AuthModalOpenSource, EXPLORATION_STEPS } from '@repo/shared-schemas'
import { Button, Tabs, TabsContent, TabsList, TabsTrigger, ToggleGroup, ToggleGroupItem } from '@repo/ui'
import { ArrowUpRight, Download, ExternalLink, FileText, LayoutList, Lock } from 'lucide-react'
import { Activity, type ReactNode, useEffect, useState } from 'react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { useTrackExploration } from '@/shared/hooks/use-track-exploration'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { Link, useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useUIActions } from '@/shared/store/use-ui-store'
import type { CvDocumentsCollection, CvDocumentVariant, CvFileMetadata } from '../../cv-file'

type CvViewMode = 'pdf' | 'structured'

export interface CvWorkspaceLabels {
  downloadPdfBtn: string
  openFullscreenBtn: string
  updatedLabel: string
  missingPdfBadge: string
  tabPdfPreview: string
  tabStructuredCv: string
  mobileViewerHint: string
  pdfVariantAria: string
  variantAtsLabel: string
  variantAtsHint: string
  variantVisualLabel: string
  variantVisualHint: string
  mobilePdfBanner: string
  pdfFallbackText: string
}

function CvDownloadActions({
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
 * synchronized across header metadata, Download/Open actions, mobile helper banner,
 * and embedded PDF viewer while receiving server-rendered slots with 0 KB profile JS.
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
  const [selectedVariant, setSelectedVariant] = useState<CvDocumentVariant>(cvDocs.defaultVariant)
  const [mountedVariants, setMountedVariants] = useState<readonly CvDocumentVariant[]>([cvDocs.defaultVariant])
  const [viewMode, setViewMode] = useState<CvViewMode>('pdf')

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
      setViewMode('structured')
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
  }, [])

  const activeDoc = cvDocs.variants.find((doc) => doc.variant === selectedVariant) ?? cvDocs.primary
  const activeVariantHint = activeDoc.variant === 'ats' ? labels.variantAtsHint : labels.variantVisualHint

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
            setViewMode(nextValue)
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
                        ensureVariantMounted(next)
                        setSelectedVariant(next)
                      }
                    }}
                  >
                    {cvDocs.variants.map((doc) => (
                      <ToggleGroupItem
                        key={doc.variant}
                        value={doc.variant}
                        className="border border-transparent data-[state=on]:border-brand-accent/45"
                        onPointerEnter={() => ensureVariantMounted(doc.variant)}
                        onFocus={() => ensureVariantMounted(doc.variant)}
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
                      onClick={() => handleDownloadClick('cv_mobile_open_new_tab')}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{labels.openFullscreenBtn}</span>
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
                    <span>{labels.tabStructuredCv}</span>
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

interface CvDiscoverabilityLinksProps {
  notesLabel: string
  statusLabel: string
  labLabel: string
  radarLabel: string
}

const DISCOVERABILITY_LINK_CLASS =
  'group h-9 justify-between gap-3 bg-background/60 px-3 text-xs font-medium text-foreground hover:border-brand-accent/45 hover:bg-background/90 hover:text-brand-accent'

export function CvDiscoverabilityLinks({ notesLabel, statusLabel, labLabel, radarLabel }: CvDiscoverabilityLinksProps) {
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
    <div className="grid w-full shrink-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:w-auto">
      <Button asChild variant="outline" size="sm" className={DISCOVERABILITY_LINK_CLASS}>
        <Link href={`${APP_ROUTES.architecture}#tech-radar`}>
          <span>{radarLabel}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
        </Link>
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => handleProtectedNavigate(`${APP_ROUTES.knowledgeBase}/this-project`, 'cv_discoverability_notes')}
        className={DISCOVERABILITY_LINK_CLASS}
      >
        <span className="inline-flex items-center gap-1.5">
          {!isUnlocked ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground" /> : null}
          <span>{notesLabel}</span>
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => handleProtectedNavigate(APP_ROUTES.lab, 'cv_discoverability_lab')}
        className={DISCOVERABILITY_LINK_CLASS}
      >
        <span className="inline-flex items-center gap-1.5">
          {!isUnlocked ? <Lock className="h-3 w-3 shrink-0 text-muted-foreground" /> : null}
          <span>{labLabel}</span>
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => handleProtectedNavigate(APP_ROUTES.systemStatus, 'cv_discoverability_status')}
        className={DISCOVERABILITY_LINK_CLASS}
      >
        <span className="inline-flex items-center gap-1.5">
          {isUnlocked ? (
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
          ) : (
            <Lock className="h-3 w-3 shrink-0 text-muted-foreground" />
          )}
          <span>{statusLabel}</span>
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
      </Button>
    </div>
  )
}
