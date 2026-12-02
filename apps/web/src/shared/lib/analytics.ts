import * as Sentry from '@sentry/nextjs'
import posthog from 'posthog-js'
import { isWebPosthogEnabled } from '@/shared/config/posthog/posthog.config'
import { isWebSentryEnabled } from '@/shared/config/sentry/sentry.config'

export type AnalyticsEventName =
  | 'guest_pass_modal_opened'
  | 'guest_pass_unlocked'
  | 'adr_popover_inspected'
  | 'article_read'
  | 'article_helpful_clicked'
  | 'command_palette_article_selected'
  | 'cv_pdf_downloaded'
  | 'language_switched'
  | 'theme_toggled'
  | 'palette_changed'

/**
 * Product analytics event hook backed by PostHog (`posthog-js` via same-origin `/ingest` proxy).
 * Stays silent in development/test by default so free-tier quotas are never burned,
 * unless explicitly opted in via `NEXT_PUBLIC_POSTHOG_ENABLE_IN_DEV=true`.
 */
export function trackEvent(
  event: AnalyticsEventName,
  properties?: Record<string, string | number | boolean | null | undefined>,
): void {
  if (typeof window === 'undefined') {
    return
  }

  if (!isWebPosthogEnabled()) {
    if (process.env.NODE_ENV === 'development') {
      console.debug(`[PostHog Telemetry No-Op] ${event}`, properties ?? {})
    }
    return
  }

  try {
    posthog.capture(event, properties)
  } catch {
    // Non-blocking analytics
  }
}

/**
 * Client exception hook for Sentry observability.
 * Stays silent in development/test by default so free-tier quotas are never burned,
 * unless explicitly opted in via `NEXT_PUBLIC_SENTRY_ENABLE_IN_DEV=true`.
 */
export function captureClientException(
  error: unknown,
  context?: Record<string, string | number | boolean | undefined>,
): void {
  if (typeof window === 'undefined') {
    return
  }

  if (!isWebSentryEnabled()) {
    if (process.env.NODE_ENV === 'development') {
      console.debug('[Sentry Dev No-Op — disabled outside production]', error, context ?? {})
    }
    return
  }

  Sentry.captureException(error, context ? { extra: context } : undefined)
}
