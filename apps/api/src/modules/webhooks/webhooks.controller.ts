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
    @Body() payload: unknown,
  ): Promise<{ received: true }> {
    const isValid = this.webhooksService.verifySentrySignature(req.rawBody, signature, appConfig.sentryWebhookSecret)
    if (!isValid) {
      throw new UnauthorizedException('Invalid Sentry webhook signature')
    }

    await this.webhooksService.handleSentryWebhook(payload, resource)
    return { received: true }
  }

  @Post('posthog')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async handlePosthog(
    @Headers('x-posthog-webhook-secret') secretHeader: string | undefined,
    @Body() payload: unknown,
  ): Promise<{ received: true }> {
    const isValid = this.webhooksService.verifyPosthogSecret(secretHeader, appConfig.posthogWebhookSecret)
    if (!isValid) {
      throw new UnauthorizedException('Invalid PostHog webhook secret')
    }

    await this.webhooksService.handlePosthogWebhook(payload)
    return { received: true }
  }
}
