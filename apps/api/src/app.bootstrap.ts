import type { NestExpressApplication } from '@nestjs/platform-express'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { SentryExceptionFilter } from './common/filters/sentry-exception.filter.js'
import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js'
import { PostHogService } from './common/observability/posthog.service.js'
import { appConfig } from './config/app.config.js'

export const API_BODY_LIMIT = '100kb'

/**
 * Applies shared HTTP security headers, 100kb JSON parser, reverse-proxy trust config,
 * global `/api` prefix, correlation/error filters, CORS allowlist, and shutdown hooks
 * across both production (`main.ts`) and NestJS integration / E2E suites.
 */
export function configureApp(app: NestExpressApplication): void {
  app.useBodyParser('json', { limit: API_BODY_LIMIT })

  // Configure exact reverse-proxy hop count from validated env (TRUST_PROXY_HOPS, default 1)
  // so ThrottlerGuard extracts the real client IP from X-Forwarded-For without IP spoofing
  // or shared-proxy bucket collisions across topologies (Render direct = 1, Vercel rewrite + Render = 2).
  if (appConfig.isProduction && appConfig.trustProxyHops > 0) {
    app.set('trust proxy', appConfig.trustProxyHops)
  }

  app.setGlobalPrefix('api')
  app.use(
    helmet({
      // Cross-origin CORP permits intentional cross-domain Vercel -> Render API fetches
      // governed by strict CORS allowedOrigins, while strict CSP blocks active rendering of API responses.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  )
  app.use(cookieParser())

  let posthogService: PostHogService | undefined
  try {
    posthogService = app.get(PostHogService, { strict: false })
  } catch {
    posthogService = undefined
  }
  app.useGlobalFilters(new SentryExceptionFilter(posthogService))
  app.useGlobalInterceptors(new LoggingInterceptor())

  app.enableCors({
    origin: appConfig.allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: ['X-Request-Id'],
  })

  app.enableShutdownHooks()
}
