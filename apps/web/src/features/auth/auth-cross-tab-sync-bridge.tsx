'use client'

import { ROLES } from '@repo/shared-schemas'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { refreshSessionSingleFlight } from '@/shared/lib/api-client'
import { broadcastAuthSessionChange, subscribeAuthSessionChange } from './lib/auth-cross-tab-sync'
import { clearClientAuthState } from './lib/clear-client-auth-state'
import { useVisitorProfile, VISITOR_PROFILE_QUERY_KEY } from './queries/use-visitor-profile'

// Proactively rotate the 15m access cookie every 12 minutes while the user is active
// (Gold-Standard Combination B: prevents access expiry before direct protected navigation).
const PROACTIVE_REFRESH_INTERVAL_MS = 12 * 60 * 1000
const VISIBILITY_WAKE_REFRESH_THRESHOLD_MS = 10 * 60 * 1000

/**
 * Mounted once at the root layout level (inside QueryProvider) so the entire browser tab:
 * 1. Maintains the root-level `BroadcastChannel('workfolio_auth_sync')` listener for cross-tab login/logout sync.
 * 2. Proactively refreshes the short-lived 15m access cookie before expiry (timer + tab-wake check).
 */
export function AuthCrossTabSyncBridge() {
  const queryClient = useQueryClient()
  const { data: profile } = useVisitorProfile()
  const lastActivityRefreshAtRef = useRef<number>(Date.now())
  const isAuthenticated = Boolean(profile && profile.role !== ROLES.GUEST)

  useEffect(() => {
    return subscribeAuthSessionChange((reason) => {
      lastActivityRefreshAtRef.current = Date.now()
      if (reason === 'logout') {
        clearClientAuthState(queryClient, { skipProfileReset: true })
      }
      void queryClient.invalidateQueries({ queryKey: VISITOR_PROFILE_QUERY_KEY })
      void queryClient.invalidateQueries({ queryKey: ['knowledge'] })
    })
  }, [queryClient])

  useEffect(() => {
    if (!isAuthenticated) {
      return
    }

    let cancelled = false
    lastActivityRefreshAtRef.current = Date.now()

    const runProactiveRefresh = async (): Promise<void> => {
      if (document.visibilityState === 'hidden') {
        return
      }
      const refreshed = await refreshSessionSingleFlight()
      if (cancelled) {
        return
      }
      lastActivityRefreshAtRef.current = Date.now()
      if (refreshed) {
        broadcastAuthSessionChange()
      } else {
        void queryClient.invalidateQueries({ queryKey: VISITOR_PROFILE_QUERY_KEY })
      }
    }

    const intervalId = window.setInterval(() => {
      void runProactiveRefresh()
    }, PROACTIVE_REFRESH_INTERVAL_MS)

    const onVisibilityChange = (): void => {
      if (document.visibilityState !== 'visible') {
        return
      }
      if (Date.now() - lastActivityRefreshAtRef.current >= VISIBILITY_WAKE_REFRESH_THRESHOLD_MS) {
        void runProactiveRefresh()
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [isAuthenticated, queryClient])

  return null
}
