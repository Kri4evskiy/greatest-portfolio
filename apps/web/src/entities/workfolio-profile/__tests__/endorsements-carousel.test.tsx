import { AUTHOR_RECOMMENDATIONS, pickLocalized } from '@repo/shared-schemas'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  EndorsementsCarousel,
  type EndorsementsCarouselLabels,
  type RecommendationCarouselItem,
} from '../ui/endorsements/endorsements-carousel'

const { scrollNextMock, scrollPrevMock, scrollToMock, trackEventMock, emblaState } = vi.hoisted(() => {
  const listeners = new Map<string, Set<() => void>>()
  return {
    scrollNextMock: vi.fn(),
    scrollPrevMock: vi.fn(),
    scrollToMock: vi.fn(),
    trackEventMock: vi.fn(),
    emblaState: {
      selectedIndex: 0,
      lastOptions: undefined as Record<string, unknown> | undefined,
      listeners,
      emitSelect(index: number) {
        this.selectedIndex = index
        const callbacks = listeners.get('select')
        if (callbacks) {
          for (const cb of callbacks) {
            cb()
          }
        }
      },
    },
  }
})

vi.mock('embla-carousel-react', () => ({
  default: (options?: Record<string, unknown>) => {
    emblaState.lastOptions = options
    const api = {
      selectedScrollSnap: () => emblaState.selectedIndex,
      scrollNext: () => {
        scrollNextMock()
        emblaState.emitSelect((emblaState.selectedIndex + 1) % AUTHOR_RECOMMENDATIONS.length)
      },
      scrollPrev: () => {
        scrollPrevMock()
        emblaState.emitSelect(
          (emblaState.selectedIndex - 1 + AUTHOR_RECOMMENDATIONS.length) % AUTHOR_RECOMMENDATIONS.length,
        )
      },
      scrollTo: (index: number) => {
        scrollToMock(index)
        emblaState.emitSelect(index)
      },
      on: (event: string, cb: () => void) => {
        const set = emblaState.listeners.get(event) ?? new Set<() => void>()
        set.add(cb)
        emblaState.listeners.set(event, set)
      },
      off: (event: string, cb: () => void) => {
        emblaState.listeners.get(event)?.delete(cb)
      },
    }
    return [() => undefined, api] as const
  },
}))

vi.mock('@/shared/lib/analytics', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/shared/lib/analytics')>()
  return {
    ...actual,
    trackEvent: trackEventMock,
  }
})

const ITEMS: RecommendationCarouselItem[] = AUTHOR_RECOMMENDATIONS.map((rec) => ({
  id: rec.id,
  authorName: rec.authorName,
  authorRole: rec.authorRole,
  relationshipLabel: rec.relationship === 'direct_manager' ? 'Direct Manager' : 'Teammate',
  dateLabel: pickLocalized(rec.dateLabel, 'en'),
  avatarPath: rec.avatarPath,
  quote: rec.quote,
}))

const LABELS: EndorsementsCarouselLabels = {
  carouselAria: 'Peer and manager recommendations carousel',
  prevSlide: 'Previous recommendation',
  nextSlide: 'Next recommendation',
  goToSlideLabels: AUTHOR_RECOMMENDATIONS.map((_, index) => `Go to recommendation ${index + 1}`),
  dragHint: 'Drag, swipe, or use arrows',
  originalBadge: 'Original · EN',
  readMore: 'Read more',
  verifyAllOnLinkedIn: 'Verify all 8 on LinkedIn',
  closeDialog: 'Close',
}

describe('EndorsementsCarousel (Embla looping carousel, avatars & full-quote Dialog)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    emblaState.selectedIndex = 0
    emblaState.listeners.clear()
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    })
  })

  it('configures Embla with loop: true, renders all 8 items & avatars without cloning, and updates controls', () => {
    render(
      <EndorsementsCarousel
        items={ITEMS}
        showOriginalBadge={false}
        linkedinAllUrl="https://www.linkedin.com/in/kri4evskiy/details/recommendations/?detailScreenTabIndex=0"
        labels={LABELS}
      />,
    )

    expect(emblaState.lastOptions?.loop).toBe(true)
    expect(emblaState.lastOptions?.align).toBe('start')
    expect(screen.getAllByRole('article')).toHaveLength(8)

    for (const rec of AUTHOR_RECOMMENDATIONS) {
      const avatar = screen.getByRole('img', { name: rec.authorName })
      expect(avatar.getAttribute('src')).toBe(rec.avatarPath)
    }

    // All 8 quotes show Read more so shorter 217-219 char cards are never silently clipped on 4-line clamps
    expect(screen.getAllByRole('button', { name: 'Read more' })).toHaveLength(8)
    for (const article of screen.getAllByRole('article')) {
      const footerBand = article.querySelector('footer > div')
      expect(footerBand?.className).toContain('min-h-[4.75rem]')
      expect(footerBand?.className).toContain('items-center')
      const roleEl = article.querySelector('footer p.line-clamp-2')
      expect(roleEl?.className).not.toContain('min-h-[2.125rem]')
    }
    expect(screen.getByText('01 / 08')).toBeTruthy()

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Next recommendation' }))
    })
    expect(scrollNextMock).toHaveBeenCalledTimes(1)
    expect(screen.getByText('02 / 08')).toBeTruthy()

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Previous recommendation' }))
    })
    expect(scrollPrevMock).toHaveBeenCalledTimes(1)
    expect(screen.getByText('01 / 08')).toBeTruthy()

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Go to recommendation 4' }))
    })
    expect(scrollToMock).toHaveBeenCalledWith(3)
    expect(screen.getByText('04 / 08')).toBeTruthy()
  })

  it('opens full recommendation inside Dialog on Read more with avatar and LinkedIn verify link', () => {
    render(
      <EndorsementsCarousel
        items={ITEMS}
        showOriginalBadge={true}
        linkedinAllUrl="https://www.linkedin.com/in/kri4evskiy/details/recommendations/?detailScreenTabIndex=0"
        labels={LABELS}
      />,
    )

    // Click Read more on Dmitry Mazurenko (second long card)
    const readMoreButtons = screen.getAllByRole('button', { name: 'Read more' })
    const dmitryReadMore = readMoreButtons[1]
    if (!dmitryReadMore) {
      throw new Error('Expected Read more button for Dmitry Mazurenko')
    }
    fireEvent.click(dmitryReadMore)

    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('Dmitry Mazurenko')
    expect(dialog.textContent).toContain('From a QA perspective, I especially appreciate his quality-first mindset')
    expect(dialog.querySelector('img')?.getAttribute('src')).toBe('/avatars/dmitry-mazurenko.webp')

    const verifyLink = screen.getByRole('link', { name: 'Verify all 8 on LinkedIn' })
    fireEvent.click(verifyLink)
    expect(trackEventMock).toHaveBeenCalledWith('recommendation_link_clicked', {
      source: 'home_endorsements',
      target: 'linkedin_recommendations',
    })

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
