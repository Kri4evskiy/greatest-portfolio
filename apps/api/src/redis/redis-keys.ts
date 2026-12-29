import type { AdminFinopsProvider, PaginatedArticleMetricsQuery, RwaMarketPair, RwaRange } from '@repo/shared-schemas'

/**
 * Root Redis namespace separating all keys belonging to this application when sharing
 * a managed Redis instance (e.g. Upstash / Docker / staging vs production).
 */
export const REDIS_KEY_NAMESPACE = 'workfolio'
export const REDIS_KEY_PREFIX = `${REDIS_KEY_NAMESPACE}:`

/**
 * Centralized Single Source of Truth for all domain Redis key builders across `apps/api`.
 * Every key returned here is automatically prefixed with `REDIS_KEY_PREFIX` inside `RedisService`.
 */
export const REDIS_KEYS = {
  throttle: (throttlerName: string, trackerKey: string): string => `throttle:${throttlerName}:${trackerKey}`,
  throttleBlocked: (throttlerName: string, trackerKey: string): string =>
    `throttle:${throttlerName}:${trackerKey}:blocked`,

  knowledgeMetricsVersion: 'kb:metrics:ver',
  knowledgeMetricsAll: (version: string): string => `kb:metrics:v${version}:all`,
  knowledgeMetricsPage: (version: string, query: PaginatedArticleMetricsQuery): string =>
    `kb:metrics:v${version}:p:o${query.offset}:l${query.limit}:c${query.category ?? 'all'}:s${query.sortBy}`,
  knowledgeViewDedup: (viewerKey: string, slug: string): string => `kb:view:dedup:${viewerKey}:${slug}`,
  knowledgeHelpfulDedup: (sessionId: string, slug: string): string => `kb:helpful:dedup:${sessionId}:${slug}`,
  knowledgeTrendingLeaderboard: 'kb:leaderboard:trending',

  telemetryStats: 'telemetry:stats:v1',

  authRefreshActive: (sessionId: string): string => `auth:rt:${sessionId}`,
  authRefreshUsed: (sessionId: string, tokenHash: string): string => `auth:rt:used:${sessionId}:${tokenHash}`,
  authSessionRevoked: (sessionId: string): string => `auth:revoked:${sessionId}`,
  authUserRevokedBefore: (userId: string): string => `auth:user:revoked-before:${userId}`,
  authOAuthState: (nonce: string): string => `auth:oauth:state:${nonce}`,
  authMailCooldown: (kind: 'verify' | 'reset', emailHash: string): string => `auth:mail:cooldown:${kind}:${emailHash}`,

  finopsTabSnapshot: (provider: AdminFinopsProvider): string => `admin:finops:tab:${provider}`,
  finopsRefreshCooldown: (provider: AdminFinopsProvider): string => `admin:finops:refresh-lock:${provider}`,

  webhookDeliveryDedup: (provider: 'sentry' | 'posthog', deliveryId: string): string =>
    `webhook:delivery:${provider}:${deliveryId}`,

  labRedisProbe: (actorKey: string): string => `lab:redis:probe:${actorKey}`,
  labBatchSummary: (actorKey: string): string => `lab:redis:batch:${actorKey}`,
  labStorefrontStampede: (actorKey: string, skuCode: string): string =>
    `lab:storefront:stampede:${actorKey}:${skuCode}`,
  labRwaMetrics: (pair: RwaMarketPair, range: RwaRange): string => `lab:rwa:${pair}:${range}`,

  // AI Assistant Gateway (`modules/ai`):
  // - 6-key anti-VPN quota counters (burst, guest IP/cookie daily, user daily, IP umbrella, global daily)
  // - One-shot 80% global threshold & fatal provider HTTP 400/401/403/404 Telegram alert latches (`aiQuotaGlobalAlertSent`, `aiProviderFatalAlertSent`)
  // - Cloudflare Turnstile replay shield (`aiTurnstileUsed`) & Tier 1 normalized response cache (`aiResponseCache`)
  aiQuotaBurst: (actorKey: string): string => `ai:quota:burst:${actorKey}`,
  aiQuotaGuestIpDaily: (ipHash: string, dateKey: string): string => `ai:quota:guest:ip:${ipHash}:${dateKey}`,
  aiQuotaGuestCookieDaily: (cookieIdHash: string, dateKey: string): string =>
    `ai:quota:guest:cid:${cookieIdHash}:${dateKey}`,
  aiQuotaUserDaily: (userId: string, dateKey: string): string => `ai:quota:user:${userId}:${dateKey}`,
  aiQuotaIpAllDaily: (ipHash: string, dateKey: string): string => `ai:quota:ip-all:${ipHash}:${dateKey}`,
  aiQuotaGlobal: (dateKey: string): string => `ai:quota:global:${dateKey}`,
  aiQuotaGlobalAlertSent: (dateKey: string): string => `ai:quota:global:alert:${dateKey}`,
  aiProviderFatalAlertSent: (provider: string, statusCode: number): string =>
    `ai:provider:fatal-alert:${provider}:${statusCode}`,
  aiTurnstileUsed: (tokenHash: string): string => `ai:turnstile:used:${tokenHash}`,
  aiResponseCache: (locale: string, provider: string, questionHash: string): string =>
    `ai:cache:${locale}:${provider}:${questionHash}`,

  dbHousekeepingLock: 'db:housekeeping:lock',
} as const
