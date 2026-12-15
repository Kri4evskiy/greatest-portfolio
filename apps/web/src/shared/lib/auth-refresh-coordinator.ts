import { API_ENDPOINTS, ROLES, SessionProfileSchema } from '@repo/shared-schemas'
import axios from 'axios'

// Accommodates Render Free cold starts (~20-40s) so the browser never aborts POST /api/auth/refresh
// before receiving the rotated HttpOnly `Set-Cookie`, preventing false REFRESH_TOKEN_REUSE_DETECTED alerts.
const AUTH_REFRESH_TIMEOUT_MS = 45_000
const AUTH_REFRESH_LOCK_NAME = 'workfolio_auth_refresh'
const AUTH_LAST_REFRESHED_STORAGE_KEY = 'workfolio:auth:last_refreshed_at'
const CROSS_TAB_REFRESH_COALESCE_WINDOW_MS = 5_000

// Isolated Axios client for POST /api/auth/refresh so refresh failures never recurse into the 401 interceptor
const refreshAxiosInstance = axios.create({
  withCredentials: true,
  allowAbsoluteUrls: false,
  timeout: AUTH_REFRESH_TIMEOUT_MS,
  headers: {
    Accept: 'application/json',
  },
})

let inflightRefreshPromise: Promise<boolean> | null = null

function readLastRefreshedTimestamp(): number {
  if (typeof window === 'undefined') {
    return 0
  }
  try {
    const raw = window.localStorage.getItem(AUTH_LAST_REFRESHED_STORAGE_KEY)
    const parsed = raw ? Number(raw) : 0
    return Number.isFinite(parsed) ? parsed : 0
  } catch {
    return 0
  }
}

function writeLastRefreshedTimestamp(timestamp: number): void {
  if (typeof window === 'undefined') {
    return
  }
  try {
    window.localStorage.setItem(AUTH_LAST_REFRESHED_STORAGE_KEY, String(timestamp))
  } catch {
    // Ignore storage errors in private/restricted browsers
  }
}

async function runWithCrossTabRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
    return navigator.locks.request(AUTH_REFRESH_LOCK_NAME, task)
  }
  return task()
}

/**
 * Single-flight refresh coordinator shared by:
 * 1. Reactive 401 Axios response interceptor (coalesces concurrent 401s inside the tab).
 * 2. Proactive background refresh timer & Edge Proxy `?refresh=knowledge-base` bounce.
 * Uses Web Locks API + recency timestamp across tabs so waking tabs never trigger false Refresh Reuse alerts.
 */
export function refreshSessionSingleFlight(options?: { force?: boolean }): Promise<boolean> {
  if (inflightRefreshPromise) {
    return inflightRefreshPromise
  }

  const startedAt = Date.now()
  const force = options?.force === true

  inflightRefreshPromise = runWithCrossTabRefreshLock(async () => {
    if (!force) {
      const lastRefreshed = readLastRefreshedTimestamp()
      if (lastRefreshed > 0 && lastRefreshed >= startedAt - CROSS_TAB_REFRESH_COALESCE_WINDOW_MS) {
        return true
      }
    }

    try {
      const response = await refreshAxiosInstance.post<unknown>(API_ENDPOINTS.authRefresh)
      const parsed = SessionProfileSchema.safeParse(response.data)
      if (!parsed.success || parsed.data.role === ROLES.GUEST) {
        return false
      }
      writeLastRefreshedTimestamp(Date.now())
      return true
    } catch {
      return false
    }
  }).finally(() => {
    inflightRefreshPromise = null
  })

  return inflightRefreshPromise
}

export function resetAuthRefreshCoordinatorForTests(): void {
  inflightRefreshPromise = null
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(AUTH_LAST_REFRESHED_STORAGE_KEY)
    } catch {
      // Ignore
    }
  }
}
