import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module.js'
import { LabController } from './lab.controller.js'
import { LabService } from './lab.service.js'
import { RwaLabService } from './rwa-lab.service.js'

@Module({
  imports: [AuthModule],
  controllers: [LabController],
  providers: [LabService, RwaLabService],
})
export class LabModule {}
