export const EXPLORATION_MILESTONES = [
  'cmd_k',
  'this_project_kb',
  'tech_radar_adr',
  'cv_view',
  'system_status',
  'guest_pass_auth',
] as const

export type ExplorationMilestone = (typeof EXPLORATION_MILESTONES)[number]

const EXPLORATION_STORAGE_KEY = 'workfolio-explored-systems-v1'

const MILESTONE_SET = new Set<string>(EXPLORATION_MILESTONES)

export function isExplorationMilestone(value: unknown): value is ExplorationMilestone {
  return typeof value === 'string' && MILESTONE_SET.has(value)
}

export function createEmptyExplorationMap(): Record<ExplorationMilestone, boolean> {
  return {
    cmd_k: false,
    this_project_kb: false,
    tech_radar_adr: false,
    cv_view: false,
    system_status: false,
    guest_pass_auth: false,
  }
}

export function readExploredMilestonesFromSession(): Record<ExplorationMilestone, boolean> {
  const result = createEmptyExplorationMap()
  if (typeof window === 'undefined') {
    return result
  }

  try {
    const raw = window.sessionStorage.getItem(EXPLORATION_STORAGE_KEY)
    if (!raw) {
      return result
    }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) {
      return result
    }
    for (const item of parsed) {
      if (isExplorationMilestone(item)) {
        result[item] = true
      }
    }
    return result
  } catch {
    return result
  }
}

export function persistExploredMilestonesToSession(explored: Record<ExplorationMilestone, boolean>): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    const active = EXPLORATION_MILESTONES.filter((key) => explored[key])
    window.sessionStorage.setItem(EXPLORATION_STORAGE_KEY, JSON.stringify(active))
  } catch {
    // Ignore storage quota or private browsing restrictions
  }
}
