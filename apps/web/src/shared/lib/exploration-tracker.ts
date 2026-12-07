import {
  createEmptyExplorationProgress,
  EXPLORATION_MILESTONES,
  type ExplorationMilestone,
  ExplorationMilestoneSchema,
  type ExplorationProgress,
  ExplorationProgressSchema,
} from '@repo/shared-schemas'

export const EXPLORATION_STORAGE_KEY = 'workfolio-explored-systems'

export function isExplorationMilestone(value: unknown): value is ExplorationMilestone {
  return ExplorationMilestoneSchema.safeParse(value).success
}

export function mergeExplorationProgress(
  primary: ExplorationProgress,
  secondary: ExplorationProgress,
): ExplorationProgress {
  const mergedSteps = createEmptyExplorationProgress().steps

  for (const step of EXPLORATION_MILESTONES) {
    const a = primary.steps[step]
    const b = secondary.steps[step]
    if (a && b) {
      mergedSteps[step] = Date.parse(a) <= Date.parse(b) ? a : b
    } else {
      mergedSteps[step] = a ?? b ?? null
    }
  }

  const timestamps = EXPLORATION_MILESTONES.map((step) => mergedSteps[step]).filter(
    (value): value is string => value !== null,
  )

  const startedCandidates = [primary.startedAt, secondary.startedAt, ...timestamps].filter(
    (value): value is string => value !== null,
  )
  const earliestStarted =
    startedCandidates.length > 0
      ? startedCandidates.reduce((earliest, current) =>
          Date.parse(current) < Date.parse(earliest) ? current : earliest,
        )
      : null

  const allCompleted = EXPLORATION_MILESTONES.every((step) => mergedSteps[step] !== null)
  const completedCandidates = [primary.completedAt, secondary.completedAt].filter(
    (value): value is string => value !== null,
  )
  let completedAt: string | null = null
  if (allCompleted) {
    if (completedCandidates.length > 0) {
      completedAt = completedCandidates.reduce((earliest, current) =>
        Date.parse(current) < Date.parse(earliest) ? current : earliest,
      )
    } else if (timestamps.length > 0) {
      completedAt = timestamps.reduce((latest, current) =>
        Date.parse(current) > Date.parse(latest) ? current : latest,
      )
    }
  }

  return {
    startedAt: earliestStarted,
    completedAt,
    steps: mergedSteps,
  }
}

export function readExplorationProgressFromSession(): ExplorationProgress {
  if (typeof window === 'undefined') {
    return createEmptyExplorationProgress()
  }

  try {
    const raw = window.sessionStorage.getItem(EXPLORATION_STORAGE_KEY)
    if (!raw) {
      return createEmptyExplorationProgress()
    }

    const parsed: unknown = JSON.parse(raw)
    const validated = ExplorationProgressSchema.safeParse(parsed)
    return validated.success ? validated.data : createEmptyExplorationProgress()
  } catch {
    return createEmptyExplorationProgress()
  }
}

export function persistExplorationProgressToSession(progress: ExplorationProgress): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.sessionStorage.setItem(EXPLORATION_STORAGE_KEY, JSON.stringify(progress))
  } catch {
    // Ignore storage quota or private browsing restrictions
  }
}

export function clearExplorationProgressFromSession(): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    window.sessionStorage.removeItem(EXPLORATION_STORAGE_KEY)
  } catch {
    // Ignore storage quota or private browsing restrictions
  }
}
