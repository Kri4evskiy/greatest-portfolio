'use client'

import { type ReactNode, useEffect, useRef, useState } from 'react'

export type ScrollRevealState = 'visible' | 'hidden'

interface ScrollRevealProps {
  children: ReactNode
  className?: string | undefined
}

function useScrollReveal<T extends HTMLElement>() {
  const elementRef = useRef<T>(null)
  const hasRevealedRef = useRef(false)
  const [revealState, setRevealState] = useState<ScrollRevealState>('visible')

  useEffect(() => {
    if (hasRevealedRef.current) {
      return
    }
    const node = elementRef.current
    if (!node || typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return
    }
    if (window.innerHeight <= 0) {
      return
    }
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      hasRevealedRef.current = true
      return
    }

    const rect = node.getBoundingClientRect()
    if (rect.top < window.innerHeight) {
      hasRevealedRef.current = true
      setRevealState('visible')
      return
    }

    setRevealState('hidden')

    let revealed = false
    const observer = new IntersectionObserver(
      (entries) => {
        if (revealed) {
          return
        }
        if (entries.some((entry) => entry.isIntersecting || entry.boundingClientRect.top < 0)) {
          revealed = true
          hasRevealedRef.current = true
          setRevealState('visible')
          observer.disconnect()
        }
      },
      { threshold: 0, rootMargin: '0px 0px -12% 0px' },
    )

    observer.observe(node)
    return () => {
      observer.disconnect()
    }
  }, [])

  return { elementRef, revealState }
}

/**
 * Progressive, SSR-visible scroll reveal wrapper strictly for below-the-fold public workfolio sections (/, /cv, /architecture).
 * Renders visible in SSR HTML (`data-scroll-reveal="visible"`), hides on mount only when
 * strictly below the viewport, and reveals once via `IntersectionObserver`.
 */
export function ScrollReveal({ children, className }: ScrollRevealProps) {
  const { elementRef, revealState } = useScrollReveal<HTMLDivElement>()

  return (
    <div ref={elementRef} data-scroll-reveal={revealState} className={className}>
      {children}
    </div>
  )
}

/**
 * Semantic `<tr>` counterpart of `ScrollReveal` for valid `<tbody>` per-row progressive reveals.
 */
export function ScrollRevealTableRow({ children, className }: ScrollRevealProps) {
  const { elementRef, revealState } = useScrollReveal<HTMLTableRowElement>()

  return (
    <tr ref={elementRef} data-scroll-reveal={revealState} className={className}>
      {children}
    </tr>
  )
}
