import {
  createEmptyExplorationProgress,
  type ExplorationMilestone,
  type ExplorationProgress,
  markExplorationStep,
} from '@repo/shared-schemas'
import { create, type StoreApi } from 'zustand'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import {
  clearExplorationProgressFromSession,
  mergeExplorationProgress,
  persistExplorationProgressToSession,
  readExplorationProgressFromSession,
} from '@/shared/lib/exploration-tracker'

export interface ExplorationState {
  progress: ExplorationProgress
  hasHydrated: boolean
}

export interface ExplorationActions {
  hydrateFromSession: () => void
  hydrateFromServer: (serverProgress: ExplorationProgress) => void
  markExplored: (milestone: ExplorationMilestone) => void
  reset: () => void
}

export type ExplorationStore = ExplorationState & {
  actions: ExplorationActions
}

const initialState: ExplorationState = {
  progress: createEmptyExplorationProgress(),
  hasHydrated: false,
}

// Keep base store private so consumers always subscribe via atomic selectors.
const useExplorationStoreBase = create<ExplorationStore>((set) => ({
  ...initialState,
  actions: {
    hydrateFromSession: () =>
      set((state) => {
        if (state.hasHydrated) {
          return state
        }
        const restored = readExplorationProgressFromSession()
        const merged = mergeExplorationProgress(restored, state.progress)
        persistExplorationProgressToSession(merged)
        return {
          progress: merged,
          hasHydrated: true,
        }
      }),
    hydrateFromServer: (serverProgress) =>
      set((state) => {
        const localBase = state.hasHydrated ? state.progress : readExplorationProgressFromSession()
        const merged = mergeExplorationProgress(serverProgress, localBase)
        persistExplorationProgressToSession(merged)
        return {
          progress: merged,
          hasHydrated: true,
        }
      }),
    markExplored: (milestone) =>
      set((state) => {
        const base = state.hasHydrated ? state.progress : readExplorationProgressFromSession()
        if (base.steps[milestone] !== null) {
          return state.hasHydrated ? state : { progress: base, hasHydrated: true }
        }
        const next = markExplorationStep(base, milestone)
        persistExplorationProgressToSession(next)
        trackEvent(CLIENT_ANALYTICS_EVENTS.onboardingMilestoneReached, { step: milestone })
        return {
          progress: next,
          hasHydrated: true,
        }
      }),
    reset: () => {
      clearExplorationProgressFromSession()
      set({
        progress: createEmptyExplorationProgress(),
        hasHydrated: false,
      })
    },
  },
}))

export const explorationStore: Pick<StoreApi<ExplorationStore>, 'getState' | 'subscribe'> = {
  getState: useExplorationStoreBase.getState,
  subscribe: useExplorationStoreBase.subscribe,
}

export const useExplorationActions = () => useExplorationStoreBase((s) => s.actions)

export const useExplorationProgress = () => useExplorationStoreBase((s) => s.progress)
export const useExploredMilestones = () => useExplorationStoreBase((s) => s.progress.steps)
export const useIsOnboardingCompleted = () => useExplorationStoreBase((s) => s.progress.completedAt !== null)
export const useHasHydratedExploration = () => useExplorationStoreBase((s) => s.hasHydrated)
