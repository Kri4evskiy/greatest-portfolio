'use client'

import { type SupportedLocale, TECH_RADAR_COUNT } from '@repo/shared-schemas'
import { useTranslations } from 'next-intl'
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useVisitorProfile } from '@/features/auth/queries/use-visitor-profile'
import {
  getCachedKnowledgeSearchIndex,
  type KnowledgeSearchPayload,
  loadKnowledgeSearchIndex,
} from '@/shared/api/search-index-client'
import { APP_ROUTES, buildKnowledgeBasePath, isProtectedRoutePath } from '@/shared/i18n/app-routes'
import { useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useCommandPaletteInitialQuery, useIsCommandPaletteOpen, useUIActions } from '@/shared/store/use-ui-store'
import {
  createKnowledgeSearchEngine,
  filterCommandPaletteEntries,
  type PaletteEntry,
  type QuickActionPaletteEntry,
} from '../lib/filter-command-entries'

export function useCommandPaletteController(locale: SupportedLocale) {
  const t = useTranslations('KnowledgeBase')
  const router = useRouter()
  const { data: profile } = useVisitorProfile()

  const isOpen = useIsCommandPaletteOpen()
  const initialQuery = useCommandPaletteInitialQuery()
  const { closeCommandPalette: closePalette, openAuthModal } = useUIActions()

  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const isUnlocked = profile?.role === 'USER' || profile?.role === 'ADMIN'
  const [indexState, setIndexState] = useState<{
    locale: SupportedLocale
    isUnlocked: boolean
    payload: KnowledgeSearchPayload
  } | null>(() => {
    const cached = getCachedKnowledgeSearchIndex(locale, isUnlocked)
    return cached ? { locale, isUnlocked, payload: cached } : null
  })
  const inputRef = useRef<HTMLInputElement | null>(null)
  const listContainerRef = useRef<HTMLDivElement | null>(null)
  const shouldScrollActiveRef = useRef(false)

  // Match payload strictly against active locale and auth state to prevent stale-locale or guest/auth leaks
  const indexPayload = indexState?.locale === locale && indexState.isUnlocked === isUnlocked ? indexState.payload : null
  const items = indexPayload?.items ?? []
  const topTags = indexPayload?.topTags ?? []
  const isLoadingIndex = isOpen && indexPayload === null

  // Lazy-fetch search index on first palette open (0 KB in initial page HTML)
  useEffect(() => {
    const cached = getCachedKnowledgeSearchIndex(locale, isUnlocked)
    if (cached) {
      setIndexState({ locale, isUnlocked, payload: cached })
      return
    }
    if (!isOpen) return

    let active = true
    void loadKnowledgeSearchIndex(locale, isUnlocked).then((payload) => {
      if (active) setIndexState({ locale, isUnlocked, payload })
    })
    return () => {
      active = false
    }
  }, [isOpen, isUnlocked, locale])

  useEffect(() => {
    if (!isOpen) return
    setQuery(initialQuery)
    setActiveIndex(0)
  }, [isOpen, initialQuery])

  const quickActions = useMemo<QuickActionPaletteEntry[]>(
    () => [
      {
        kind: 'quick-action',
        section: 'quick-actions',
        id: 'qa-cv-pdf',
        label: t('cmdActionCvPdf'),
        actionType: 'cv-pdf',
      },
      {
        kind: 'quick-action',
        section: 'quick-actions',
        id: 'qa-system-status',
        label: t('cmdActionSystemStatus'),
        actionType: 'system-status',
      },
      {
        kind: 'quick-action',
        section: 'quick-actions',
        id: 'qa-kb',
        label: t('cmdActionKbOverview'),
        actionType: 'kb-overview',
      },
      {
        kind: 'quick-action',
        section: 'quick-actions',
        id: 'qa-radar',
        label: t('cmdActionTechRadar', { count: TECH_RADAR_COUNT }),
        actionType: 'tech-radar',
      },
      {
        kind: 'quick-action',
        section: 'quick-actions',
        id: 'qa-roadmap',
        label: t('cmdActionRoadmap'),
        actionType: 'roadmap',
      },
      {
        kind: 'quick-action',
        section: 'quick-actions',
        id: 'qa-cv',
        label: t('cmdActionCvHome'),
        actionType: 'cv-home',
      },
    ],
    [t],
  )

  const searchEngine = useMemo(() => createKnowledgeSearchEngine(items), [items])

  const filteredEntries = useMemo(
    () => filterCommandPaletteEntries({ engine: searchEngine, quickActions, query, isUnlocked }),
    [isUnlocked, query, quickActions, searchEngine],
  )

  const safeActiveIndex = filteredEntries.length === 0 ? 0 : Math.min(activeIndex, filteredEntries.length - 1)
  const activeEntry = filteredEntries[safeActiveIndex]
  const isActiveEntryLocked =
    activeEntry?.kind === 'article' &&
    !isUnlocked &&
    isProtectedRoutePath(buildKnowledgeBasePath(activeEntry.item.routePath))

  useEffect(() => {
    if (!isOpen || !shouldScrollActiveRef.current) return
    shouldScrollActiveRef.current = false
    const activeEl = listContainerRef.current?.querySelector<HTMLElement>(`[data-palette-index="${safeActiveIndex}"]`)
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [safeActiveIndex, isOpen])

  const updateQuery = useCallback((nextQuery: string) => {
    setQuery(nextQuery)
    setActiveIndex(0)
  }, [])

  const executeEntry = useCallback(
    (entry: PaletteEntry) => {
      closePalette()

      if (entry.kind === 'quick-action') {
        if (entry.actionType === 'cv-home') router.push(APP_ROUTES.home)
        else if (entry.actionType === 'cv-pdf') router.push(APP_ROUTES.cv)
        else if (entry.actionType === 'system-status') {
          if (isUnlocked) router.push(APP_ROUTES.systemStatus)
          else openAuthModal(APP_ROUTES.systemStatus)
        } else if (entry.actionType === 'tech-radar') router.push(`${APP_ROUTES.architecture}#tech-radar`)
        else if (entry.actionType === 'roadmap') router.push(`${APP_ROUTES.architecture}#roadmap`)
        else if (entry.actionType === 'kb-overview') {
          if (isUnlocked) router.push(APP_ROUTES.knowledgeBase)
          else openAuthModal(APP_ROUTES.knowledgeBase)
        }
        return
      }

      const baseArticlePath = buildKnowledgeBasePath(entry.item.routePath)
      const hashSuffix = entry.matchedHeading ? `#${entry.matchedHeading.id}` : ''
      const targetHref = `${baseArticlePath}${hashSuffix}`
      trackEvent(CLIENT_ANALYTICS_EVENTS.commandPaletteArticleSelected, {
        routePath: entry.item.routePath,
        query: query.trim(),
      })

      if (isUnlocked || !isProtectedRoutePath(baseArticlePath)) {
        router.push(targetHref)
      } else {
        openAuthModal(targetHref)
      }
    },
    [closePalette, isUnlocked, openAuthModal, query, router],
  )

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.key === 'Process') return
    if (filteredEntries.length === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      shouldScrollActiveRef.current = true
      setActiveIndex((safeActiveIndex + 1) % filteredEntries.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      shouldScrollActiveRef.current = true
      setActiveIndex((safeActiveIndex - 1 + filteredEntries.length) % filteredEntries.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const selected = filteredEntries[safeActiveIndex]
      if (selected) executeEntry(selected)
    }
  }

  return {
    isOpen,
    query,
    activeIndex,
    setActiveIndex,
    isUnlocked,
    topTags,
    isLoadingIndex,
    filteredEntries,
    safeActiveIndex,
    activeEntry,
    isActiveEntryLocked,
    inputRef,
    listContainerRef,
    closePalette,
    openAuthModal,
    updateQuery,
    executeEntry,
    handleInputKeyDown,
  }
}
