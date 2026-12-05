import { create, type StoreApi } from 'zustand'
import {
  createEmptyExplorationMap,
  EXPLORATION_MILESTONES,
  type ExplorationMilestone,
  persistExploredMilestonesToSession,
  readExploredMilestonesFromSession,
} from '@/shared/lib/exploration-tracker'

export interface ExplorationState {
  explored: Record<ExplorationMilestone, boolean>
  hasHydrated: boolean
}

export interface ExplorationActions {
  hydrateFromSession: () => void
  markExplored: (milestone: ExplorationMilestone) => void
}

export type ExplorationStore = ExplorationState & {
  actions: ExplorationActions
}

const initialState: ExplorationState = {
  explored: createEmptyExplorationMap(),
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
        const restored = readExploredMilestonesFromSession()
        const merged = createEmptyExplorationMap()
        for (const key of EXPLORATION_MILESTONES) {
          merged[key] = restored[key] || state.explored[key]
        }
        persistExploredMilestonesToSession(merged)
        return {
          explored: merged,
          hasHydrated: true,
        }
      }),
    markExplored: (milestone) =>
      set((state) => {
        const base = state.hasHydrated ? state.explored : readExploredMilestonesFromSession()
        if (state.hasHydrated && base[milestone]) {
          return state
        }
        const next: Record<ExplorationMilestone, boolean> = {
          ...base,
          [milestone]: true,
        }
        persistExploredMilestonesToSession(next)
        return {
          explored: next,
          hasHydrated: true,
        }
      }),
  },
}))

export const explorationStore: Pick<StoreApi<ExplorationStore>, 'getState' | 'subscribe'> = {
  getState: useExplorationStoreBase.getState,
  subscribe: useExplorationStoreBase.subscribe,
}

export const useExploredMilestones = () => useExplorationStoreBase((s) => s.explored)
export const useHasHydratedExploration = () => useExplorationStoreBase((s) => s.hasHydrated)
export const useExplorationActions = () => useExplorationStoreBase((s) => s.actions)
