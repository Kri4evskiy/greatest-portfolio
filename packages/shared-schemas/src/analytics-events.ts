import type { OAuthProvider } from './capabilities.schema.js'

/**
 * Single Source of Truth for PostHog product & security analytics events across `apps/web` and `apps/api`.
 * - Eliminates scattered magic strings across client & server codebases.
 * - Guarantees strict client (UI intent) vs server (authoritative business facts) ownership with zero double-counting.
 * - Keeps PostHog HTTP Webhook matchers (`POSTHOG_WEBHOOK_MATCHED_EVENTS`) disjoint from direct Telegram `#alerts`.
 */
export const CLIENT_ANALYTICS_EVENTS = {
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

export const AUTH_MODAL_SOURCES = {
  oauthError: 'oauth_error',
  silentRefreshFallback: 'silent_refresh_fallback',
  middlewareRedirect: 'middleware_redirect',
  heroPrimaryCta: 'hero_primary_cta',
  homeClosingCta: 'home_closing_cta',
  footerSseStatus: 'footer_sse_status',
} as const

export type AuthModalOpenSource =
  | (typeof AUTH_MODAL_SOURCES)[keyof typeof AUTH_MODAL_SOURCES]
  | `case_study_${string}`
  | `header_${string}`
  | `bento_${string}`
  | `cv_${string}`

export const SERVER_ANALYTICS_EVENTS = {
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

export interface ClientAnalyticsEventPayloads {
  [CLIENT_ANALYTICS_EVENTS.authModalOpened]: { source: AuthModalOpenSource }
  [CLIENT_ANALYTICS_EVENTS.authSignUpSubmitted]: { locale: string }
  [CLIENT_ANALYTICS_EVENTS.authLoginSubmitted]: { mode: 'password' | OAuthProvider }
  [CLIENT_ANALYTICS_EVENTS.authPasswordResetRequested]: { locale: string }
  [CLIENT_ANALYTICS_EVENTS.adrPopoverInspected]: { adrNumber: number; name: string }
  [CLIENT_ANALYTICS_EVENTS.articleRead]: { slug: string; category: string }
  [CLIENT_ANALYTICS_EVENTS.articleHelpfulClicked]: { slug: string; category: string }
  [CLIENT_ANALYTICS_EVENTS.commandPaletteArticleSelected]: { routePath: string; query: string }
  [CLIENT_ANALYTICS_EVENTS.cvPdfDownloaded]: { source: string; fileName: string }
  [CLIENT_ANALYTICS_EVENTS.languageSwitched]: { from: string; to: string; pathname: string }
  [CLIENT_ANALYTICS_EVENTS.themeToggled]: { theme: string }
  [CLIENT_ANALYTICS_EVENTS.paletteChanged]: { palette: string; source?: string }
}

export type ClientAnalyticsEventName = (typeof CLIENT_ANALYTICS_EVENTS)[keyof typeof CLIENT_ANALYTICS_EVENTS]
export type ServerAnalyticsEventName = (typeof SERVER_ANALYTICS_EVENTS)[keyof typeof SERVER_ANALYTICS_EVENTS]
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS]
