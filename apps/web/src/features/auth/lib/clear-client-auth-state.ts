'use client'

import type { SessionProfile } from '@repo/shared-schemas'
import type { QueryClient } from '@tanstack/react-query'
import { clearPersistedQueryCache } from '@/shared/providers/query-provider'
import { explorationStore } from '@/shared/store/use-exploration-store'

/**
 * Matches all privileged React Query caches (`['admin', ...]` and `['telemetry', 'admin-*']`)
 * that must be purged immediately on logout or session reset.
 */
export function isPrivateAuthQueryKey(queryKey: readonly unknown[]): boolean {
  const rootKey = queryKey[0]
  if (rootKey === 'admin') {
    return true
  }
  if (rootKey === 'telemetry' && typeof queryKey[1] === 'string' && queryKey[1].startsWith('admin')) {
    return true
  }
  return false
}

export interface ClearClientAuthStateOptions {
  readonly skipProfileReset?: boolean | undefined
  readonly profileQueryKey?: readonly unknown[] | undefined
  readonly fallbackGuestProfile?: SessionProfile | undefined
}

/**
 * Completely wipes sensitive client-side session artifacts so switching accounts in the same
 * browser tab never leaks `ADMIN` React Query caches, `sessionStorage` onboarding progress,
 * or persisted IndexedDB entries across users.
 */
export function clearClientAuthState(queryClient: QueryClient, options?: ClearClientAuthStateOptions): void {
  queryClient.removeQueries({
    predicate: (query) => isPrivateAuthQueryKey(query.queryKey),
  })

  explorationStore.getState().actions.reset()
  void clearPersistedQueryCache()

  if (!options?.skipProfileReset) {
    if (options?.profileQueryKey && options.fallbackGuestProfile) {
      queryClient.setQueryData(options.profileQueryKey, options.fallbackGuestProfile)
    }
    void queryClient.invalidateQueries({ queryKey: ['knowledge'] })
  }
}
