import { z } from 'zod'

/**
 * Single Source of Truth for interactive onboarding / exploration milestones
 * shared across `apps/web` (Zustand + sessionStorage) and `apps/api` (`UserOnboardingStep`).
 *
 * Always reference `EXPLORATION_STEPS.<KEY>` instead of raw string literals.
 */
export const EXPLORATION_STEPS = {
  CMD_K: 'cmd_k',
  THIS_PROJECT_KB: 'this_project_kb',
  TECH_RADAR_ADR: 'tech_radar_adr',
  CV_VIEW: 'cv_view',
  SYSTEM_STATUS: 'system_status',
  INTERACTIVE_LAB: 'interactive_lab',
} as const

export const EXPLORATION_MILESTONES = [
  EXPLORATION_STEPS.CMD_K,
  EXPLORATION_STEPS.THIS_PROJECT_KB,
  EXPLORATION_STEPS.TECH_RADAR_ADR,
  EXPLORATION_STEPS.CV_VIEW,
  EXPLORATION_STEPS.SYSTEM_STATUS,
  EXPLORATION_STEPS.INTERACTIVE_LAB,
] as const

export const ExplorationMilestoneSchema = z.enum(EXPLORATION_MILESTONES)
export type ExplorationMilestone = z.infer<typeof ExplorationMilestoneSchema>

/**
 * Per-step completion timestamps (ISO-8601 UTC string when completed, `null` when pending).
 * Using nullable timestamps instead of bare booleans lets both the UI and Prisma persistence
 * derive completion status (`Boolean(steps[step])`), render chronological visit timelines, and compute
 * activation metrics (Time-to-First-Action, Time-to-Sign-Up, Time-to-Complete).
 */
export const ExplorationStepsRecordSchema = z.object({
  [EXPLORATION_STEPS.CMD_K]: z.iso.datetime().nullable(),
  [EXPLORATION_STEPS.THIS_PROJECT_KB]: z.iso.datetime().nullable(),
  [EXPLORATION_STEPS.TECH_RADAR_ADR]: z.iso.datetime().nullable(),
  [EXPLORATION_STEPS.CV_VIEW]: z.iso.datetime().nullable(),
  [EXPLORATION_STEPS.SYSTEM_STATUS]: z.iso.datetime().nullable(),
  [EXPLORATION_STEPS.INTERACTIVE_LAB]: z.iso.datetime().nullable(),
})

export type ExplorationStepsRecord = z.infer<typeof ExplorationStepsRecordSchema>

/**
 * Timestamped onboarding / exploration progress payload.
 * `onboardingPassed` is intentionally derived (`completedAt !== null`) so it can never drift from `steps`.
 */
export const ExplorationProgressSchema = z.object({
  startedAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  steps: ExplorationStepsRecordSchema,
})

export type ExplorationProgress = z.infer<typeof ExplorationProgressSchema>

export const OnboardingStepSourceEnum = z.enum(['web', 'pre_signup_merge'])
export type OnboardingStepSource = z.infer<typeof OnboardingStepSourceEnum>

/**
 * Client -> API payload for syncing anonymous pre-signup or incremental onboarding steps.
 * Server strictly clamps timestamps to `[now - 30d, now + 5m]` and computes `onboardingCompletedAt` itself.
 */
export const OnboardingSyncInputSchema = z.object({
  startedAt: z.iso.datetime().nullable().optional(),
  source: OnboardingStepSourceEnum.optional().default('web'),
  steps: z
    .array(
      z.object({
        stepKey: ExplorationMilestoneSchema,
        completedAt: z.iso.datetime().optional(),
      }),
    )
    .max(EXPLORATION_MILESTONES.length),
})

export type OnboardingSyncInput = z.infer<typeof OnboardingSyncInputSchema>

export function createEmptyExplorationSteps(): ExplorationStepsRecord {
  return {
    [EXPLORATION_STEPS.CMD_K]: null,
    [EXPLORATION_STEPS.THIS_PROJECT_KB]: null,
    [EXPLORATION_STEPS.TECH_RADAR_ADR]: null,
    [EXPLORATION_STEPS.CV_VIEW]: null,
    [EXPLORATION_STEPS.SYSTEM_STATUS]: null,
    [EXPLORATION_STEPS.INTERACTIVE_LAB]: null,
  }
}

export function createEmptyExplorationProgress(): ExplorationProgress {
  return {
    startedAt: null,
    completedAt: null,
    steps: createEmptyExplorationSteps(),
  }
}

export function getCompletedExplorationCount(progress: ExplorationProgress): number {
  let count = 0
  for (const step of EXPLORATION_MILESTONES) {
    if (progress.steps[step] !== null) {
      count += 1
    }
  }
  return count
}

export function isOnboardingCompleted(progress: ExplorationProgress): boolean {
  return progress.completedAt !== null
}

/**
 * Idempotently marks a milestone as completed with an ISO-8601 UTC timestamp.
 * Preserves the original first-completion timestamp if the step was already recorded,
 * initializes `startedAt`, and stamps `completedAt` once every milestone is completed.
 */
export function markExplorationStep(
  progress: ExplorationProgress,
  milestone: ExplorationMilestone,
  nowIso: string = new Date().toISOString(),
): ExplorationProgress {
  if (progress.steps[milestone] !== null) {
    return progress
  }

  const nextSteps: ExplorationStepsRecord = {
    ...progress.steps,
    [milestone]: nowIso,
  }

  const allCompleted = EXPLORATION_MILESTONES.every((step) => nextSteps[step] !== null)

  return {
    startedAt: progress.startedAt ?? nowIso,
    completedAt: allCompleted ? (progress.completedAt ?? nowIso) : progress.completedAt,
    steps: nextSteps,
  }
}

/**
 * Computes Time-to-Complete (ms) from `startedAt` to `completedAt` once all onboarding steps are finished.
 */
export function getTimeToCompleteMs(progress: ExplorationProgress): number | null {
  if (!progress.startedAt || !progress.completedAt) {
    return null
  }
  const delta = Date.parse(progress.completedAt) - Date.parse(progress.startedAt)
  return Number.isFinite(delta) && delta >= 0 ? delta : null
}
