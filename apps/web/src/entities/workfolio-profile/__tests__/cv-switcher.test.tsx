import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { uiStore } from '@/shared/store/use-ui-store'
import { type CvDocumentsCollection, getCvDocumentsCollection } from '../cv-file'
import { CvDocumentWorkspace, type CvWorkspaceLabels } from '../ui/cv/cv-view-tabs'

const { trackEventMock, useTrackExplorationMock } = vi.hoisted(() => ({
  trackEventMock: vi.fn(),
  useTrackExplorationMock: vi.fn(),
}))

vi.mock('@/shared/hooks/use-track-exploration', () => ({
  useTrackExploration: useTrackExplorationMock,
}))

vi.mock('@/shared/hooks/use-cached-auth', () => ({
  useCachedAuth: () => ({ isUnlocked: false }),
}))

vi.mock('@/shared/i18n/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  Link: ({ children, href, ...props }: { children: ReactNode; href: string } & Record<string, unknown>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/shared/lib/analytics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/lib/analytics')>()
  return {
    ...actual,
    trackEvent: trackEventMock,
  }
})

const SAMPLE_CV_DOCS: CvDocumentsCollection = {
  defaultVariant: 'ats',
  primary: {
    variant: 'ats',
    exists: true,
    fileName: 'CV_Stanislav_Krychevskyi_Senior_Fullstack_Engineer.pdf',
    publicUrl: '/cv/CV_Stanislav_Krychevskyi_Senior_Fullstack_Engineer.pdf?v=1001',
    downloadFileName: 'Stanislav_Krychevskyi_CV_ATS.pdf',
    sizeKb: 159,
    updatedAt: '2026-12-29',
  },
  variants: [
    {
      variant: 'ats',
      exists: true,
      fileName: 'CV_Stanislav_Krychevskyi_Senior_Fullstack_Engineer.pdf',
      publicUrl: '/cv/CV_Stanislav_Krychevskyi_Senior_Fullstack_Engineer.pdf?v=1001',
      downloadFileName: 'Stanislav_Krychevskyi_CV_ATS.pdf',
      sizeKb: 159,
      updatedAt: '2026-12-29',
    },
    {
      variant: 'visual',
      exists: true,
      fileName: 'CV_Krichevskiy_Fullstack_colored.pdf',
      publicUrl: '/cv/CV_Krichevskiy_Fullstack_colored.pdf?v=1002',
      downloadFileName: 'Stanislav_Krychevskyi_CV_Visual.pdf',
      sizeKb: 182,
      updatedAt: '2026-12-29',
    },
  ],
}

const SAMPLE_CV_LABELS: CvWorkspaceLabels = {
  downloadPdfBtn: 'Download CV (PDF)',
  openFullscreenBtn: 'Open PDF in New Tab',
  updatedLabel: 'Updated:',
  missingPdfBadge: 'PDF not found',
  tabPdfPreview: 'PDF Document',
  tabStructuredCv: 'Full Web / ATS Version',
  mobileViewerHint: 'Embedded PDF preview',
  pdfVariantAria: 'PDF version',
  variantAtsLabel: 'ATS Classic (B&W)',
  variantAtsHint: 'Clean monochrome layout · ATS-optimized',
  variantVisualLabel: 'Visual (Colored)',
  variantVisualHint: 'Compact editorial layout · With photo',
  mobilePdfBanner: 'Open fullscreen for multi-page mobile viewing.',
  pdfFallbackText: 'Preview unavailable in this browser.',
}

describe('Dual-CV Loader & Switcher', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    uiStore.getState().actions.setCvViewMode('pdf')
    uiStore.getState().actions.setCvPdfVariant(null)
  })

  it('deterministically resolves ATS monochrome PDF first and Visual colored PDF second from public/cv', () => {
    const collection = getCvDocumentsCollection()

    expect(collection.defaultVariant).toBe('ats')
    expect(collection.variants.map((doc) => doc.variant)).toEqual(['ats', 'visual'])
    expect(collection.variants[0]?.fileName).toBe('CV_Stanislav_Krychevskyi_Senior_Fullstack_Engineer.pdf')
    expect(collection.variants[0]?.exists).toBe(true)
    expect(collection.variants[1]?.fileName).toBe('CV_Krichevskiy_Fullstack_colored.pdf')
    expect(collection.variants[1]?.exists).toBe(true)
    expect(collection.primary.fileName).toBe('CV_Stanislav_Krychevskyi_Senior_Fullstack_Engineer.pdf')
  })

  it('defaults to ATS Classic (B&W), syncs viewer/actions/meta when toggling Visual (Colored), and tracks download', () => {
    const { container } = render(
      <CvDocumentWorkspace
        cvDocs={SAMPLE_CV_DOCS}
        labels={SAMPLE_CV_LABELS}
        backLinkSlot={<a href="/">Back to Profile</a>}
        identitySlot={<h1>Stanislav Krychevskyi</h1>}
        contactsSlot={<div>Contacts</div>}
        discoverabilitySlot={<aside>Discover</aside>}
        structuredSlot={<article>Structured CV</article>}
      />,
    )

    const atsToggle = screen.getByRole('radio', { name: 'ATS Classic (B&W)' })
    const visualToggle = screen.getByRole('radio', { name: 'Visual (Colored)' })
    expect(atsToggle.getAttribute('aria-checked')).toBe('true')
    expect(visualToggle.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('PDF · 159 KB · Updated: 2026-12-29')).toBeTruthy()
    expect(screen.getByText('Clean monochrome layout · ATS-optimized')).toBeTruthy()

    const getObjects = () => Array.from(container.querySelectorAll('object'))
    const getActiveObject = () => container.querySelector('object[aria-hidden="false"]')
    const getObjectData = () => getActiveObject()?.getAttribute('data')

    expect(getObjects()).toHaveLength(1)
    expect(getObjectData()).toBe(
      '/cv/CV_Stanislav_Krychevskyi_Senior_Fullstack_Engineer.pdf?v=1001#navpanes=0&view=FitH',
    )

    const initialDownload = screen.getAllByRole('link', { name: 'Download CV (PDF)' })[0]
    expect(initialDownload?.getAttribute('href')).toBe(
      '/cv/CV_Stanislav_Krychevskyi_Senior_Fullstack_Engineer.pdf?v=1001',
    )
    expect(initialDownload?.getAttribute('download')).toBe('Stanislav_Krychevskyi_CV_ATS.pdf')

    fireEvent.click(visualToggle)

    expect(visualToggle.getAttribute('aria-checked')).toBe('true')
    expect(atsToggle.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('PDF · 182 KB · Updated: 2026-12-29')).toBeTruthy()
    expect(screen.getByText('Compact editorial layout · With photo')).toBeTruthy()
    expect(getObjects()).toHaveLength(2)
    expect(getObjectData()).toBe('/cv/CV_Krichevskiy_Fullstack_colored.pdf?v=1002#navpanes=0&view=FitH')
    const atsObject = getObjects().find((el) => el.getAttribute('data')?.includes('Senior_Fullstack_Engineer'))
    expect(atsObject?.getAttribute('aria-hidden')).toBe('true')

    const visualDownload = screen.getAllByRole('link', { name: 'Download CV (PDF)' })[0]
    expect(visualDownload?.getAttribute('href')).toBe('/cv/CV_Krichevskiy_Fullstack_colored.pdf?v=1002')
    expect(visualDownload?.getAttribute('download')).toBe('Stanislav_Krychevskyi_CV_Visual.pdf')

    const visualOpenTab = screen.getAllByRole('link', { name: 'Open PDF in New Tab' })[0]
    expect(visualOpenTab?.getAttribute('href')).toBe('/cv/CV_Krichevskiy_Fullstack_colored.pdf?v=1002')

    if (visualDownload) {
      fireEvent.click(visualDownload)
    }
    expect(trackEventMock).toHaveBeenCalledWith('cv_pdf_downloaded', {
      source: 'cv_page_primary_btn',
      fileName: 'CV_Krichevskiy_Fullstack_colored.pdf',
    })

    // Re-clicking active toggle item must not deselect to empty state
    fireEvent.click(visualToggle)
    expect(visualToggle.getAttribute('aria-checked')).toBe('true')
    expect(getObjectData()).toBe('/cv/CV_Krichevskiy_Fullstack_colored.pdf?v=1002#navpanes=0&view=FitH')

    // Switching back keeps both PDFium <object> instances mounted with zero flicker
    fireEvent.click(atsToggle)
    expect(atsToggle.getAttribute('aria-checked')).toBe('true')
    expect(getObjects()).toHaveLength(2)
    expect(getObjectData()).toBe(
      '/cv/CV_Stanislav_Krychevskyi_Senior_Fullstack_Engineer.pdf?v=1001#navpanes=0&view=FitH',
    )
    const visualObject = getObjects().find((el) => el.getAttribute('data')?.includes('Fullstack_colored'))
    expect(visualObject?.getAttribute('aria-hidden')).toBe('true')
  })

  it('auto-switches to Full Web / ATS Version and scrolls #certifications into view on hash navigation', () => {
    const originalHash = window.location.hash
    const rafQueue: FrameRequestCallback[] = []
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    const cancelRafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)
    const scrollIntoViewMock = vi.fn()
    const origScrollIntoView = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scrollIntoViewMock

    try {
      window.location.hash = '#certifications'
      render(
        <CvDocumentWorkspace
          cvDocs={SAMPLE_CV_DOCS}
          labels={SAMPLE_CV_LABELS}
          backLinkSlot={<a href="/">Back to Profile</a>}
          identitySlot={<h1>Stanislav Krychevskyi</h1>}
          contactsSlot={<div>Contacts</div>}
          discoverabilitySlot={<aside>Discover</aside>}
          structuredSlot={
            <article>
              <section id="certifications">Certifications</section>
            </article>
          }
        />,
      )

      while (rafQueue.length > 0) {
        const next = rafQueue.shift()
        next?.(0)
      }

      const structuredTab = screen.getByRole('tab', { name: 'Full Web / ATS Version' })
      expect(structuredTab.getAttribute('aria-selected')).toBe('true')
      expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
    } finally {
      window.location.hash = originalHash
      rafSpy.mockRestore()
      cancelRafSpy.mockRestore()
      Element.prototype.scrollIntoView = origScrollIntoView
    }
  })

  it('preserves active CV view mode and PDF variant across remounts (locale switch)', async () => {
    const user = userEvent.setup()
    const props = {
      cvDocs: SAMPLE_CV_DOCS,
      labels: SAMPLE_CV_LABELS,
      backLinkSlot: <a href="/">Back to Profile</a>,
      identitySlot: <h1>Stanislav Krychevskyi</h1>,
      contactsSlot: <div>Contacts</div>,
      discoverabilitySlot: <aside>Discover</aside>,
      structuredSlot: <article>Structured CV</article>,
    }

    const firstRender = render(<CvDocumentWorkspace {...props} />)

    fireEvent.click(screen.getByRole('radio', { name: 'Visual (Colored)' }))
    await user.click(screen.getByRole('tab', { name: 'Full Web / ATS Version' }))
    expect(screen.getByRole('tab', { name: 'Full Web / ATS Version' }).getAttribute('aria-selected')).toBe('true')

    firstRender.unmount()

    const { container } = render(<CvDocumentWorkspace {...props} />)

    expect(screen.getByRole('tab', { name: 'Full Web / ATS Version' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('PDF · 182 KB · Updated: 2026-12-29')).toBeTruthy()

    await user.click(screen.getByRole('tab', { name: 'PDF Document' }))

    const visualToggle = screen.getByRole('radio', { name: 'Visual (Colored)' })
    expect(visualToggle.getAttribute('aria-checked')).toBe('true')
    expect(container.querySelector('object[aria-hidden="false"]')?.getAttribute('data')).toBe(
      '/cv/CV_Krichevskiy_Fullstack_colored.pdf?v=1002#navpanes=0&view=FitH',
    )
  })
})
