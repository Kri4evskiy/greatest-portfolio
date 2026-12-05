import { beforeEach, describe, expect, it } from 'vitest'
import { createEmptyExplorationMap } from '@/shared/lib/exploration-tracker'
import { explorationStore } from '../use-exploration-store'

describe('use-exploration-store', () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    // Reset internal state cleanly between test cases
    const state = explorationStore.getState()
    const empty = createEmptyExplorationMap()
    Object.assign(state, { explored: empty, hasHydrated: false })
  })

  it('marks milestones and persists them to sessionStorage', () => {
    explorationStore.getState().actions.markExplored('cmd_k')
    explorationStore.getState().actions.markExplored('tech_radar_adr')

    const { explored, hasHydrated } = explorationStore.getState()
    expect(hasHydrated).toBe(true)
    expect(explored.cmd_k).toBe(true)
    expect(explored.tech_radar_adr).toBe(true)
    expect(explored.cv_view).toBe(false)

    const raw = window.sessionStorage.getItem('workfolio-explored-systems-v1')
    expect(raw).not.toBeNull()
    expect(JSON.parse(raw ?? '[]')).toEqual(['cmd_k', 'tech_radar_adr'])
  })

  it('hydrates previously stored milestones and ignores invalid entries', () => {
    window.sessionStorage.setItem(
      'workfolio-explored-systems-v1',
      JSON.stringify(['cv_view', 'system_status', 'unknown_key', 123]),
    )

    explorationStore.getState().actions.hydrateFromSession()

    const { explored, hasHydrated } = explorationStore.getState()
    expect(hasHydrated).toBe(true)
    expect(explored.cv_view).toBe(true)
    expect(explored.system_status).toBe(true)
    expect(explored.cmd_k).toBe(false)
  })
})
