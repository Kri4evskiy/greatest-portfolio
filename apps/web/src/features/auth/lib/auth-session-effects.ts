'use client'

import type { SessionProfile } from '@repo/shared-schemas'
import type { QueryClient } from '@tanstack/react-query'
import { explorationStore } from '@/shared/store/use-exploration-store'
import { broadcastAuthSessionChange } from './auth-cross-tab-sync'
import { type ClearClientAuthStateOptions, clearClientAuthState } from './clear-client-auth-state'

export function onAuthSessionEstablished(
  queryClient: QueryClient,
  profileQueryKey: readonly unknown[],
  profile: SessionProfile,
): void {
  queryClient.setQueryData(profileQueryKey, profile)
  if (profile.onboarding) {
    explorationStore.getState().actions.hydrateFromServer(profile.onboarding)
  }
  void queryClient.invalidateQueries({ queryKey: ['knowledge'] })
  broadcastAuthSessionChange('login')
}

export function onAuthSessionCleared(queryClient: QueryClient, options: ClearClientAuthStateOptions): void {
  clearClientAuthState(queryClient, options)
  broadcastAuthSessionChange('logout')
}

export function syncExplorationFromServer(progress: NonNullable<SessionProfile['onboarding']>): void {
  explorationStore.getState().actions.hydrateFromServer(progress)
}
