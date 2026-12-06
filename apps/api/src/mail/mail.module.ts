import { Module } from '@nestjs/common'
import { ConfigurableModuleClass } from './mail.module-definition.js'
import { MailService } from './mail.service.js'

@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule extends ConfigurableModuleClass {}
