import { Global, Module } from '@nestjs/common'
import { DatabaseHousekeepingService } from './database-housekeeping.service.js'
import { PrismaService } from './prisma.service.js'

@Global()
@Module({
  providers: [PrismaService, DatabaseHousekeepingService],
  exports: [PrismaService, DatabaseHousekeepingService],
})
export class PrismaModule {}
