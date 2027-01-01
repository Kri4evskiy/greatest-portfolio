import { type SupportedLocale, TECH_RADAR_COUNT } from '@repo/shared-schemas'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/shared/i18n/navigation'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { CopyEmailButton } from '@/shared/ui/copy-email-button'
import { AUTHOR_PROFILE, pickLocalized } from '../../author-profile'
import type { CvDocumentsCollection } from '../../cv-file'
import { CvDiscoverabilityLinks } from './cv-discoverability-links'
import { CvStructuredResume } from './cv-structured-resume'
import { CvDocumentWorkspace, type CvWorkspaceLabels } from './cv-view-tabs'

interface CvDocumentShowcaseProps {
  cvDocs: CvDocumentsCollection
  locale: SupportedLocale
  architectureNotesCount: number
  labCount: number
}

/**
 * Server Component showcase for `/[locale]/cv`:
 * Projects only the active locale from `author-profile.ts` on the server and passes
 * pre-rendered RSC slots plus resolved UI labels into `CvDocumentWorkspace`.
 */
export async function CvDocumentShowcase({
  cvDocs,
  locale,
  architectureNotesCount,
  labCount,
}: CvDocumentShowcaseProps) {
  const [t, tFooter] = await Promise.all([
    getTranslations({ locale, namespace: 'CvPage' }),
    getTranslations({ locale, namespace: 'Footer' }),
  ])

  const backLinkNode = (
    <Link
      href={APP_ROUTES.home}
      className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="h-3.5 w-3.5" />
      <span>{t('backToWorkfolio')}</span>
    </Link>
  )

  const identityNode = (
    <div className="space-y-1.5">
      <h1 className="text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">
        {pickLocalized(AUTHOR_PROFILE.fullName, locale)}
      </h1>
      <p className="font-mono text-xs text-muted-foreground sm:text-sm">
        <span className="text-brand-accent">{pickLocalized(AUTHOR_PROFILE.roleTitle, locale)}</span>
        <span className="mx-2 text-border">/</span>
        <span>{pickLocalized(AUTHOR_PROFILE.location, locale)}</span>
      </p>
    </div>
  )

  const contactsNode = (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
      <a
        href={AUTHOR_PROFILE.contacts.telegramUrl}
        target="_blank"
        rel="noreferrer"
        className="group inline-flex items-center gap-1 transition-colors hover:text-foreground"
      >
        <span>Telegram ({AUTHOR_PROFILE.contacts.telegramHandle})</span>
        <ArrowUpRight className="h-3 w-3 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </a>
      <a
        href={AUTHOR_PROFILE.contacts.linkedinUrl}
        target="_blank"
        rel="noreferrer"
        className="group inline-flex items-center gap-1 transition-colors hover:text-foreground"
      >
        <span>LinkedIn</span>
        <ArrowUpRight className="h-3 w-3 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </a>
      <a
        href={AUTHOR_PROFILE.contacts.githubUrl}
        target="_blank"
        rel="noreferrer"
        className="group inline-flex items-center gap-1 transition-colors hover:text-foreground"
      >
        <span>GitHub</span>
        <ArrowUpRight className="h-3 w-3 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </a>
      <CopyEmailButton
        email={AUTHOR_PROFILE.contacts.email}
        copyLabel={tFooter('copyEmail')}
        copiedLabel={tFooter('emailCopied')}
        className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-brand-accent"
      />
    </div>
  )

  const discoverabilityNode = (
    <aside className="flex flex-col justify-between gap-5 rounded-xl border border-border/70 bg-surface-subtle/60 p-5 print:hidden sm:p-6 lg:flex-row lg:items-center">
      <div className="min-w-0 space-y-1 lg:max-w-md">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-brand-accent">
          {t('discoverabilityLabel')}
        </p>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-[13px]">{t('discoverabilityDesc')}</p>
      </div>

      <CvDiscoverabilityLinks
        notesLabel={t('discoverabilityNotes', { count: architectureNotesCount })}
        statusLabel={t('discoverabilityStatus')}
        labLabel={t('discoverabilityLab', { count: labCount })}
        radarLabel={t('discoverabilityRadar', { count: TECH_RADAR_COUNT })}
      />
    </aside>
  )

  const workspaceLabels: CvWorkspaceLabels = {
    downloadPdfBtn: t('downloadPdfBtn'),
    openFullscreenBtn: t('openFullscreenBtn'),
    updatedLabel: t('updatedLabel'),
    missingPdfBadge: t('missingPdfBadge'),
    tabPdfPreview: t('tabPdfPreview'),
    tabStructuredCv: t('tabStructuredCv'),
    mobileViewerHint: t('mobileViewerHint'),
    pdfVariantAria: t('pdfVariantAria'),
    variantAtsLabel: t('variantAtsLabel'),
    variantAtsHint: t('variantAtsHint'),
    variantVisualLabel: t('variantVisualLabel'),
    variantVisualHint: t('variantVisualHint'),
    mobilePdfBanner: t('mobilePdfBanner'),
    pdfFallbackText: t('pdfFallbackText'),
  }

  return (
    <CvDocumentWorkspace
      cvDocs={cvDocs}
      labels={workspaceLabels}
      backLinkSlot={backLinkNode}
      identitySlot={identityNode}
      contactsSlot={contactsNode}
      discoverabilitySlot={discoverabilityNode}
      structuredSlot={<CvStructuredResume locale={locale} />}
    />
  )
}
