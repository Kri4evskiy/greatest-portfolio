import { EXPLORATION_STEPS, type SessionProfile } from '@repo/shared-schemas'
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const {
  identifyMock,
  registerMock,
  resetMock,
  getDistinctIdMock,
  getPropertyMock,
  setUserMock,
  setTagMock,
  useVisitorProfileMock,
  syncOnboardingMutateMock,
} = vi.hoisted(() => ({
  identifyMock: vi.fn(),
  registerMock: vi.fn(),
  resetMock: vi.fn(),
  getDistinctIdMock: vi.fn<() => string>(() => 'anon-device-1'),
  getPropertyMock: vi.fn<(key: string) => unknown>(() => 'anon-device-1'),
  setUserMock: vi.fn(),
  setTagMock: vi.fn(),
  useVisitorProfileMock: vi.fn<() => { data: SessionProfile | undefined }>(),
  syncOnboardingMutateMock: vi.fn(),
}))

vi.mock('posthog-js', () => ({
  default: {
    identify: identifyMock,
    register: registerMock,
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
  useSyncOnboardingMutation: () => ({
    mutate: syncOnboardingMutateMock,
  }),
}))

import { explorationStore } from '@/shared/store/use-exploration-store'
import { ObservabilityIdentityBridge } from '../observability-identity-bridge'

const GUEST_PROFILE: SessionProfile = {
  id: null,
  displayName: null,
  role: 'GUEST',
  expiresAt: null,
}

const USER_PROFILE: SessionProfile = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  displayName: 'reader',
  email: 'reader@example.com',
  emailVerifiedAt: '2026-12-03T00:00:00.000Z',
  role: 'USER',
  expiresAt: '2026-12-10T00:00:00.000Z',
}

describe('ObservabilityIdentityBridge (PostHog identify/reset, no email PII, Sentry tags & onboarding sync)', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
    explorationStore.getState().actions.reset()
    window.sessionStorage.clear()
    getDistinctIdMock.mockReturnValue('anon-device-1')
    getPropertyMock.mockReturnValue('anon-device-1')
  })

  it('preserves anonymous GUEST session, identifies without email PII, syncs new onboarding milestones, and resets on logout', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_prod_key')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@o1.ingest.de.sentry.io/1')

    useVisitorProfileMock.mockReturnValue({ data: GUEST_PROFILE })
    const { rerender } = render(<ObservabilityIdentityBridge />)

    expect(identifyMock).not.toHaveBeenCalled()
    expect(resetMock).not.toHaveBeenCalled()
    expect(setUserMock).not.toHaveBeenCalled()

    // Pre-login milestone recorded locally -> synced incrementally on sign-in
    explorationStore.getState().actions.markExplored(EXPLORATION_STEPS.INTERACTIVE_LAB)

    // Login -> identify & setUser strictly without email PII
    useVisitorProfileMock.mockReturnValue({ data: USER_PROFILE })
    rerender(<ObservabilityIdentityBridge />)

    expect(identifyMock).toHaveBeenCalledTimes(1)
    expect(identifyMock).toHaveBeenCalledWith(USER_PROFILE.id, {
      name: 'reader',
      role: 'USER',
    })
    expect(setUserMock).toHaveBeenCalledWith({
      id: USER_PROFILE.id,
      username: 'reader',
    })
    expect(setTagMock).toHaveBeenCalledWith('role', 'USER')

    // Incremental onboarding sync emits newly recorded local INTERACTIVE_LAB milestone to server
    expect(syncOnboardingMutateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'web',
        steps: expect.arrayContaining([expect.objectContaining({ stepKey: EXPLORATION_STEPS.INTERACTIVE_LAB })]),
      }),
      expect.any(Object),
    )

    // Refetch with identical profile values -> must NOT re-fire identify()
    useVisitorProfileMock.mockReturnValue({ data: { ...USER_PROFILE } })
    rerender(<ObservabilityIdentityBridge />)
    expect(identifyMock).toHaveBeenCalledTimes(1)

    // Explicit logout -> reset PostHog & clear Sentry user + role tag
    useVisitorProfileMock.mockReturnValue({ data: GUEST_PROFILE })
    rerender(<ObservabilityIdentityBridge />)

    expect(resetMock).toHaveBeenCalledTimes(1)
    expect(registerMock).toHaveBeenLastCalledWith(expect.objectContaining({ auth_state: 'guest' }))
    expect(setUserMock).toHaveBeenCalledWith(null)
    expect(setTagMock).toHaveBeenCalledWith('role', 'GUEST')
  })

  it('resets stale persisted PostHog identity on a fresh tab after the auth cookie expires', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_prod_key')
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://public@o1.ingest.de.sentry.io/1')

    getDistinctIdMock.mockReturnValue('550e8400-e29b-41d4-a716-446655440000')
    getPropertyMock.mockReturnValue('anon-device-1')
    useVisitorProfileMock.mockReturnValue({ data: GUEST_PROFILE })

    render(<ObservabilityIdentityBridge />)

    expect(resetMock).toHaveBeenCalledTimes(1)
    expect(registerMock).toHaveBeenLastCalledWith(expect.objectContaining({ auth_state: 'guest' }))
    expect(setUserMock).toHaveBeenCalledWith(null)
    expect(setTagMock).toHaveBeenCalledWith('role', 'GUEST')
  })
})
