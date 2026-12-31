'use client'

import { EXPLORATION_STEPS } from '@repo/shared-schemas'
import { useTrackExploration } from '@/shared/hooks/use-track-exploration'

export function LabExplorationTracker(): null {
  useTrackExploration(EXPLORATION_STEPS.INTERACTIVE_LAB)
  return null
}
