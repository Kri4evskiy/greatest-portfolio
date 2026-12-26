import { Module } from '@nestjs/common'
import { AiController } from './ai.controller.js'
import { AiCacheService } from './services/ai-cache.service.js'
import { AiContextBuilderService } from './services/ai-context-builder.service.js'
import { AiGatewayService } from './services/ai-gateway.service.js'
import { AiQuotaService } from './services/ai-quota.service.js'
import { TurnstileService } from './services/turnstile.service.js'

@Module({
  controllers: [AiController],
  providers: [TurnstileService, AiQuotaService, AiCacheService, AiContextBuilderService, AiGatewayService],
  exports: [AiGatewayService],
})
export class AiModule {}
