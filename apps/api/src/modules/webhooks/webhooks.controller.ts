import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import type { RequestWithSession } from '../../common/utils/express-request.util.js'
import { appConfig } from '../../config/app.config.js'
import { WebhooksService } from './webhooks.service.js'

@Controller('webhooks')
export class WebhooksController {
  constructor(
    @Inject(WebhooksService)
    private readonly webhooksService: WebhooksService,
  ) {}

  @Post('sentry')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async handleSentry(
    @Req() req: RequestWithSession,
    @Headers('sentry-hook-signature') signature: string | undefined,
    @Headers('sentry-hook-resource') resource: string | undefined,
    @Headers('request-timestamp') requestTimestamp: string | undefined,
    @Headers('sentry-hook-timestamp') sentryTimestamp: string | undefined,
    @Headers('request-id') requestId: string | undefined,
    @Headers('sentry-hook-id') sentryHookId: string | undefined,
    @Body() payload: unknown,
  ): Promise<{ received: true }> {
    const isValid = this.webhooksService.verifySentrySignature(req.rawBody, signature, appConfig.sentryWebhookSecret)
    if (!isValid) {
      throw new UnauthorizedException('Invalid Sentry webhook signature')
    }

    if (!this.webhooksService.verifyReplayWindow(requestTimestamp ?? sentryTimestamp)) {
      throw new UnauthorizedException('Sentry webhook timestamp outside allowed replay window')
    }

    await this.webhooksService.handleSentryWebhook(payload, resource, requestId ?? sentryHookId, req.rawBody)
    return { received: true }
  }

  @Post('posthog')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async handlePosthog(
    @Req() req: RequestWithSession,
    @Headers('x-posthog-webhook-secret') secretHeader: string | undefined,
    @Headers('x-posthog-timestamp') posthogTimestamp: string | undefined,
    @Headers('x-posthog-delivery-id') deliveryId: string | undefined,
    @Body() payload: unknown,
  ): Promise<{ received: true }> {
    const isValid = this.webhooksService.verifyPosthogSecret(secretHeader, appConfig.posthogWebhookSecret)
    if (!isValid) {
      throw new UnauthorizedException('Invalid PostHog webhook secret')
    }

    if (!this.webhooksService.verifyReplayWindow(posthogTimestamp)) {
      throw new UnauthorizedException('PostHog webhook timestamp outside allowed replay window')
    }

    await this.webhooksService.handlePosthogWebhook(payload, deliveryId, req.rawBody)
    return { received: true }
  }
}
