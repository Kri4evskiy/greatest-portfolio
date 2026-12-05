import { Controller, Get, Inject, Param, Query, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { ROLES } from '@repo/shared-schemas'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js'
import { Roles } from '../auth/decorators/roles.decorator.js'
import { JwtRolesGuard } from '../auth/guards/jwt-roles.guard.js'
import {
  type AdminFinopsProvider,
  AdminFinopsProviderEnum,
  type AdminFinopsQuery,
  AdminFinopsQuerySchema,
  type AdminFinopsTabResponse,
} from './dto/finops.dto.js'
import { FinopsService } from './finops.service.js'

const AdminFinopsProviderPipe = new ZodValidationPipe(AdminFinopsProviderEnum)
const AdminFinopsQueryPipe = new ZodValidationPipe(AdminFinopsQuerySchema)

@Controller('admin/finops')
@UseGuards(JwtRolesGuard)
@Roles(ROLES.ADMIN)
export class FinopsController {
  constructor(
    @Inject(FinopsService)
    private readonly finopsService: FinopsService,
  ) {}

  @Get(':provider')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  async getProviderSnapshot(
    @Param('provider', AdminFinopsProviderPipe) provider: AdminFinopsProvider,
    @Query(AdminFinopsQueryPipe) query: AdminFinopsQuery,
  ): Promise<AdminFinopsTabResponse> {
    return this.finopsService.getProviderSnapshot(provider, query.refresh)
  }
}
