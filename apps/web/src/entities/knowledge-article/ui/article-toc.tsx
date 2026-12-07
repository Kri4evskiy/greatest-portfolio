'use client'

import { Button } from '@repo/ui'
import { ArrowUp, ChevronDown, ListTree } from 'lucide-react'
import { useTranslations } from 'next-intl'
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
const ACTIVE_HEADING_OFFSET_PX = 120
const BOTTOM_THRESHOLD_PX = 40
const CLICK_SCROLL_LOCK_MS = 650
const SUSPENSE_OBSERVER_TIMEOUT_MS = 5000
const TOC_INTERSECTION_ROOT_MARGIN = '-96px 0px -65% 0px'

function resolveActiveHeadingId(items: readonly ArticleTocItem[]): string | null {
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

function useActiveHeading(items: readonly ArticleTocItem[]) {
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
    const hashId = window.location.hash.replace(/^#/, '')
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
      const nextHash = window.location.hash.replace(/^#/, '')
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

function scrollToHeadingId(id: string) {
  const element = document.getElementById(id)
  if (element) {
    element.scrollIntoView({ behavior: 'smooth', block: 'start' })
    window.history.replaceState(null, '', `#${id}`)
  }
}

export function MobileArticleToc({ items }: { items: readonly ArticleTocItem[] }) {
  const t = useTranslations('KnowledgeBase')
  const [isOpen, setIsOpen] = useState(false)

  if (items.length < 2) return null

  return (
    <div className="my-4 rounded-xl border border-border bg-muted/25 xl:hidden">
      <Button
        type="button"
        variant="ghost"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="h-auto w-full justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-medium text-foreground hover:bg-muted/40"
      >
        <span className="flex items-center gap-2 font-mono uppercase tracking-wider text-muted-foreground">
          <ListTree className="h-3.5 w-3.5 text-brand-accent" />
          <span>{t('tocTitle')}</span>
          <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px]">{items.length}</span>
        </span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </Button>

      {isOpen ? (
        <nav className="border-t border-border/60 px-3 py-2.5">
          <ul className="space-y-1">
            {items.map((item) => {
              const indentClass = item.level === 2 ? 'pl-1' : item.level === 3 ? 'pl-4' : 'pl-7'
              return (
                <li key={item.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      scrollToHeadingId(item.id)
                      setIsOpen(false)
                    }}
                    className={`h-auto w-full justify-start whitespace-normal rounded-sm px-2 py-1 text-left text-xs font-normal text-muted-foreground hover:bg-muted/50 hover:text-foreground ${indentClass}`}
                  >
                    {item.text}
                  </Button>
                </li>
              )
            })}
          </ul>
        </nav>
      ) : null}
    </div>
  )
}

export function DesktopArticleToc({ items }: { items: readonly ArticleTocItem[] }) {
  const t = useTranslations('KnowledgeBase')
  const tHeader = useTranslations('Header')
  const { activeId, selectHeading } = useActiveHeading(items)

  if (items.length === 0) return null

  return (
    <aside className="hidden w-56 shrink-0 xl:sticky xl:top-20 xl:block">
      <div className="max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain rounded-xl border border-border bg-card p-3.5 shadow-xs">
        <div className="mb-2.5 flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <ListTree className="h-3.5 w-3.5 text-brand-accent" />
          <span>{t('tocTitle')}</span>
        </div>

        <nav aria-label={t('tocTitle')}>
          <ul className="space-y-1 border-l border-border/70">
            {items.map((item) => {
              const isActive = activeId === item.id
              const indentClass = item.level === 2 ? 'pl-3' : item.level === 3 ? 'pl-5 text-[11px]' : 'pl-7 text-[11px]'
              return (
                <li key={item.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-current={isActive ? 'location' : undefined}
                    onClick={() => {
                      selectHeading(item.id)
                      scrollToHeadingId(item.id)
                    }}
                    className={`-ml-px h-auto w-full justify-start whitespace-normal rounded-none border-l-2 py-1 pr-0 text-left text-xs leading-snug hover:bg-transparent ${indentClass} ${
                      isActive
                        ? 'border-brand-accent font-semibold text-foreground'
                        : 'border-transparent font-normal text-muted-foreground hover:border-border hover:text-foreground'
                    }`}
                  >
                    <span className="line-clamp-2">{item.text}</span>
                  </Button>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="mt-3 border-t border-border/60 pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              const firstId = items[0]?.id
              if (firstId) {
                selectHeading(firstId)
              }
              window.scrollTo({ top: 0, behavior: 'smooth' })
              window.history.replaceState(null, '', window.location.pathname + window.location.search)
            }}
            className="h-auto gap-1.5 px-1 py-0.5 font-mono text-[11px] font-normal text-muted-foreground hover:bg-transparent hover:text-foreground"
          >
            <ArrowUp className="h-3 w-3" />
            <span>{tHeader('scrollToTop')}</span>
          </Button>
        </div>
      </div>
    </aside>
  )
}
