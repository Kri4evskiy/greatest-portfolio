import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { ROLES } from '@repo/shared-schemas'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js'
import type { RequestWithSession } from '../../common/utils/express-request.util.js'
import { AuthService } from './auth.service.js'
import { Roles } from './decorators/roles.decorator.js'
import { type ExplorationProgress, type OnboardingSyncInput, OnboardingSyncInputSchema } from './dto/auth.dto.js'
import { JwtRolesGuard } from './guards/jwt-roles.guard.js'

const OnboardingSyncPipe = new ZodValidationPipe(OnboardingSyncInputSchema)

@Controller('users')
@UseGuards(JwtRolesGuard)
export class UsersOnboardingController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Roles(ROLES.USER, ROLES.ADMIN)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('me/onboarding/sync')
  @HttpCode(HttpStatus.OK)
  async syncMyOnboarding(
    @Req() req: RequestWithSession,
    @Body(OnboardingSyncPipe) body: OnboardingSyncInput,
  ): Promise<ExplorationProgress> {
    const userId = req.sessionProfile?.id
    if (!userId) {
      throw new UnauthorizedException('Active user session required')
    }
    return this.authService.syncUserOnboarding(userId, body)
  }
}
