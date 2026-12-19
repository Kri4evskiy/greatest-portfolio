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

  dbHousekeepingLock: 'db:housekeeping:lock',
} as const
