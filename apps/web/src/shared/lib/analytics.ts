import * as Sentry from '@sentry/nextjs'
import { resolvePublicPosthogHost } from '@/shared/config/env'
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

export function trackEvent(
  event: AnalyticsEventName,
  properties?: Record<string, string | number | boolean | null | undefined>,
): void {
  if (typeof window === 'undefined') {
    return
  }

  const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim()
  const posthogHost = resolvePublicPosthogHost()

  if (!posthogKey) {
    // Graceful no-op in local development when NEXT_PUBLIC_POSTHOG_KEY is unset
    if (process.env.NODE_ENV === 'development') {
      console.debug(`[PostHog Telemetry No-Op] ${event}`, properties ?? {})
    }
    return
  }

  void fetch(`${posthogHost}/capture/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: posthogKey,
      event,
      properties: {
        distinct_id: 'portfolio-visitor',
        ...properties,
      },
      timestamp: new Date().toISOString(),
    }),
    keepalive: true,
  }).catch(() => {
    // Non-blocking analytics
  })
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
