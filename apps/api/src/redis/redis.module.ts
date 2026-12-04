import { Module } from '@nestjs/common'
import { ConfigurableModuleClass } from './redis.module-definition.js'
import { RedisService } from './redis.service.js'
import { RedisThrottlerStorage } from './redis-throttler.storage.js'

@Module({
  providers: [RedisService, RedisThrottlerStorage],
  exports: [RedisService, RedisThrottlerStorage],
})
export class RedisModule extends ConfigurableModuleClass {}
