import {
  createEmptyExplorationProgress,
  EXPLORATION_MILESTONES,
  EXPLORATION_STEPS,
  getTimeToCompleteMs,
  isOnboardingCompleted,
  markExplorationStep,
} from '@repo/shared-schemas'
import { beforeEach, describe, expect, it } from 'vitest'
import { EXPLORATION_STORAGE_KEY } from '@/shared/lib/exploration-tracker'
import { explorationStore } from '../use-exploration-store'

describe('use-exploration-store', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    const state = explorationStore.getState()
    Object.assign(state, { progress: createEmptyExplorationProgress(), hasHydrated: false })
  })

  it('marks milestones with ISO timestamps, preserves first timestamp, and persists to sessionStorage', () => {
    explorationStore.getState().actions.markExplored(EXPLORATION_STEPS.CMD_K)
    const firstCmdKTimestamp = explorationStore.getState().progress.steps[EXPLORATION_STEPS.CMD_K]

    explorationStore.getState().actions.markExplored(EXPLORATION_STEPS.CMD_K)
    explorationStore.getState().actions.markExplored(EXPLORATION_STEPS.TECH_RADAR_ADR)

    const { progress, hasHydrated } = explorationStore.getState()
    expect(hasHydrated).toBe(true)
    expect(progress.startedAt).toBe(firstCmdKTimestamp)
    expect(progress.completedAt).toBeNull()
    expect(isOnboardingCompleted(progress)).toBe(false)
    expect(progress.steps[EXPLORATION_STEPS.CMD_K]).toBe(firstCmdKTimestamp)
    expect(progress.steps[EXPLORATION_STEPS.TECH_RADAR_ADR]).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(progress.steps[EXPLORATION_STEPS.CV_VIEW]).toBeNull()

    const raw = window.sessionStorage.getItem(EXPLORATION_STORAGE_KEY)
    expect(raw).not.toBeNull()
    const parsed = JSON.parse(raw ?? '{}') as { steps: Record<string, string | null> }
    expect(parsed.steps[EXPLORATION_STEPS.CMD_K]).toBe(firstCmdKTimestamp)
    expect(parsed.steps[EXPLORATION_STEPS.TECH_RADAR_ADR]).not.toBeNull()
  })

  it('migrates legacy v1 sessionStorage array and ignores invalid entries', () => {
    window.sessionStorage.setItem(
      'workfolio-explored-systems-v1',
      JSON.stringify([EXPLORATION_STEPS.CV_VIEW, EXPLORATION_STEPS.SYSTEM_STATUS, 'unknown_key', 123]),
    )

    explorationStore.getState().actions.hydrateFromSession()

    const { progress, hasHydrated } = explorationStore.getState()
    expect(hasHydrated).toBe(true)
    expect(progress.steps[EXPLORATION_STEPS.CV_VIEW]).not.toBeNull()
    expect(progress.steps[EXPLORATION_STEPS.SYSTEM_STATUS]).not.toBeNull()
    expect(progress.steps[EXPLORATION_STEPS.CMD_K]).toBeNull()
    expect(window.sessionStorage.getItem('workfolio-explored-systems-v1')).toBeNull()
    expect(window.sessionStorage.getItem(EXPLORATION_STORAGE_KEY)).not.toBeNull()
  })

  it('stamps completedAt and computes Time-to-Complete once every milestone is finished', () => {
    let progress = createEmptyExplorationProgress()
    const start = '2026-12-05T10:00:00.000Z'
    const end = '2026-12-05T10:02:30.000Z'

    for (let i = 0; i < EXPLORATION_MILESTONES.length; i += 1) {
      const step = EXPLORATION_MILESTONES[i]
      if (!step) continue
      const ts = i === EXPLORATION_MILESTONES.length - 1 ? end : start
      progress = markExplorationStep(progress, step, ts)
    }

    expect(isOnboardingCompleted(progress)).toBe(true)
    expect(progress.startedAt).toBe(start)
    expect(progress.completedAt).toBe(end)
    expect(getTimeToCompleteMs(progress)).toBe(150_000)
  })
})
