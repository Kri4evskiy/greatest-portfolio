import type { SessionProfile } from '@repo/shared-schemas'
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { identifyMock, resetMock, getDistinctIdMock, getPropertyMock, setUserMock, setTagMock, useVisitorProfileMock } =
  vi.hoisted(() => ({
    identifyMock: vi.fn(),
    resetMock: vi.fn(),
    getDistinctIdMock: vi.fn<() => string>(() => 'anon-device-1'),
    getPropertyMock: vi.fn<(key: string) => unknown>(() => 'anon-device-1'),
    setUserMock: vi.fn(),
    setTagMock: vi.fn(),
    useVisitorProfileMock: vi.fn<() => { data: SessionProfile | undefined }>(),
  }))

vi.mock('posthog-js', () => ({
  default: {
    identify: identifyMock,
    reset: resetMock,
    get_distinct_id: getDistinctIdMock,
    get_property: getPropertyMock,
  },
}))

vi.mock('@sentry/nextjs', () => ({
  setUser: setUserMock,
  setTag: setTagMock,
}))

vi.mock('../queries/use-visitor-profile', () => ({
  useVisitorProfile: useVisitorProfileMock,
}))

import { ObservabilityIdentityBridge } from '../observability-identity-bridge'

const GUEST_PROFILE: SessionProfile = {
  id: null,
  displayName: null,
  visitorType: null,
  role: 'GUEST',
  expiresAt: null,
}

const USER_PROFILE: SessionProfile = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  displayName: 'Alex • Team Lead',
  visitorType: 'TEAM_LEAD',
  role: 'USER',
  expiresAt: '2026-12-03T00:00:00.000Z',
}

describe('ObservabilityIdentityBridge (PostHog identify/reset, dedup, expired 1d cookie & Sentry tags)', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
    getDistinctIdMock.mockReturnValue('anon-device-1')
    getPropertyMock.mockReturnValue('anon-device-1')
  })

  it('preserves anonymous GUEST session, deduplicates identical profile refetches, and clears Sentry tags on logout', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_prod_key')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@o1.ingest.de.sentry.io/1')

    useVisitorProfileMock.mockReturnValue({ data: GUEST_PROFILE })
    const { rerender } = render(<ObservabilityIdentityBridge />)

    expect(identifyMock).not.toHaveBeenCalled()
    expect(resetMock).not.toHaveBeenCalled()
    expect(setUserMock).not.toHaveBeenCalled()

    // Login -> identify & setUser
    useVisitorProfileMock.mockReturnValue({ data: USER_PROFILE })
    rerender(<ObservabilityIdentityBridge />)

    expect(identifyMock).toHaveBeenCalledTimes(1)
    expect(identifyMock).toHaveBeenCalledWith(USER_PROFILE.id, {
      name: 'Alex • Team Lead',
      visitorType: 'TEAM_LEAD',
      role: 'USER',
    })
    expect(setUserMock).toHaveBeenCalledWith({
      id: USER_PROFILE.id,
      username: 'Alex • Team Lead',
    })
    expect(setTagMock).toHaveBeenCalledWith('role', 'USER')
    expect(setTagMock).toHaveBeenCalledWith('visitorType', 'TEAM_LEAD')

    // Refetch with identical profile values -> must NOT re-fire identify()
    useVisitorProfileMock.mockReturnValue({ data: { ...USER_PROFILE } })
    rerender(<ObservabilityIdentityBridge />)
    expect(identifyMock).toHaveBeenCalledTimes(1)

    // Explicit logout -> reset PostHog & clear Sentry user + role/visitorType tags
    useVisitorProfileMock.mockReturnValue({ data: GUEST_PROFILE })
    rerender(<ObservabilityIdentityBridge />)

    expect(resetMock).toHaveBeenCalledTimes(1)
    expect(setUserMock).toHaveBeenCalledWith(null)
    expect(setTagMock).toHaveBeenCalledWith('role', 'GUEST')
    expect(setTagMock).toHaveBeenCalledWith('visitorType', undefined)
  })

  it('resets stale persisted PostHog identity on a fresh tab after the 1-day auth cookie expires', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_prod_key')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@o1.ingest.de.sentry.io/1')

    // Simulate expired 1d cookie: backend returns GUEST, but PostHog still holds yesterday's identified UUID
    getDistinctIdMock.mockReturnValue('550e8400-e29b-41d4-a716-446655440000')
    getPropertyMock.mockReturnValue('anon-device-1')
    useVisitorProfileMock.mockReturnValue({ data: GUEST_PROFILE })

    render(<ObservabilityIdentityBridge />)

    expect(resetMock).toHaveBeenCalledTimes(1)
    expect(setUserMock).toHaveBeenCalledWith(null)
    expect(setTagMock).toHaveBeenCalledWith('role', 'GUEST')
  })
})
