import { Controller, Get, Header, Inject, Optional } from '@nestjs/common'
import { SkipThrottle } from '@nestjs/throttler'
import { type SystemCapabilities, SystemCapabilitiesSchema } from '@repo/shared-schemas'
import { appConfig } from './config/app.config.js'
import { TelemetryService } from './modules/telemetry/telemetry.service.js'
import { PrismaService } from './prisma/prisma.service.js'
import { RedisService } from './redis/redis.service.js'

@Controller()
export class AppController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TelemetryService) private readonly telemetry: TelemetryService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {}

  // Infrastructure liveness probe (Render 5s healthcheck + Docker HEALTHCHECK + cron-job.org 10m keep-alive):
  // MUST stay @SkipThrottle() so cloud orchestrator probes perform 0 SQL and 0 Redis commands.
  // `Cache-Control: no-store` ensures proxies/CDNs never serve a cached 200 OK instead of waking/probing the live API.
  @SkipThrottle()
  @Header('Cache-Control', 'no-store')
  @Get('health')
  check() {
    return {
      status: 'ok',
      databaseConnected: this.prisma.isDatabaseConnected(),
      oauthProviders: {
        google: Boolean(appConfig.oauth.google),
        github: Boolean(appConfig.oauth.github),
        telegram: false,
      },
      timestamp: new Date().toISOString(),
    }
  }

  // Live runtime snapshot with a fresh `timestamp` on every call (so ETag/`no-cache` revalidation never returns 304).
  // `Cache-Control: no-store` prevents stale browser/CDN/proxy caching while TanStack Query (`staleTime: 30s`) handles
  // client caching and `TelemetryService` caches TCP probe results server-side (10s RAM / 15s Redis `telemetryStats`).
  @Header('X-Robots-Tag', 'noindex, nofollow')
  @Header('Cache-Control', 'no-store')
  @Get('capabilities')
  async getCapabilities(): Promise<SystemCapabilities> {
    const telemetryTcpConnected = await this.telemetry.checkMicroserviceConnected()
    const redisReady = this.redis?.isReady() ?? false
    const mode = appConfig.isDemoMode ? 'demo' : appConfig.isProduction ? 'production' : 'development'

    return SystemCapabilitiesSchema.parse({
      status: 'ok',
      mode,
      persistence: this.prisma.isDatabaseConnected() ? 'postgresql' : 'in-memory-fallback',
      rateLimiter: redisReady ? 'redis' : 'in-memory',
      telemetryMode: telemetryTcpConnected ? 'tcp-microservice' : 'in-process-fallback',
      telemetryTcpConnected,
      integrations: {
        ...appConfig.integrations,
        redisCache: redisReady,
      },
      oauthProviders: {
        google: Boolean(appConfig.oauth.google),
        github: Boolean(appConfig.oauth.github),
        telegram: false,
      },
      timestamp: new Date().toISOString(),
    })
  }
}
