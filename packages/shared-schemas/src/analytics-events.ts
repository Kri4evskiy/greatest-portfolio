/**
 * Single Source of Truth for PostHog product & security analytics events across `apps/web` and `apps/api`.
 * - Eliminates scattered magic strings across client & server codebases.
 * - Guarantees disjoint client vs server ownership (zero double-counting).
 * - Keeps PostHog HTTP Webhook matchers (`POSTHOG_WEBHOOK_MATCHED_EVENTS`) documented alongside code.
 */
export const CLIENT_ANALYTICS_EVENTS = {
  guestPassModalOpened: 'guest_pass_modal_opened',
  guestPassUnlocked: 'guest_pass_unlocked',
  adrPopoverInspected: 'adr_popover_inspected',
  articleRead: 'article_read',
  articleHelpfulClicked: 'article_helpful_clicked',
  commandPaletteArticleSelected: 'command_palette_article_selected',
  cvPdfDownloaded: 'cv_pdf_downloaded',
  languageSwitched: 'language_switched',
  themeToggled: 'theme_toggled',
  paletteChanged: 'palette_changed',
} as const

export const SERVER_ANALYTICS_EVENTS = {
  guestPassIssued: 'guest_pass_issued',
  adminEscalationSucceeded: 'admin_escalation_succeeded',
  adminEscalationFailed: 'admin_escalation_failed',
  refreshTokenReuseDetected: 'refresh_token_reuse_detected',
  articleHelpfulRecorded: 'article_helpful_recorded',
  rateLimitTriggered: 'rate_limit_triggered',
  telegramBotLinked: 'telegram_bot_linked',
} as const

export const ANALYTICS_EVENTS = {
  ...CLIENT_ANALYTICS_EVENTS,
  ...SERVER_ANALYTICS_EVENTS,
} as const

/**
 * Subset of events configured in PostHog EU Data Pipelines -> HTTP Webhook Destination
 * (`POST /api/webhooks/posthog` -> Telegram `#alerts`).
 */
export const POSTHOG_WEBHOOK_MATCHED_EVENTS = [
  SERVER_ANALYTICS_EVENTS.rateLimitTriggered,
  CLIENT_ANALYTICS_EVENTS.cvPdfDownloaded,
] as const

export type ClientAnalyticsEventName = (typeof CLIENT_ANALYTICS_EVENTS)[keyof typeof CLIENT_ANALYTICS_EVENTS]
export type ServerAnalyticsEventName = (typeof SERVER_ANALYTICS_EVENTS)[keyof typeof SERVER_ANALYTICS_EVENTS]
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS]
