import {
  createEmptyExplorationProgress,
  EXPLORATION_MILESTONES,
  EXPLORATION_STEPS,
  type ExplorationMilestone,
  ExplorationMilestoneSchema,
  type ExplorationProgress,
  ExplorationProgressSchema,
  markExplorationStep,
} from '@repo/shared-schemas'

export const EXPLORATION_STORAGE_KEY = 'workfolio-explored-systems-v2'
const LEGACY_EXPLORATION_STORAGE_KEY = 'workfolio-explored-systems-v1'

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

function normalizeLegacyMilestone(value: unknown): ExplorationMilestone | null {
  if (value === 'guest_pass_auth') {
    return EXPLORATION_STEPS.ACCOUNT_AUTH
  }
  const parsed = ExplorationMilestoneSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export function readExplorationProgressFromSession(): ExplorationProgress {
  if (typeof window === 'undefined') {
    return createEmptyExplorationProgress()
  }

  try {
    const rawV2 = window.sessionStorage.getItem(EXPLORATION_STORAGE_KEY)
    if (rawV2) {
      const parsed: unknown = JSON.parse(rawV2)
      const validated = ExplorationProgressSchema.safeParse(parsed)
      if (validated.success) {
        return validated.data
      }
      // Migrate v2 records persisted under the previous `guest_pass_auth` step key
      if (typeof parsed === 'object' && parsed !== null && 'steps' in parsed) {
        const record = parsed as { startedAt?: unknown; completedAt?: unknown; steps?: Record<string, unknown> }
        if (record.steps && typeof record.steps === 'object' && 'guest_pass_auth' in record.steps) {
          const migratedSteps: Record<string, unknown> = {
            ...record.steps,
            [EXPLORATION_STEPS.ACCOUNT_AUTH]: record.steps.guest_pass_auth ?? null,
          }
          delete migratedSteps.guest_pass_auth
          const migrated = ExplorationProgressSchema.safeParse({
            startedAt: record.startedAt ?? null,
            completedAt: record.completedAt ?? null,
            steps: migratedSteps,
          })
          if (migrated.success) {
            persistExplorationProgressToSession(migrated.data)
            return migrated.data
          }
        }
      }
    }

    // Graceful one-time migration from legacy v1 string[] storage format
    const rawLegacy = window.sessionStorage.getItem(LEGACY_EXPLORATION_STORAGE_KEY)
    if (rawLegacy) {
      const parsed: unknown = JSON.parse(rawLegacy)
      if (Array.isArray(parsed)) {
        const nowIso = new Date().toISOString()
        let migrated = createEmptyExplorationProgress()
        for (const entry of parsed) {
          const normalized = normalizeLegacyMilestone(entry)
          if (normalized) {
            migrated = markExplorationStep(migrated, normalized, nowIso)
          }
        }
        persistExplorationProgressToSession(migrated)
        window.sessionStorage.removeItem(LEGACY_EXPLORATION_STORAGE_KEY)
        return migrated
      }
    }

    return createEmptyExplorationProgress()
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
