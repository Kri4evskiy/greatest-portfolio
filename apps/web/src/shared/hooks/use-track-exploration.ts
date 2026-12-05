'use client'

import type { ExplorationMilestone } from '@repo/shared-schemas'
import { useEffect } from 'react'
import { useExplorationActions } from '@/shared/store/use-exploration-store'

/**
 * Declarative React hook for recording an Action-First exploration milestone
 * via the atomic Zustand actions hook (never bypassing React with imperative `.getState()`).
 */
export function useTrackExploration(milestone: ExplorationMilestone, enabled = true): void {
  const { markExplored } = useExplorationActions()

  useEffect(() => {
    if (!enabled) {
      return
    }
    markExplored(milestone)
  }, [enabled, markExplored, milestone])
}
