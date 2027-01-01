'use client'

import { useQueryClient } from '@tanstack/react-query'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { useLocale } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { usePathname, useRouter } from '@/shared/i18n/navigation'
import { AUTH_MODAL_SOURCES, CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { refreshSessionSingleFlight } from '@/shared/lib/api-client'
import {
  AUTH_REDIRECT_QUERY_PARAMS,
  buildLocalizedPath,
  isAuthRedirectTarget,
  normalizeAuthRedirectPath,
} from '@/shared/routes/app-routes'
import { useIsAuthModalOpen, useUIActions } from '@/shared/store/use-ui-store'
import { broadcastAuthSessionChange } from './lib/auth-cross-tab-sync'
import { buildCleanedAuthUrl } from './lib/auth-query-params'
import { parseOAuthErrorCode } from './lib/oauth-helpers'
import { VISITOR_PROFILE_QUERY_KEY } from './queries/use-visitor-profile'

const LazyAuthModal = dynamic(() => import('./auth-modal').then((m) => m.AuthModal), {
  ssr: false,
})

/**
 * Lightweight always-mounted trigger shell that handles:
 * 1. `?refresh=access` Edge Proxy bounces (silently rotates the 15m access cookie via
 *    POST /api/auth/refresh and returns straight to the protected route without interrupting).
 * 2. `?unlock=access` redirects (lazily downloads `AuthModal` on demand, or cleans up
 *    stale unlock query params automatically if the session is already authenticated).
 */
export function AuthModalLoader() {
  const locale = useLocale()
  const searchParams = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const queryClient = useQueryClient()
  const isOpen = useIsAuthModalOpen()
  const { isUnlocked } = useCachedAuth()
  const { openAuthModal, closeAuthModal } = useUIActions()
  const [hasLoaded, setHasLoaded] = useState(false)
  const handledUnlockQueryRef = useRef<string | null>(null)
  const completedRefreshQueryRef = useRef<string | null>(null)

  // Effect 1: Dedicated `?refresh=access` Edge Proxy Silent Refresh Bounce.
  // Deliberately decoupled from `isUnlocked` so parallel `GET /api/auth/me` cache updates
  // never trigger cleanup (`cancelled = true`) mid-flight and drop the post-refresh redirect.
  useEffect(() => {
    const refreshParam = searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.refresh)
    const redirectParam = searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.redirect)

    if (!isAuthRedirectTarget(refreshParam)) {
      completedRefreshQueryRef.current = null
      return undefined
    }

    const refreshSignature = `${refreshParam}:${redirectParam ?? ''}`
    if (completedRefreshQueryRef.current === refreshSignature) {
      return undefined
    }

    const safeRedirect = normalizeAuthRedirectPath(redirectParam)
    const localizedRedirect = buildLocalizedPath(safeRedirect, locale)
    let cancelled = false

    // Re-attaching on React 19 StrictMode double-invoke shares the exact same in-flight promise.
    void refreshSessionSingleFlight({ force: true }).then((refreshed) => {
      if (cancelled) {
        return
      }
      completedRefreshQueryRef.current = refreshSignature

      if (refreshed) {
        void queryClient.invalidateQueries({ queryKey: VISITOR_PROFILE_QUERY_KEY })
        void queryClient.invalidateQueries({ queryKey: ['knowledge'] })
        broadcastAuthSessionChange()
        // Full-document replace guarantees Next.js Client Router Cache never replays the stale
        // Edge redirect and sends the newly rotated HttpOnly `kb_access_token` cookie to `proxy.ts`.
        window.location.replace(localizedRedirect)
        return
      }

      // Refresh failed (7d session expired or revoked) -> graceful fallback to AuthModal
      openAuthModal(safeRedirect, 'signin')
      trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: AUTH_MODAL_SOURCES.silentRefreshFallback })
    })

    return () => {
      cancelled = true
    }
  }, [searchParams, locale, queryClient, openAuthModal])

  // Effect 2: `?authError=` and `?unlock=access` modal triggers (with already-authenticated cleanup).
  useEffect(() => {
    const refreshParam = searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.refresh)
    if (isAuthRedirectTarget(refreshParam)) {
      return
    }

    const unlockParam = searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.unlock)
    const redirectParam = searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.redirect)
    const querySignature = `${unlockParam ?? ''}:${redirectParam ?? ''}`

    // OAuth callback failure (`/?authError=<code>`): surface valid OAuth errors inside AuthModal,
    // or scrub stale error query params if the visitor is already authenticated on arrival.
    const authErrorCode = parseOAuthErrorCode(searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.authError))
    if (authErrorCode) {
      if (handledUnlockQueryRef.current === authErrorCode) {
        return
      }
      handledUnlockQueryRef.current = authErrorCode

      if (isUnlocked) {
        const cleanedUrl = buildCleanedAuthUrl(pathname, searchParams)
        if (cleanedUrl) {
          router.replace(cleanedUrl, { scroll: false })
        }
        return
      }

      openAuthModal(null, 'signin')
      trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: AUTH_MODAL_SOURCES.oauthError })
      return
    }

    if (isAuthRedirectTarget(unlockParam)) {
      if (handledUnlockQueryRef.current === querySignature) {
        return
      }
      handledUnlockQueryRef.current = querySignature

      // Never open AuthModal if the user is already authenticated on arrival (e.g. verified in another tab)
      if (isUnlocked) {
        closeAuthModal()
        const cleanedUrl = buildCleanedAuthUrl(pathname, searchParams)
        if (cleanedUrl) {
          router.replace(cleanedUrl, { scroll: false })
        }
        return
      }

      openAuthModal(normalizeAuthRedirectPath(redirectParam), 'signin')
      trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source: AUTH_MODAL_SOURCES.middlewareRedirect })
    } else {
      handledUnlockQueryRef.current = null
    }
  }, [searchParams, pathname, isUnlocked, openAuthModal, closeAuthModal, router])

  useEffect(() => {
    if (isOpen && !hasLoaded) {
      setHasLoaded(true)
    }
  }, [hasLoaded, isOpen])

  if (!isOpen && !hasLoaded) {
    return null
  }

  return <LazyAuthModal />
}
