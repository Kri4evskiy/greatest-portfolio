import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type ArticleTocItem, DesktopArticleToc } from '../ui/article-toc'

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}))

const ITEMS: readonly ArticleTocItem[] = [
  { id: 'intro', text: 'Introduction', level: 2 },
  { id: 'architecture', text: 'Architecture', level: 2 },
  { id: 'benchmarks', text: 'Benchmarks', level: 3 },
]

describe('DesktopArticleToc', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    window.history.replaceState(null, '', '/en/knowledge-base/this-project/demo')
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(performance.now())
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('highlights clicked heading optimistically and resets on scroll-to-top', () => {
    const headings = ITEMS.map((item, index) => {
      const h = document.createElement('h2')
      h.id = item.id
      h.scrollIntoView = vi.fn()
      vi.spyOn(h, 'getBoundingClientRect').mockReturnValue({
        top: index * 400 + 80,
        bottom: index * 400 + 120,
        left: 0,
        right: 500,
        width: 500,
        height: 40,
        x: 0,
        y: index * 400 + 80,
        toJSON: () => ({}),
      })
      document.body.appendChild(h)
      return h
    })

    render(<DesktopArticleToc items={ITEMS} />)

    const introBtn = screen.getByRole('button', { name: 'Introduction' })
    const archBtn = screen.getByRole('button', { name: 'Architecture' })
    expect(introBtn).toHaveAttribute('aria-current', 'location')
    expect(archBtn).not.toHaveAttribute('aria-current')

    fireEvent.click(archBtn)
    expect(archBtn).toHaveAttribute('aria-current', 'location')
    expect(introBtn).not.toHaveAttribute('aria-current')
    expect(headings[1]?.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })

    const topBtn = screen.getByRole('button', { name: 'scrollToTop' })
    fireEvent.click(topBtn)
    expect(introBtn).toHaveAttribute('aria-current', 'location')
  })

  it('tracks headings mounted asynchronously after Suspense resolves and updates on scroll', async () => {
    // Render TOC BEFORE article headings exist in the DOM (simulates <Suspense> streaming)
    render(<DesktopArticleToc items={ITEMS} />)

    const introBtn = screen.getByRole('button', { name: 'Introduction' })
    const archBtn = screen.getByRole('button', { name: 'Architecture' })
    const benchBtn = screen.getByRole('button', { name: 'Benchmarks' })
    expect(introBtn).toHaveAttribute('aria-current', 'location')

    // Simulate streamed headings mounting later
    const tops: Record<string, number> = {
      intro: -300,
      architecture: 90,
      benchmarks: 520,
    }

    await act(async () => {
      for (const item of ITEMS) {
        const h = document.createElement('h2')
        h.id = item.id
        vi.spyOn(h, 'getBoundingClientRect').mockImplementation(() => ({
          top: tops[item.id] ?? 0,
          bottom: (tops[item.id] ?? 0) + 40,
          left: 0,
          right: 500,
          width: 500,
          height: 40,
          x: 0,
          y: tops[item.id] ?? 0,
          toJSON: () => ({}),
        }))
        document.body.appendChild(h)
      }
      // Flush MutationObserver microtasks
      await Promise.resolve()
    })

    expect(archBtn).toHaveAttribute('aria-current', 'location')

    // Scroll further down so Benchmarks enters active band
    tops.architecture = -240
    tops.benchmarks = 96

    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })

    expect(benchBtn).toHaveAttribute('aria-current', 'location')
    expect(archBtn).not.toHaveAttribute('aria-current')
  })

  it('activates heading via IntersectionObserver and disconnects observer on unmount', () => {
    const originalIntersectionObserver = globalThis.IntersectionObserver
    const observeMock = vi.fn()
    const disconnectMock = vi.fn()
    let observerCallback: IntersectionObserverCallback | null = null

    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null
      readonly rootMargin = ''
      readonly scrollMargin = ''
      readonly thresholds = [0, 1]

      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb
      }

      observe = observeMock
      unobserve = vi.fn()
      disconnect = disconnectMock
      takeRecords = vi.fn(() => [])
    }

    globalThis.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver

    try {
      const headings = ITEMS.map((item) => {
        const h = document.createElement('h2')
        h.id = item.id
        vi.spyOn(h, 'getBoundingClientRect').mockReturnValue({
          top: 400,
          bottom: 440,
          left: 0,
          right: 500,
          width: 500,
          height: 40,
          x: 0,
          y: 400,
          toJSON: () => ({}),
        })
        document.body.appendChild(h)
        return h
      })

      const { unmount } = render(<DesktopArticleToc items={ITEMS} />)
      expect(observeMock).toHaveBeenCalledTimes(ITEMS.length)

      const benchmarksHeading = headings[2]
      expect(benchmarksHeading).toBeDefined()

      act(() => {
        observerCallback?.(
          [
            {
              target: benchmarksHeading as Element,
              isIntersecting: true,
              intersectionRatio: 1,
            } as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        )
      })

      expect(screen.getByRole('button', { name: 'Benchmarks' })).toHaveAttribute('aria-current', 'location')

      unmount()
      expect(disconnectMock).toHaveBeenCalledTimes(1)
    } finally {
      globalThis.IntersectionObserver = originalIntersectionObserver
    }
  })

  it('decodes percent-encoded non-ASCII hashes on mount and hashchange without crashing on malformed escapes', () => {
    const cyrillicId = 'архитектура-кэша'
    const encodedHash = `#${encodeURIComponent(cyrillicId)}`
    const cyrillicItems: readonly ArticleTocItem[] = [
      { id: 'intro', text: 'Intro', level: 2 },
      { id: cyrillicId, text: 'Архитектура кэша', level: 2 },
    ]

    window.history.replaceState(null, '', `/ru/knowledge-base/this-project/demo${encodedHash}`)
    render(<DesktopArticleToc items={cyrillicItems} />)

    const introBtn = screen.getByRole('button', { name: 'Intro' })
    const cyrillicBtn = screen.getByRole('button', { name: 'Архитектура кэша' })
    expect(cyrillicBtn).toHaveAttribute('aria-current', 'location')
    expect(introBtn).not.toHaveAttribute('aria-current')

    act(() => {
      window.location.hash = '#intro'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(introBtn).toHaveAttribute('aria-current', 'location')

    act(() => {
      window.location.hash = encodedHash
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(cyrillicBtn).toHaveAttribute('aria-current', 'location')

    // Malformed percent-escape must fall back cleanly instead of throwing URIError
    act(() => {
      window.history.replaceState(null, '', '/ru/knowledge-base/this-project/demo#%E0%A4%A')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(cyrillicBtn).toHaveAttribute('aria-current', 'location')
  })
})
