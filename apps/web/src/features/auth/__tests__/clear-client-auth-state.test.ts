import { EXPLORATION_STEPS } from '@repo/shared-schemas'
import { QueryClient } from '@tanstack/react-query'
import { afterEach, describe, expect, it } from 'vitest'
import { EXPLORATION_STORAGE_KEY } from '@/shared/lib/exploration-tracker'
import { explorationStore } from '@/shared/store/use-exploration-store'
import { clearClientAuthState, isPrivateAuthQueryKey } from '../lib/clear-client-auth-state'

describe('clearClientAuthState (P1-4 Logout Cache & Storage Isolation)', () => {
  afterEach(() => {
    window.sessionStorage.clear()
    explorationStore.getState().actions.reset()
  })

  it('identifies privileged ADMIN query keys accurately', () => {
    expect(isPrivateAuthQueryKey(['admin', 'finops', 'redis'])).toBe(true)
    expect(isPrivateAuthQueryKey(['telemetry', 'admin-diagnostics'])).toBe(true)
    expect(isPrivateAuthQueryKey(['system', 'capabilities'])).toBe(false)
    expect(isPrivateAuthQueryKey(['telemetry', 'stats'])).toBe(false)
    expect(isPrivateAuthQueryKey(['knowledge', 'metrics'])).toBe(false)
  })

  it('purges ADMIN query caches, explorationStore, and sessionStorage while preserving public caches', () => {
    const queryClient = new QueryClient()
    queryClient.setQueryData(['telemetry', 'admin-diagnostics'], { activeSseStreams: 2 })
    queryClient.setQueryData(['admin', 'finops', 'redis'], { provider: 'redis' })
    queryClient.setQueryData(['system', 'capabilities'], { mode: 'development' })

    explorationStore.getState().actions.markExplored(EXPLORATION_STEPS.CMD_K)
    expect(explorationStore.getState().progress.steps.cmd_k).not.toBeNull()
    expect(window.sessionStorage.getItem(EXPLORATION_STORAGE_KEY)).toBeTruthy()

    clearClientAuthState(queryClient, {
      profileQueryKey: ['auth', 'me'],
      fallbackGuestProfile: {
        id: null,
        displayName: null,
        role: 'GUEST',
        expiresAt: null,
      },
    })

    expect(queryClient.getQueryData(['telemetry', 'admin-diagnostics'])).toBeUndefined()
    expect(queryClient.getQueryData(['admin', 'finops', 'redis'])).toBeUndefined()
    expect(queryClient.getQueryData(['system', 'capabilities'])).toEqual({ mode: 'development' })
    expect(queryClient.getQueryData(['auth', 'me'])).toMatchObject({ role: 'GUEST', id: null })
    expect(explorationStore.getState().progress.steps.cmd_k).toBeNull()
    expect(explorationStore.getState().hasHydrated).toBe(false)
    expect(window.sessionStorage.getItem(EXPLORATION_STORAGE_KEY)).toBeNull()
  })
})
