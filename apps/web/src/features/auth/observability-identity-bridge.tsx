'use client'

import { EXPLORATION_MILESTONES, EXPLORATION_STEPS, type ExplorationMilestone } from '@repo/shared-schemas'
import * as Sentry from '@sentry/nextjs'
import posthog from 'posthog-js'
import { useEffect, useRef } from 'react'
import { isWebPosthogEnabled } from '@/shared/config/posthog/posthog.config'
import { isWebSentryEnabled } from '@/shared/config/sentry/sentry.config'
import { useTrackExploration } from '@/shared/hooks/use-track-exploration'
import { useExplorationActions, useExplorationProgress } from '@/shared/store/use-exploration-store'
import { buildOnboardingSyncPayload, getUnsyncedMilestones } from './lib/onboarding-sync'
import { useSyncOnboardingMutation, useVisitorProfile } from './queries/use-visitor-profile'

/**
 * Detects whether PostHog still holds a persisted `identify()` state from a previous session
 * (for example, after an auth cookie expires across tabs/days).
 * For truly anonymous guests, `distinct_id === $device_id`, so this returns `false` and
 * preserves pre-login history stitching until the visitor signs in.
 */
function hasPersistedPosthogIdentity(): boolean {
  try {
    const distinctId = posthog.get_distinct_id?.()
    const deviceId = posthog.get_property?.('$device_id')
    return (
      typeof distinctId === 'string' && typeof deviceId === 'string' && distinctId.length > 0 && distinctId !== deviceId
    )
  } catch {
    return false
  }
}

/**
 * Synchronizes the authenticated SessionProfile (`useVisitorProfile`) with PostHog, Sentry,
 * and multi-device onboarding progress (`POST /api/users/me/onboarding/sync`):
 * - Identifies authenticated USER/ADMIN by stable UUID (`profile.id`) without leaking `email` PII.
 * - Hydrates server-owned onboarding progress (`server ∪ local`) into `useExplorationStore`.
 * - Incrementally syncs strictly new local milestones to PostgreSQL (0 redundant Neon writes).
 * - Resets PostHog/Sentry on logout or expired sessions while keeping anonymous pre-login history intact.
 */
export function ObservabilityIdentityBridge(): null {
  const { data: profile } = useVisitorProfile()
  const localProgress = useExplorationProgress()
  const { hydrateFromServer } = useExplorationActions()
  const { mutate: syncOnboarding } = useSyncOnboardingMutation()

  const lastSignatureRef = useRef<string | null>(null)
  const syncedUserIdRef = useRef<string | null>(null)
  const syncedMilestonesRef = useRef<Set<ExplorationMilestone>>(new Set())
  const syncInFlightRef = useRef(false)

  const isAuthenticated = Boolean(profile?.id && profile.role !== 'GUEST')
  useTrackExploration(EXPLORATION_STEPS.ACCOUNT_AUTH, isAuthenticated)

  // 1. Hydrate server onboarding progress whenever `GET /api/auth/me` returns an onboarding snapshot
  useEffect(() => {
    if (!profile?.id || profile.role === 'GUEST') {
      syncedUserIdRef.current = null
      syncedMilestonesRef.current = new Set()
      return
    }

    if (syncedUserIdRef.current !== profile.id) {
      syncedUserIdRef.current = profile.id
      syncedMilestonesRef.current = new Set()
    }

    if (profile.onboarding) {
      hydrateFromServer(profile.onboarding)
      for (const stepKey of EXPLORATION_MILESTONES) {
        if (profile.onboarding.steps[stepKey] !== null) {
          syncedMilestonesRef.current.add(stepKey)
        }
      }
    }
  }, [hydrateFromServer, profile])

  // 2. Push ONLY newly completed local milestones to the backend (avoids redundant Neon writes)
  useEffect(() => {
    if (!isAuthenticated || !profile?.id || syncInFlightRef.current) {
      return
    }

    const unsynced = getUnsyncedMilestones(localProgress, syncedMilestonesRef.current)
    if (unsynced.length === 0) {
      return
    }

    const payload = buildOnboardingSyncPayload(localProgress, 'web', unsynced)
    if (!payload) {
      return
    }

    syncInFlightRef.current = true
    for (const stepKey of unsynced) {
      syncedMilestonesRef.current.add(stepKey)
    }

    syncOnboarding(payload, {
      onError: () => {
        // Allow retry on the next step change if the network request failed
        for (const stepKey of unsynced) {
          syncedMilestonesRef.current.delete(stepKey)
        }
      },
      onSettled: () => {
        syncInFlightRef.current = false
      },
    })
  }, [isAuthenticated, localProgress, profile?.id, syncOnboarding])

  // 3. Synchronize PostHog & Sentry identity (strictly UUID + short displayName, never raw email PII)
  useEffect(() => {
    if (!profile) {
      return
    }

    if (profile.id && profile.role !== 'GUEST') {
      const nextSignature = `${profile.id}:${profile.role}:${profile.displayName ?? ''}:${profile.visitorType ?? ''}`
      if (lastSignatureRef.current === nextSignature) {
        return
      }

      if (isWebPosthogEnabled()) {
        posthog.identify(profile.id, {
          name: profile.displayName ?? 'Member',
          role: profile.role,
        })
      }

      if (isWebSentryEnabled()) {
        Sentry.setUser({
          id: profile.id,
          ...(profile.displayName ? { username: profile.displayName } : {}),
        })
        Sentry.setTag('role', profile.role)
        Sentry.setTag('visitorType', profile.visitorType ?? undefined)
      }

      lastSignatureRef.current = nextSignature
      return
    }

    const posthogEnabled = isWebPosthogEnabled()
    const shouldResetStaleSession =
      lastSignatureRef.current !== null || (posthogEnabled && hasPersistedPosthogIdentity())

    if (profile.role === 'GUEST' && shouldResetStaleSession) {
      if (posthogEnabled) {
        posthog.reset()
      }

      if (isWebSentryEnabled()) {
        Sentry.setUser(null)
        Sentry.setTag('role', 'GUEST')
        Sentry.setTag('visitorType', undefined)
      }

      lastSignatureRef.current = null
    }
  }, [profile])

  return null
}
