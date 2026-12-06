import {
  EXPLORATION_MILESTONES,
  type ExplorationMilestone,
  type ExplorationProgress,
  type OnboardingStepSource,
  type OnboardingSyncInput,
} from '@repo/shared-schemas'

/**
 * Converts a client `ExplorationProgress` snapshot into an `OnboardingSyncInput` payload
 * containing only completed milestones, or returns `undefined` if nothing has been explored yet.
 */
export function buildOnboardingSyncPayload(
  progress: ExplorationProgress,
  source: OnboardingStepSource = 'web',
  onlySteps?: readonly ExplorationMilestone[] | undefined,
): OnboardingSyncInput | undefined {
  const targetSteps = onlySteps ?? EXPLORATION_MILESTONES
  const steps: Array<{ stepKey: ExplorationMilestone; completedAt?: string }> = []

  for (const stepKey of targetSteps) {
    const completedAt = progress.steps[stepKey]
    if (completedAt) {
      steps.push({ stepKey, completedAt })
    }
  }

  if (steps.length === 0) {
    return undefined
  }

  return {
    ...(progress.startedAt ? { startedAt: progress.startedAt } : {}),
    source,
    steps,
  }
}

/**
 * Returns milestones completed locally that are not yet reflected in the known synced server set.
 */
export function getUnsyncedMilestones(
  localProgress: ExplorationProgress,
  syncedSteps: ReadonlySet<ExplorationMilestone>,
): ExplorationMilestone[] {
  const unsynced: ExplorationMilestone[] = []
  for (const stepKey of EXPLORATION_MILESTONES) {
    if (localProgress.steps[stepKey] !== null && !syncedSteps.has(stepKey)) {
      unsynced.push(stepKey)
    }
  }
  return unsynced
}
