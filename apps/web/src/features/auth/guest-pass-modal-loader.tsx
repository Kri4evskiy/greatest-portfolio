'use client'

import { useQueryClient } from '@tanstack/react-query'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { AUTH_REDIRECT_QUERY_PARAMS, AUTH_REDIRECT_TARGETS, normalizeKbRedirectPath } from '@/shared/i18n/app-routes'
import { useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { refreshSessionSingleFlight } from '@/shared/lib/api-client'
import { useIsGuestPassModalOpen, useUIActions } from '@/shared/store/use-ui-store'
import { broadcastAuthSessionChange } from './lib/auth-cross-tab-sync'
import { VISITOR_PROFILE_QUERY_KEY } from './queries/use-visitor-profile'

const LazyGuestPassModal = dynamic(() => import('./guest-pass-modal').then((m) => m.GuestPassModal), {
  ssr: false,
})

/**
 * Lightweight always-mounted trigger shell that handles:
 * 1. `?refresh=knowledge-base` Edge Proxy bounces (silently rotates the 15m access cookie via
 *    POST /api/auth/refresh and returns straight to the protected article without popping a modal).
 * 2. `?unlock=knowledge-base` redirects (lazily downloads `GuestPassModal` on demand).
 */
export function GuestPassModalLoader() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const queryClient = useQueryClient()
  const isOpen = useIsGuestPassModalOpen()
  const { openGuestPassModal: openModal } = useUIActions()
  const [hasLoaded, setHasLoaded] = useState(false)
  const handledUnlockQueryRef = useRef<string | null>(null)
  const completedRefreshQueryRef = useRef<string | null>(null)

  useEffect(() => {
    const refreshParam = searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.refresh)
    const unlockParam = searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.unlock)
    const redirectParam = searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.redirect)
    const querySignature = `${refreshParam ?? ''}:${unlockParam ?? ''}:${redirectParam ?? ''}`

    if (refreshParam === AUTH_REDIRECT_TARGETS.knowledgeBase) {
      if (completedRefreshQueryRef.current === querySignature) {
        return undefined
      }

      const safeRedirect = normalizeKbRedirectPath(redirectParam)
      let cancelled = false

      // Re-attaching on React 19 StrictMode double-invoke shares the exact same in-flight promise.
      void refreshSessionSingleFlight({ force: true }).then((refreshed) => {
        if (cancelled) {
          return
        }
        completedRefreshQueryRef.current = querySignature

        if (refreshed) {
          void queryClient.invalidateQueries({ queryKey: VISITOR_PROFILE_QUERY_KEY })
          void queryClient.invalidateQueries({ queryKey: ['knowledge'] })
          broadcastAuthSessionChange()
          router.replace(safeRedirect)
          return
        }

        // Refresh failed (24h session expired or revoked) -> graceful fallback to GuestPassModal
        openModal(safeRedirect)
        trackEvent(CLIENT_ANALYTICS_EVENTS.guestPassModalOpened, { source: 'silent_refresh_fallback' })
      })

      return () => {
        cancelled = true
      }
    }

    completedRefreshQueryRef.current = null

    if (unlockParam === AUTH_REDIRECT_TARGETS.knowledgeBase) {
      if (handledUnlockQueryRef.current === querySignature) {
        return undefined
      }
      handledUnlockQueryRef.current = querySignature
      openModal(normalizeKbRedirectPath(redirectParam))
      trackEvent(CLIENT_ANALYTICS_EVENTS.guestPassModalOpened, { source: 'middleware_redirect' })
    } else {
      handledUnlockQueryRef.current = null
    }
    return undefined
  }, [searchParams, openModal, queryClient, router])

  useEffect(() => {
    if (isOpen && !hasLoaded) {
      setHasLoaded(true)
    }
  }, [hasLoaded, isOpen])

  if (!isOpen && !hasLoaded) {
    return null
  }

  return <LazyGuestPassModal />
}
