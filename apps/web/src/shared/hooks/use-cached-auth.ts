'use client'

import { ROLES, type SessionProfile } from '@repo/shared-schemas'
import { hashKey, useQueryClient } from '@tanstack/react-query'
import { useCallback, useSyncExternalStore } from 'react'

const AUTH_ME_QUERY_KEY = ['auth', 'me'] as const
const AUTH_ME_QUERY_HASH = hashKey(AUTH_ME_QUERY_KEY)

function getServerAuthSnapshot(): SessionProfile | undefined {
  return undefined
}

/**
 * Read-only reactive subscriber to the root `['auth', 'me']` TanStack Query cache.
 * Subscribes directly to `QueryCache` via `useSyncExternalStore` instead of mounting
 * a `useQuery({ queryFn: skipToken })` observer — preventing `skipToken` from
 * overwriting `useVisitorProfile()`'s `queryFn` on `['auth', 'me']` and throwing
 * `Missing queryFn: '["auth","me"]'` during cross-tab `invalidateQueries()`,
 * while keeping `entities/*` strictly decoupled from `features/auth/*` under FSD-Modular rules.
 */
export function useCachedAuth() {
  const queryClient = useQueryClient()

  const subscribe = useCallback(
    (onStoreChange: () => void) =>
      queryClient.getQueryCache().subscribe((event) => {
        if (
          event.query.queryHash === AUTH_ME_QUERY_HASH &&
          (event.type === 'added' || event.type === 'updated' || event.type === 'removed')
        ) {
          onStoreChange()
        }
      }),
    [queryClient],
  )

  const getSnapshot = useCallback(() => queryClient.getQueryData<SessionProfile>(AUTH_ME_QUERY_KEY), [queryClient])

  const profile = useSyncExternalStore(subscribe, getSnapshot, getServerAuthSnapshot)
  const isUnlocked = profile?.role === ROLES.USER || profile?.role === ROLES.ADMIN

  return {
    profile,
    isUnlocked,
  }
}
