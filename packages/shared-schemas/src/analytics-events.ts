import type { OAuthProvider } from './capabilities.schema.js'
import type { ExplorationMilestone } from './exploration.schema.js'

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
  externalContactClicked: 'external_contact_clicked',
  recommendationLinkClicked: 'recommendation_link_clicked',
  certificationLinkClicked: 'certification_link_clicked',
  onboardingMilestoneReached: 'onboarding_milestone_reached',
  languageSwitched: 'language_switched',
  themeToggled: 'theme_toggled',
  paletteChanged: 'palette_changed',
  aiAssistantOpened: 'ai_assistant_opened',
  aiAssistantPromptSubmitted: 'ai_assistant_prompt_submitted',
  aiAssistantStarterClicked: 'ai_assistant_starter_clicked',
  aiAssistantProviderSelected: 'ai_assistant_provider_selected',
  aiAssistantQuotaUpsellShown: 'ai_assistant_quota_upsell_shown',
} as const

export type ExternalContactChannel = 'linkedin' | 'github' | 'telegram' | 'email' | 'copy_email'

export const AUTH_MODAL_SOURCES = {
  oauthError: 'oauth_error',
  silentRefreshFallback: 'silent_refresh_fallback',
  middlewareRedirect: 'middleware_redirect',
  heroPrimaryCta: 'hero_primary_cta',
  homeClosingCta: 'home_closing_cta',
  footerSseStatus: 'footer_sse_status',
  aiAssistantQuota: 'ai_assistant_quota',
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
  aiChatCompleted: 'ai_chat_completed',
  aiChatQuotaBlocked: 'ai_chat_quota_blocked',
  aiChatTurnstileFailed: 'ai_chat_turnstile_failed',
  aiChatProviderFailover: 'ai_chat_provider_failover',
  aiChatGlobalCircuitOpened: 'ai_chat_global_circuit_opened',
} as const

export const ANALYTICS_EVENTS = {
  ...CLIENT_ANALYTICS_EVENTS,
  ...SERVER_ANALYTICS_EVENTS,
} as const

/**
 * Subset of events configured in PostHog EU Data Pipelines -> HTTP Webhook Destination
 * (`POST /api/webhooks/posthog` -> silent Telegram `#visitors`).
 * Strictly excludes noisy bot events (`rate_limit_triggered`) and events the backend already sends
 * directly to Telegram (zero duplicate alerts).
 */
export const POSTHOG_WEBHOOK_MATCHED_EVENTS = [CLIENT_ANALYTICS_EVENTS.cvPdfDownloaded] as const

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
  [CLIENT_ANALYTICS_EVENTS.externalContactClicked]: { channel: ExternalContactChannel; source: string }
  [CLIENT_ANALYTICS_EVENTS.recommendationLinkClicked]: {
    source: 'home_endorsements' | 'cv_endorsements'
    target: 'linkedin_recommendations'
  }
  [CLIENT_ANALYTICS_EVENTS.certificationLinkClicked]: {
    certificationId: string
    issuer: string
    action: 'verify' | 'preview' | 'linkedin_all'
    source: 'home_credentials' | 'cv_certifications'
  }
  [CLIENT_ANALYTICS_EVENTS.onboardingMilestoneReached]: { step: ExplorationMilestone }
  [CLIENT_ANALYTICS_EVENTS.languageSwitched]: { from: string; to: string; pathname: string }
  [CLIENT_ANALYTICS_EVENTS.themeToggled]: { theme: string }
  [CLIENT_ANALYTICS_EVENTS.paletteChanged]: { palette: string; source?: string }
  [CLIENT_ANALYTICS_EVENTS.aiAssistantOpened]: { locale: string; role: string }
  [CLIENT_ANALYTICS_EVENTS.aiAssistantPromptSubmitted]: {
    provider: string
    locale: string
    charCount: number
    hasHistory: boolean
  }
  [CLIENT_ANALYTICS_EVENTS.aiAssistantStarterClicked]: { starterId: string; locale: string }
  [CLIENT_ANALYTICS_EVENTS.aiAssistantProviderSelected]: { provider: string; locale: string }
  [CLIENT_ANALYTICS_EVENTS.aiAssistantQuotaUpsellShown]: { reason: string; locale: string }
}

export type ClientAnalyticsEventName = (typeof CLIENT_ANALYTICS_EVENTS)[keyof typeof CLIENT_ANALYTICS_EVENTS]
export type ServerAnalyticsEventName = (typeof SERVER_ANALYTICS_EVENTS)[keyof typeof SERVER_ANALYTICS_EVENTS]
export type AnalyticsEventName = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS]
