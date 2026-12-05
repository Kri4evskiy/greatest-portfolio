'use client'

import { EXPLORATION_STEPS } from '@repo/shared-schemas'
import * as Sentry from '@sentry/nextjs'
import posthog from 'posthog-js'
import { useEffect, useRef } from 'react'
import { isWebPosthogEnabled } from '@/shared/config/posthog/posthog.config'
import { isWebSentryEnabled } from '@/shared/config/sentry/sentry.config'
import { useTrackExploration } from '@/shared/hooks/use-track-exploration'
import { useVisitorProfile } from './queries/use-visitor-profile'

/**
 * Detects whether PostHog still holds a persisted `identify()` state from a previous session
 * (for example, after our 1-day HttpOnly `kb_access_token` cookie expires across tabs/days).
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
 * Synchronizes the authenticated SessionProfile (`useVisitorProfile`) with both PostHog and Sentry:
 * - On authenticated USER / ADMIN session: identifies the user by UUID (`profile.id`) so browser
 *   clicks, Session Replays, Sentry errors, and backend `posthog-node` events merge into one profile,
 *   deduplicating identical profile refetches (`refetchOnWindowFocus`).
 * - On explicit logout (`USER/ADMIN -> GUEST`) OR expired 1-day cookie on a fresh tab: resets PostHog
 *   and clears Sentry user + role/visitorType tags so the next visitor never inherits prior context.
 * - Never calls `posthog.reset()` on a truly anonymous GUEST visit, keeping pre-login history intact.
 */
export function ObservabilityIdentityBridge(): null {
  const { data: profile } = useVisitorProfile()
  const lastSignatureRef = useRef<string | null>(null)

  useTrackExploration(EXPLORATION_STEPS.GUEST_PASS_AUTH, Boolean(profile?.id && profile.role !== 'GUEST'))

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
          name: profile.displayName ?? 'Visitor',
          visitorType: profile.visitorType ?? 'OTHER',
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
