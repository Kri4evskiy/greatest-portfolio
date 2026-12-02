import { Global, Logger, Module, type OnApplicationShutdown } from '@nestjs/common'
import * as Sentry from '@sentry/nestjs'
import { appConfig } from '../../config/app.config.js'
import { PostHogService } from './posthog.service.js'
import { TelegramNotifierService } from './telegram-notifier.service.js'

const SENTRY_FLUSH_TIMEOUT_MS = 2_000

@Global()
@Module({
  providers: [PostHogService, TelegramNotifierService],
  exports: [PostHogService, TelegramNotifierService],
})
export class ObservabilityModule implements OnApplicationShutdown {
  private readonly logger = new Logger(ObservabilityModule.name)

  async onApplicationShutdown(signal?: string): Promise<void> {
    if (!appConfig.sentryEnabled) {
      return
    }
    this.logger.log(`Flushing Sentry transport before shutdown (${signal ?? 'SIGTERM'})...`)
    await Sentry.close(SENTRY_FLUSH_TIMEOUT_MS)
  }
}
