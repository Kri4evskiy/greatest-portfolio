/**
 * Single Source of Truth for PostHog product & security analytics events across `apps/web` and `apps/api`.
 * - Eliminates scattered magic strings across client & server codebases.
 * - Guarantees strict client (UI intent) vs server (authoritative business facts) ownership with zero double-counting.
 * - Keeps PostHog HTTP Webhook matchers (`POSTHOG_WEBHOOK_MATCHED_EVENTS`) disjoint from direct Telegram `#alerts`.
 */
export const CLIENT_ANALYTICS_EVENTS = {
  /** @deprecated Transitional Guest Pass event — removed in Batch D when GuestPassModal is deleted. */
  guestPassModalOpened: 'guest_pass_modal_opened',
  /** @deprecated Transitional Guest Pass event — removed in Batch D when GuestPassModal is deleted. */
  guestPassUnlocked: 'guest_pass_unlocked',
  authModalOpened: 'auth_modal_opened',
  authSignUpSubmitted: 'auth_sign_up_submitted',
  authLoginSubmitted: 'auth_login_submitted',
  authPasswordResetRequested: 'auth_password_reset_requested',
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
  /** @deprecated Transitional Guest Pass event — removed in Batch C when GuestPass endpoint is deleted. */
  guestPassIssued: 'guest_pass_issued',
  /** @deprecated Transitional Guest Pass event — removed in Batch C when Admin Passcode is deleted. */
  adminEscalationSucceeded: 'admin_escalation_succeeded',
  /** @deprecated Transitional Guest Pass event — removed in Batch C when Admin Passcode is deleted. */
  adminEscalationFailed: 'admin_escalation_failed',
  userRegistered: 'user_registered',
  userEmailVerified: 'user_email_verified',
  emailVerificationResent: 'email_verification_resent',
  userLoginSucceeded: 'user_login_succeeded',
  userLoginFailed: 'user_login_failed',
  adminLoginSucceeded: 'admin_login_succeeded',
  userLoggedOut: 'user_logged_out',
  passwordResetRequested: 'password_reset_requested',
  passwordResetCompleted: 'password_reset_completed',
  allSessionsRevoked: 'all_sessions_revoked',
  onboardingCompleted: 'onboarding_completed',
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
 * Strictly excludes events the backend already sends directly to Telegram `#alerts` (zero duplicate alerts).
 */
export const POSTHOG_WEBHOOK_MATCHED_EVENTS = [
  SERVER_ANALYTICS_EVENTS.rateLimitTriggered,
  CLIENT_ANALYTICS_EVENTS.cvPdfDownloaded,
] as const

export type ClientAnalyticsEventName = (typeof CLIENT_ANALYTICS_EVENTS)[keyof typeof CLIENT_ANALYTICS_EVENTS]
export type ServerAnalyticsEventName = (typeof SERVER_ANALYTICS_EVENTS)[keyof typeof SERVER_ANALYTICS_EVENTS]
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS]
