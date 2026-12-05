import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module.js'
import { TelemetryModule } from '../telemetry/telemetry.module.js'
import { CloudFinopsProvidersService } from './cloud-finops-providers.service.js'
import { FinopsController } from './finops.controller.js'
import { FinopsService } from './finops.service.js'

@Module({
  imports: [AuthModule, TelemetryModule],
  controllers: [FinopsController],
  providers: [CloudFinopsProvidersService, FinopsService],
  exports: [FinopsService],
})
export class FinopsModule {}
