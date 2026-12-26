import { type InjectionToken, type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common'
import { APP_GUARD, APP_INTERCEPTOR, Reflector } from '@nestjs/core'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { SentryModule } from '@sentry/nestjs/setup'
import { AppController } from './app.controller.js'
import { TimeoutInterceptor } from './common/interceptors/timeout.interceptor.js'
import { CsrfOriginMiddleware } from './common/middleware/csrf-origin.middleware.js'
import { LoggingMiddleware } from './common/middleware/logging.middleware.js'
import { ObservabilityModule } from './common/observability/observability.module.js'
import { appConfig } from './config/app.config.js'
import { MailModule } from './mail/mail.module.js'
import { AiModule } from './modules/ai/ai.module.js'
import { AuthModule } from './modules/auth/auth.module.js'
import { FinopsModule } from './modules/finops/finops.module.js'
import { KnowledgeModule } from './modules/knowledge/knowledge.module.js'
import { LabModule } from './modules/lab/lab.module.js'
import { TelemetryModule } from './modules/telemetry/telemetry.module.js'
import { WebhooksModule } from './modules/webhooks/webhooks.module.js'
import { PrismaModule } from './prisma/prisma.module.js'
import { RedisModule } from './redis/redis.module.js'
import { RedisThrottlerStorage } from './redis/redis-throttler.storage.js'

// NOTE / TODO (Dependency Maintenance):
// @nestjs/core@12.x ships as native ESM ("type": "module"), whereas @nestjs/throttler@6.7.1
// is still published as CommonJS. Under `tsx` dev server, require('@nestjs/core') inside
// @nestjs/throttler resolves a separate Reflector class reference from ESM `import { Reflector }`.
// Bridging the extracted metadata token to NestJS's active Reflector resolves the dual-package
// hazard across both `tsx` and compiled `dist`.
// -> Periodically check `@nestjs/throttler` updates: once it ships native ESM ("type": "module"),
//    this bridge can be safely removed, leaving only `APP_GUARD: ThrottlerGuard`.

const throttlerParamTypes = Reflect.getMetadata('design:paramtypes', ThrottlerGuard) as unknown[] | undefined
const throttlerReflectorToken = throttlerParamTypes?.[2] as InjectionToken | undefined

@Module({
  imports: [
    SentryModule.forRoot(),
    ObservabilityModule,
    RedisModule.forRoot({
      url: appConfig.redisUrl,
    }),
    ThrottlerModule.forRootAsync({
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => ({
        throttlers: [
          {
            ttl: 60000,
            limit: 60,
          },
        ],
        storage,
      }),
    }),
    PrismaModule,
    MailModule.forRoot(appConfig.mail),
    TelemetryModule,
    AuthModule,
    AiModule,
    FinopsModule,
    KnowledgeModule,
    LabModule,
    WebhooksModule,
  ],
  controllers: [AppController],
  providers: [
    Reflector,
    ...(throttlerReflectorToken && throttlerReflectorToken !== Reflector
      ? [{ provide: throttlerReflectorToken, useExisting: Reflector }]
      : []),
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TimeoutInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(LoggingMiddleware, CsrfOriginMiddleware).forRoutes('{*path}')
  }
}
