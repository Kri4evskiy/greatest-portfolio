export const API_ENDPOINTS = {
  health: '/api/health',
  capabilities: '/api/capabilities',
  authRegister: '/api/auth/register',
  authLogin: '/api/auth/login',
  authVerifyEmail: '/api/auth/verify-email',
  authResendVerification: '/api/auth/resend-verification',
  authForgotPassword: '/api/auth/forgot-password',
  authResetPassword: '/api/auth/reset-password',
  authRefresh: '/api/auth/refresh',
  authMe: '/api/auth/me',
  authLogout: '/api/auth/logout',
  authLogoutAll: '/api/auth/logout-all',
  authOAuthStart: '/api/auth/oauth/:provider',
  authOAuthCallback: '/api/auth/oauth/:provider/callback',
  userOnboardingSync: '/api/users/me/onboarding/sync',
  knowledgeMetrics: '/api/knowledge/metrics',
  knowledgeMetricsPaginated: '/api/knowledge/metrics/paginated',
  knowledgeTrending: '/api/knowledge/trending',
  knowledgeArticleView: '/api/knowledge/:slug/view',
  knowledgeArticleHelpful: '/api/knowledge/:slug/helpful',
  telemetryStats: '/api/telemetry/stats',
  telemetryEvents: '/api/telemetry/events',
  telemetryStream: '/api/telemetry/stream',
  telemetryAdminDiagnostics: '/api/telemetry/admin-diagnostics',
  adminFinopsProvider: '/api/admin/finops/:provider',
  labRedisProbe: '/api/lab/redis/probe',
  labRedisBatchBenchmark: '/api/lab/redis/batch-benchmark',
  labStorefrontStampedeProbe: '/api/lab/storefront/stampede-probe',
  labRwaMetrics: '/api/lab/rwa/metrics',
  aiConfig: '/api/ai/config',
  aiChat: '/api/ai/chat',
} as const

export type ApiEndpointPath = (typeof API_ENDPOINTS)[keyof typeof API_ENDPOINTS]

type ExtractParamNames<TPath extends string> = TPath extends `${string}:${infer Param}/${infer Rest}`
  ? Param | ExtractParamNames<`/${Rest}`>
  : TPath extends `${string}:${infer Param}`
    ? Param
    : never

export type EndpointPathParams<TPath extends ApiEndpointPath> = [ExtractParamNames<TPath>] extends [never]
  ? undefined
  : Record<ExtractParamNames<TPath>, string>

/**
 * Resolves parameterized API route templates (e.g. `/api/knowledge/:slug/view`)
 * into URL-encoded concrete paths without per-endpoint helper boilerplate.
 */
export function resolveEndpoint<TPath extends ApiEndpointPath>(
  template: TPath,
  pathParams?: EndpointPathParams<TPath>,
): string {
  if (!pathParams) {
    return template
  }

  let resolved: string = template
  for (const [key, value] of Object.entries(pathParams)) {
    resolved = resolved.replace(`:${key}`, encodeURIComponent(String(value)))
  }
  return resolved
}
