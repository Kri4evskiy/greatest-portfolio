import { act, render, screen } from '@testing-library/react'
import { Activity } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ScrollReveal, ScrollRevealTableRow } from '../scroll-reveal'

function createRect(top: number, height = 240): DOMRect {
  return {
    top,
    bottom: top + height,
    left: 0,
    right: 600,
    width: 600,
    height,
    x: 0,
    y: top,
    toJSON: () => ({}),
  }
}

function createEntry(target: Element, isIntersecting: boolean, top: number): IntersectionObserverEntry {
  const rect = createRect(top)
  return {
    target,
    isIntersecting,
    intersectionRatio: isIntersecting ? 1 : 0,
    boundingClientRect: rect,
    intersectionRect: isIntersecting ? rect : createRect(0, 0),
    rootBounds: createRect(0, 800),
    time: 0,
  }
}

describe('ScrollReveal', () => {
  const originalIntersectionObserver = globalThis.IntersectionObserver
  const originalMatchMedia = window.matchMedia
  const originalInnerHeight = window.innerHeight

  const observeMock = vi.fn()
  const disconnectMock = vi.fn()
  let observerCallback: IntersectionObserverCallback | null = null
  let observerOptions: IntersectionObserverInit | undefined

  function setMatchMedia(reducedMotion: boolean) {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: reducedMotion && query.includes('prefers-reduced-motion: reduce'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    })
  }

  function installMockObserver() {
    class MockIntersectionObserver implements IntersectionObserver {
      readonly root = null
      readonly rootMargin = ''
      readonly scrollMargin = ''
      readonly thresholds = [0]

      constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        observerCallback = cb
        observerOptions = options
      }

      observe = observeMock
      unobserve = vi.fn()
      disconnect = disconnectMock
      takeRecords = vi.fn(() => [])
    }

    globalThis.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver
  }

  beforeEach(() => {
    observerCallback = null
    observerOptions = undefined
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: 800,
    })
    setMatchMedia(false)
    installMockObserver()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    globalThis.IntersectionObserver = originalIntersectionObserver
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    })
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: originalInnerHeight,
    })
  })

  it('renders visible without inline styles during SSR and stays visible without IntersectionObserver', () => {
    const html = renderToString(
      <ScrollReveal>
        <p>SSR visible</p>
      </ScrollReveal>,
    )

    expect(html).toContain('data-scroll-reveal="visible"')
    expect(html).not.toContain('style=')

    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(createRect(1200))
    Reflect.deleteProperty(globalThis, 'IntersectionObserver')

    const { container } = render(
      <ScrollReveal>
        <p>No observer fallback</p>
      </ScrollReveal>,
    )

    expect(screen.getByText('No observer fallback')).toBeTruthy()
    expect(container.firstElementChild?.getAttribute('data-scroll-reveal')).toBe('visible')
  })

  it('respects prefers-reduced-motion: reduce without hiding or observing', () => {
    setMatchMedia(true)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(createRect(1200))

    const { container } = render(
      <ScrollReveal>
        <p>Reduced motion content</p>
      </ScrollReveal>,
    )

    expect(container.firstElementChild?.getAttribute('data-scroll-reveal')).toBe('visible')
    expect(observeMock).not.toHaveBeenCalled()
  })

  it('keeps in-viewport and above-viewport elements visible without observing', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(createRect(300))

    const { container: inViewport, unmount } = render(
      <ScrollReveal>
        <p>In viewport</p>
      </ScrollReveal>,
    )
    expect(inViewport.firstElementChild?.getAttribute('data-scroll-reveal')).toBe('visible')
    expect(observeMock).not.toHaveBeenCalled()
    unmount()

    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(createRect(-150))

    const { container: aboveViewport } = render(
      <ScrollReveal>
        <p>Above viewport</p>
      </ScrollReveal>,
    )
    expect(aboveViewport.firstElementChild?.getAttribute('data-scroll-reveal')).toBe('visible')
    expect(observeMock).not.toHaveBeenCalled()
  })

  it('hides below-the-fold element, reveals once on intersection, disconnects, and ignores later exits', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(createRect(950))

    const { container } = render(
      <ScrollReveal>
        <p>Below the fold</p>
      </ScrollReveal>,
    )

    const wrapper = container.firstElementChild
    expect(wrapper).not.toBeNull()
    if (!wrapper) {
      return
    }

    expect(wrapper.getAttribute('data-scroll-reveal')).toBe('hidden')
    expect(observerOptions).toEqual({ threshold: 0, rootMargin: '0px 0px -12% 0px' })
    expect(observeMock).toHaveBeenCalledWith(wrapper)

    act(() => {
      observerCallback?.([createEntry(wrapper, false, 950)], {} as IntersectionObserver)
    })
    expect(wrapper.getAttribute('data-scroll-reveal')).toBe('hidden')
    expect(disconnectMock).not.toHaveBeenCalled()

    act(() => {
      observerCallback?.([createEntry(wrapper, true, 760)], {} as IntersectionObserver)
    })
    expect(wrapper.getAttribute('data-scroll-reveal')).toBe('visible')
    expect(disconnectMock).toHaveBeenCalledTimes(1)

    act(() => {
      observerCallback?.([createEntry(wrapper, false, 950)], {} as IntersectionObserver)
    })
    expect(wrapper.getAttribute('data-scroll-reveal')).toBe('visible')
    expect(disconnectMock).toHaveBeenCalledTimes(1)
  })

  it('reveals and disconnects when fast scroll pushes element above the viewport', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(createRect(1200))

    const { container } = render(
      <ScrollReveal>
        <p>Fast scrolled block</p>
      </ScrollReveal>,
    )

    const wrapper = container.firstElementChild
    expect(wrapper).not.toBeNull()
    if (!wrapper) {
      return
    }

    expect(wrapper.getAttribute('data-scroll-reveal')).toBe('hidden')

    act(() => {
      observerCallback?.([createEntry(wrapper, false, -120)], {} as IntersectionObserver)
    })
    expect(wrapper.getAttribute('data-scroll-reveal')).toBe('visible')
    expect(disconnectMock).toHaveBeenCalledTimes(1)
  })

  it('disconnects IntersectionObserver on unmount', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(createRect(1100))

    const { container, unmount } = render(
      <ScrollReveal>
        <p>Unmount cleanup</p>
      </ScrollReveal>,
    )

    expect(container.firstElementChild?.getAttribute('data-scroll-reveal')).toBe('hidden')
    expect(observeMock).toHaveBeenCalledTimes(1)

    unmount()
    expect(disconnectMock).toHaveBeenCalledTimes(1)
  })

  it('stays visible and does not re-observe across React Activity hidden/visible toggles after reveal', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(createRect(1200))

    const { container, rerender } = render(
      <Activity mode="visible">
        <ScrollReveal>
          <p>Activity tab content</p>
        </ScrollReveal>
      </Activity>,
    )

    const wrapper = container.firstElementChild
    expect(wrapper).not.toBeNull()
    if (!wrapper) {
      return
    }

    expect(wrapper.getAttribute('data-scroll-reveal')).toBe('hidden')
    expect(observeMock).toHaveBeenCalledTimes(1)

    act(() => {
      observerCallback?.([createEntry(wrapper, true, 650)], {} as IntersectionObserver)
    })
    expect(wrapper.getAttribute('data-scroll-reveal')).toBe('visible')
    expect(disconnectMock).toHaveBeenCalledTimes(1)

    rerender(
      <Activity mode="hidden">
        <ScrollReveal>
          <p>Activity tab content</p>
        </ScrollReveal>
      </Activity>,
    )

    rerender(
      <Activity mode="visible">
        <ScrollReveal>
          <p>Activity tab content</p>
        </ScrollReveal>
      </Activity>,
    )

    expect(wrapper.getAttribute('data-scroll-reveal')).toBe('visible')
    expect(observeMock).toHaveBeenCalledTimes(1)
  })

  it('renders ScrollRevealTableRow as a semantic <tr> with SSR visibility and one-shot reveal', () => {
    const html = renderToString(
      <table>
        <tbody>
          <ScrollRevealTableRow className="group">
            <td>ADR row</td>
          </ScrollRevealTableRow>
        </tbody>
      </table>,
    )

    expect(html).toContain('<tr data-scroll-reveal="visible" class="group">')
    expect(html).not.toContain('style=')

    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(createRect(1100, 64))

    const { container } = render(
      <table>
        <tbody>
          <ScrollRevealTableRow className="group" rootMargin="0px 0px -6% 0px">
            <td>ADR row</td>
          </ScrollRevealTableRow>
        </tbody>
      </table>,
    )

    const row = container.querySelector('tr')
    expect(row).not.toBeNull()
    if (!row) {
      return
    }

    expect(row.getAttribute('data-scroll-reveal')).toBe('hidden')
    expect(observerOptions).toEqual({ threshold: 0, rootMargin: '0px 0px -6% 0px' })
    expect(observeMock).toHaveBeenCalledWith(row)

    act(() => {
      observerCallback?.([createEntry(row, true, 680)], {} as IntersectionObserver)
    })
    expect(row.getAttribute('data-scroll-reveal')).toBe('visible')
    expect(disconnectMock).toHaveBeenCalledTimes(1)
  })
})
