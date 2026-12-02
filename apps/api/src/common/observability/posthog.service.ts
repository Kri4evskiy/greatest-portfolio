import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common'
import { PostHog } from 'posthog-node'
import { appConfig } from '../../config/app.config.js'

export type ServerPostHogEvent =
  | 'guest_pass_issued'
  | 'admin_escalation_succeeded'
  | 'admin_escalation_failed'
  | 'article_helpful_recorded'
  | 'rate_limit_triggered'
  | 'telegram_bot_linked'

const POSTHOG_FLUSH_AT = 20
const POSTHOG_FLUSH_INTERVAL_MS = 10_000

/**
 * Long-lived NestJS server-side PostHog client (`posthog-node`).
 * - Graceful no-op when `POSTHOG_API_KEY` is missing or outside production (unless `POSTHOG_ENABLE_IN_DEV=true`).
 * - Batches fire-and-forget events (`flushAt: 20`, `flushInterval: 10s`) and flushes cleanly on SIGTERM via `onModuleDestroy()`.
 * - Uses `$process_person_profile: false` on anonymous security events so scanners/bots never pollute `People -> Persons`.
 */
@Injectable()
export class PostHogService implements OnModuleDestroy {
  private readonly logger = new Logger(PostHogService.name)
  private client: PostHog | null

  constructor() {
    if (appConfig.posthogEnabled && appConfig.posthogApiKey) {
      this.client = new PostHog(appConfig.posthogApiKey, {
        host: appConfig.posthogHost,
        flushAt: POSTHOG_FLUSH_AT,
        flushInterval: POSTHOG_FLUSH_INTERVAL_MS,
      })
    } else {
      this.client = null
    }
  }

  /**
   * Test factory allowing isolated unit tests to inject a mock or null PostHog client
   * without adding constructor parameters that NestJS DI would attempt to resolve.
   */
  static createWithClient(client: PostHog | null): PostHogService {
    const instance = new PostHogService()
    instance.client = client
    return instance
  }

  isEnabled(): boolean {
    return this.client !== null
  }

  captureForUser(distinctId: string, event: ServerPostHogEvent, properties?: Record<string, unknown>): void {
    if (!this.client) {
      return
    }

    try {
      this.client.capture({
        distinctId,
        event,
        ...(properties ? { properties } : {}),
      })
    } catch (error) {
      this.logger.warn(`PostHog user capture skipped (${event}): ${String(error)}`)
    }
  }

  captureAnonymous(event: ServerPostHogEvent, properties?: Record<string, unknown>): void {
    if (!this.client) {
      return
    }

    try {
      this.client.capture({
        distinctId: 'system:anonymous',
        event,
        properties: {
          ...properties,
          $process_person_profile: false,
        },
      })
    } catch (error) {
      this.logger.warn(`PostHog anonymous capture skipped (${event}): ${String(error)}`)
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.client) {
      return
    }

    try {
      await this.client.shutdown()
    } catch (error) {
      this.logger.warn(`PostHog shutdown flush warning: ${String(error)}`)
    }
  }
}
