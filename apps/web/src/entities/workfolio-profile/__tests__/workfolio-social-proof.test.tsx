import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  type GuidedExplorationLabels,
  GuidedExplorationTour,
  WorkspaceUnlockButton,
} from '../ui/closing-cta/workfolio-closing-cta-islands'
import { CertificationActionControl } from '../ui/cv/certification-actions'
import { RecommendationQuoteBody, TrackedRecommendationLink } from '../ui/endorsements/endorsements-islands'
import { HeroActionRow } from '../ui/hero/hero-action-row'
import { HeroMonogramCodeOrbit } from '../ui/hero/hero-monogram-code-orbit'
import { ImpactMetricsStrip } from '../ui/shared/impact-metrics-strip'

const { pushMock, openAuthModalMock, openCommandPaletteMock, trackEventMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  openAuthModalMock: vi.fn(),
  openCommandPaletteMock: vi.fn(),
  trackEventMock: vi.fn(),
}))

vi.mock('@/shared/i18n/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  Link: ({ children, href, ...props }: { children: ReactNode; href: string } & Record<string, unknown>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/shared/hooks/use-cached-auth', () => ({
  useCachedAuth: () => ({ isUnlocked: false }),
}))

vi.mock('@/shared/store/use-ui-store', () => ({
  useUIActions: () => ({
    openAuthModal: openAuthModalMock,
    openCommandPalette: openCommandPaletteMock,
  }),
}))

vi.mock('@/shared/lib/analytics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/lib/analytics')>()
  return {
    ...actual,
    trackEvent: trackEventMock,
  }
})

describe('Workfolio Social Proof, Certifications & Migrated Closing Tour', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders short recommendation quotes directly without a toggle button', () => {
    render(
      <RecommendationQuoteBody
        quote="Great developer and reliable teammate."
        readMoreLabel="Read more"
        readLessLabel="Show less"
      />,
    )

    expect(screen.getByText('Great developer and reliable teammate.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Read more' })).toBeNull()
  })

  it('keeps full long recommendation text in the DOM while clamping visually and toggling aria-expanded', () => {
    const longQuote =
      'Paragraph one introduces strong technical delivery across high-load React and Next.js platforms with strict TypeScript standards, reliable architectural patterns, and disciplined performance tuning.\n\nParagraph two highlights calm communication, root-cause debugging speed, ownership mindset, and reliable collaboration across QA, design, product, and backend engineering teams on production launches.'

    expect(longQuote.length).toBeGreaterThan(360)

    const { container } = render(
      <RecommendationQuoteBody quote={longQuote} readMoreLabel="Read more" readLessLabel="Show less" />,
    )

    expect(screen.getByText(/Paragraph two highlights calm communication/)).toBeTruthy()
    const blockquote = container.querySelector('blockquote')
    expect(blockquote?.className).toContain('line-clamp-4')

    const toggle = screen.getByRole('button', { name: 'Read more' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(toggle)
    expect(blockquote?.className).not.toContain('line-clamp-4')
    const expandedToggle = screen.getByRole('button', { name: 'Show less' })
    expect(expandedToggle.getAttribute('aria-expanded')).toBe('true')
  })

  it('renders safe LinkedIn outbound link and tracks recommendation_link_clicked', () => {
    render(
      <TrackedRecommendationLink
        href="https://www.linkedin.com/in/kri4evskiy/details/recommendations/?detailScreenTabIndex=0"
        label="Verify all 8 on LinkedIn"
        source="home_endorsements"
      />,
    )

    const link = screen.getByRole('link', { name: 'Verify all 8 on LinkedIn' })
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    expect(link.getAttribute('target')).toBe('_blank')

    fireEvent.click(link)
    expect(trackEventMock).toHaveBeenCalledWith('recommendation_link_clicked', {
      source: 'home_endorsements',
      target: 'linkedin_recommendations',
    })
  })

  it('renders Verify before Preview when both exist and only Preview for official NestJS certificates', () => {
    const { unmount } = render(
      <CertificationActionControl
        certificationId="anthropic-claude-code"
        issuer="Anthropic"
        title="Claude Code in Action"
        credentialId="cirfruw735en"
        dateLabel="Jul 2026"
        source="cv_certifications"
        verifyUrl="https://verify.skilljar.com/c/cirfruw735en"
        previewImagePath="/certificates/anthropic-claude-code.webp"
        verifyLabel="Verify"
        previewLabel="Preview"
        linkedinAllUrl="https://www.linkedin.com/in/kri4evskiy/details/certifications/"
        linkedinAllLabel="View all on LinkedIn"
        credentialIdLabel="ID"
      />,
    )

    const verifyLink = screen.getByRole('link', { name: 'Verify' })
    const previewButton = screen.getByRole('button', { name: 'Preview' })
    expect(verifyLink.getAttribute('href')).toBe('https://verify.skilljar.com/c/cirfruw735en')
    expect(verifyLink.getAttribute('rel')).toBe('noopener noreferrer')
    expect(verifyLink.compareDocumentPosition(previewButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(verifyLink)
    expect(trackEventMock).toHaveBeenCalledWith('certification_link_clicked', {
      certificationId: 'anthropic-claude-code',
      issuer: 'Anthropic',
      action: 'verify',
      source: 'cv_certifications',
    })

    fireEvent.click(previewButton)
    expect(trackEventMock).toHaveBeenCalledWith('certification_link_clicked', {
      certificationId: 'anthropic-claude-code',
      issuer: 'Anthropic',
      action: 'preview',
      source: 'cv_certifications',
    })
    const anthropicImg = screen.getByRole('img', { name: 'Claude Code in Action — Anthropic' })
    expect(anthropicImg.getAttribute('src')).toBe('/certificates/anthropic-claude-code.webp')

    unmount()

    render(
      <CertificationActionControl
        certificationId="nestjs-advanced-concepts"
        issuer="NestJS (Official)"
        title="NestJS Advanced Concepts"
        credentialId="cert_1t688m7q"
        dateLabel="Oct 2026"
        source="cv_certifications"
        previewImagePath="/certificates/nestjs-advanced-concepts.webp"
        verifyLabel="Verify"
        previewLabel="Preview"
        linkedinAllUrl="https://www.linkedin.com/in/kri4evskiy/details/certifications/"
        linkedinAllLabel="View all on LinkedIn"
        credentialIdLabel="ID"
      />,
    )

    expect(screen.queryByRole('link', { name: 'Verify' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
    expect(trackEventMock).toHaveBeenCalledWith('certification_link_clicked', {
      certificationId: 'nestjs-advanced-concepts',
      issuer: 'NestJS (Official)',
      action: 'preview',
      source: 'cv_certifications',
    })
    const previewImg = screen.getByRole('img', { name: 'NestJS Advanced Concepts — NestJS (Official)' })
    expect(previewImg.getAttribute('src')).toBe('/certificates/nestjs-advanced-concepts.webp')
  })

  it('renders migrated 6-milestone exploration tour and workspace unlock island without NextIntlClientProvider', () => {
    const labels: GuidedExplorationLabels = {
      heading: 'Interactive Site Tour',
      progressByCount: [
        'Explored 0 / 6 live systems',
        'Explored 1 / 6 live systems',
        'Explored 2 / 6 live systems',
        'Explored 3 / 6 live systems',
        'Explored 4 / 6 live systems',
        'Explored 5 / 6 live systems',
      ],
      progressAllDone: 'All 6 live systems explored',
      nextPrefix: 'Next:',
      stepLabels: {
        cmd_k: '⌘K Search',
        this_project_kb: 'This Project',
        tech_radar_adr: '19 ADRs',
        cv_view: 'CV & PDF',
        system_status: 'Live Status',
        interactive_lab: 'Interactive Lab',
      },
      nextSteps: {
        cmd_k: 'Press ⌘K to search notes & ADRs',
        this_project_kb: 'Read a This Project deep-dive',
        tech_radar_adr: 'Browse Architecture & 19 ADRs',
        cv_view: 'Open the PDF & ATS CV showcase',
        system_status: 'Inspect live API, Redis & SSE',
        interactive_lab: 'Try a sandbox in the Interactive Lab',
      },
    }

    render(
      <>
        <WorkspaceUnlockButton unlockCta="Unlock Engineering Workspace" openKbCta="Open Knowledge Base" />
        <GuidedExplorationTour labels={labels} />
      </>,
    )

    expect(screen.getByText('Interactive Site Tour')).toBeTruthy()
    expect(screen.getByText('Explored 0 / 6 live systems')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '⌘K Search' }))
    expect(openCommandPaletteMock).toHaveBeenCalledWith('')

    fireEvent.click(screen.getByRole('button', { name: 'Interactive Lab' }))
    expect(openAuthModalMock).toHaveBeenCalledWith('/lab')
    expect(trackEventMock).toHaveBeenCalledWith('auth_modal_opened', { source: 'bento_step_interactive_lab' })

    fireEvent.click(screen.getByRole('button', { name: 'Unlock Engineering Workspace' }))
    expect(openAuthModalMock).toHaveBeenCalledWith('/knowledge-base')
    expect(trackEventMock).toHaveBeenCalledWith('auth_modal_opened', { source: 'home_closing_cta' })
  })

  it('renders HeroActionRow with direct unlocked links to /architecture and /cv', () => {
    render(<HeroActionRow ctaPrimary="Explore Architecture" ctaSecondary="View CV (PDF)" />)

    const archLink = screen.getByRole('link', { name: 'Explore Architecture' })
    expect(archLink.getAttribute('href')).toBe('/architecture')
    expect(archLink.querySelector('.lucide-lock')).toBeNull()

    const cvLink = screen.getByRole('link', { name: 'View CV (PDF)' })
    expect(cvLink.getAttribute('href')).toBe('/cv')

    fireEvent.click(archLink)
    expect(openAuthModalMock).not.toHaveBeenCalled()
  })

  it('highlights all 4 KPI labels in ImpactMetricsStrip with text-brand-accent', () => {
    const { container } = render(<ImpactMetricsStrip locale="en" variant="hero" />)

    const labels = container.querySelectorAll('dt')
    expect(labels).toHaveLength(4)
    for (const label of labels) {
      expect(label.className).toContain('text-brand-accent')
    }
  })

  it('renders decorative aria-hidden SK monogram SVG using theme CSS variables', () => {
    const { container } = render(<HeroMonogramCodeOrbit />)

    const wrapper = container.firstElementChild
    expect(wrapper?.getAttribute('aria-hidden')).toBe('true')
    const svg = container.querySelector('svg')
    expect(svg).toBeTruthy()
    const html = svg?.innerHTML ?? ''
    expect(html).toContain('hsl(var(--brand-accent))')
    expect(html).toContain('hsl(var(--foreground))')
  })
})
