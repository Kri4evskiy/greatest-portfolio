'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export interface ArticleTocItem {
  id: string
  text: string
  level: 2 | 3 | 4
}

/**
 * Matches sticky header height (56px) + heading `scroll-mt-24` (96px) with a small reading margin
 * so clicking any TOC entry or scrolling past a heading reliably marks it active.
 */
export const ACTIVE_HEADING_OFFSET_PX = 120
export const BOTTOM_THRESHOLD_PX = 40
export const CLICK_SCROLL_LOCK_MS = 650
export const SUSPENSE_OBSERVER_TIMEOUT_MS = 5000
export const TOC_INTERSECTION_ROOT_MARGIN = '-96px 0px -65% 0px'

export function resolveActiveHeadingId(items: readonly ArticleTocItem[]): string | null {
  const mounted = items
    .map((item) => ({ id: item.id, el: document.getElementById(item.id) }))
    .filter((entry): entry is { id: string; el: HTMLElement } => entry.el !== null)

  if (mounted.length === 0) {
    return null
  }

  const doc = document.documentElement
  const isAtBottom =
    window.scrollY > 0 &&
    doc.scrollHeight > window.innerHeight &&
    window.innerHeight + window.scrollY >= doc.scrollHeight - BOTTOM_THRESHOLD_PX

  if (isAtBottom) {
    return mounted[mounted.length - 1]?.id ?? null
  }

  let currentId = mounted[0]?.id ?? null
  for (const { id, el } of mounted) {
    if (el.getBoundingClientRect().top <= ACTIVE_HEADING_OFFSET_PX) {
      currentId = id
    } else {
      break
    }
  }

  return currentId
}

function readDecodedHashId(): string {
  const raw = window.location.hash.replace(/^#/, '')
  if (!raw) return ''
  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

export function useActiveHeading(items: readonly ArticleTocItem[]) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? '')
  const clickLockUntilRef = useRef<number>(0)

  const selectHeading = useCallback((id: string) => {
    clickLockUntilRef.current = performance.now() + CLICK_SCROLL_LOCK_MS
    setActiveId(id)
  }, [])

  useEffect(() => {
    if (items.length === 0) {
      return
    }

    const firstId = items[0]?.id ?? ''
    const hashId = readDecodedHashId()
    const initialFromHash = hashId && items.some((item) => item.id === hashId) ? hashId : firstId
    setActiveId(initialFromHash)

    let rafId: number | null = null
    let mutationObserver: MutationObserver | null = null
    let observerSafetyTimer: number | null = null
    const observedIds = new Set<string>()
    const intersectingIds = new Set<string>()

    const updateActiveHeading = (ignoreClickLock = false) => {
      if (!ignoreClickLock && performance.now() < clickLockUntilRef.current) {
        return
      }
      if (intersectingIds.size > 0) {
        const topIntersecting = items.find((item) => intersectingIds.has(item.id))
        if (topIntersecting) {
          setActiveId((prev) => (prev === topIntersecting.id ? prev : topIntersecting.id))
          return
        }
      }
      const nextId = resolveActiveHeadingId(items)
      if (nextId !== null) {
        setActiveId((prev) => (prev === nextId ? prev : nextId))
      }
    }

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                const headingId = entry.target.id
                if (!headingId) continue
                if (entry.isIntersecting) {
                  intersectingIds.add(headingId)
                } else {
                  intersectingIds.delete(headingId)
                }
              }
              updateActiveHeading(false)
            },
            {
              rootMargin: TOC_INTERSECTION_ROOT_MARGIN,
              threshold: [0, 1],
            },
          )
        : null

    const observeMountedHeadings = () => {
      if (!intersectionObserver) return 0
      let mountedCount = 0
      for (const item of items) {
        const el = document.getElementById(item.id)
        if (!el) continue
        mountedCount += 1
        if (!observedIds.has(item.id)) {
          observedIds.add(item.id)
          intersectionObserver.observe(el)
        }
      }
      return mountedCount
    }

    const scheduleUpdate = () => {
      if (rafId !== null) {
        return
      }
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        updateActiveHeading(false)
      })
    }

    const releaseClickLockOnUserScroll = () => {
      clickLockUntilRef.current = 0
    }

    const handleHashChange = () => {
      const nextHash = readDecodedHashId()
      if (nextHash && items.some((item) => item.id === nextHash)) {
        clickLockUntilRef.current = performance.now() + CLICK_SCROLL_LOCK_MS
        setActiveId(nextHash)
      }
    }

    const disconnectSuspenseObserver = () => {
      if (mutationObserver) {
        mutationObserver.disconnect()
        mutationObserver = null
      }
      if (observerSafetyTimer !== null) {
        window.clearTimeout(observerSafetyTimer)
        observerSafetyTimer = null
      }
    }

    const checkHeadingsReady = () => {
      const mountedCount = intersectionObserver
        ? observeMountedHeadings()
        : items.reduce((count, item) => count + (document.getElementById(item.id) ? 1 : 0), 0)
      if (mountedCount > 0) {
        updateActiveHeading(true)
      }
      if (mountedCount >= items.length) {
        disconnectSuspenseObserver()
      }
    }

    // MdxArticleRenderer streams inside <Suspense>, so headings may mount after this TOC component.
    checkHeadingsReady()
    const allMountedNow = items.every((item) => document.getElementById(item.id) !== null)
    if (!allMountedNow && typeof MutationObserver !== 'undefined') {
      const observerRoot = document.querySelector('article') ?? document.body
      mutationObserver = new MutationObserver(checkHeadingsReady)
      mutationObserver.observe(observerRoot, { childList: true, subtree: true })
      observerSafetyTimer = window.setTimeout(disconnectSuspenseObserver, SUSPENSE_OBSERVER_TIMEOUT_MS)
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true })
    window.addEventListener('resize', scheduleUpdate, { passive: true })
    window.addEventListener('wheel', releaseClickLockOnUserScroll, { passive: true })
    window.addEventListener('touchstart', releaseClickLockOnUserScroll, { passive: true })
    window.addEventListener('hashchange', handleHashChange)

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
      intersectionObserver?.disconnect()
      disconnectSuspenseObserver()
      window.removeEventListener('scroll', scheduleUpdate)
      window.removeEventListener('resize', scheduleUpdate)
      window.removeEventListener('wheel', releaseClickLockOnUserScroll)
      window.removeEventListener('touchstart', releaseClickLockOnUserScroll)
      window.removeEventListener('hashchange', handleHashChange)
    }
  }, [items])

  return { activeId, selectHeading }
}

export function scrollToHeadingId(id: string) {
  const element = document.getElementById(id)
  if (element) {
    element.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.history.replaceState(null, '', `#${id}`)
  }
}
