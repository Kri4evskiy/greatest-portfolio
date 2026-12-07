import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { ROLES, type Role } from '@repo/shared-schemas'
import { IS_PUBLIC_KEY } from '../../../common/decorators/public.decorator.js'
import { extractCookieString, type RequestWithSession } from '../../../common/utils/express-request.util.js'
import { appConfig } from '../../../config/app.config.js'
import {
  AuthService,
  KB_ACCESS_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_VALUE,
} from '../auth.service.js'
import { ROLES_KEY } from '../decorators/roles.decorator.js'

@Injectable()
export class JwtRolesGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ])
    if (isPublic) {
      return true
    }

    const requiredRoles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ])

    const request = context.switchToHttp().getRequest<RequestWithSession>()
    const token = extractCookieString(request, KB_ACCESS_COOKIE_NAME)
    const profile = await this.authService.resolveSessionFromToken(token)

    const isUnauthenticated = profile.role === ROLES.GUEST
    const hasInsufficientRole = Boolean(
      requiredRoles && requiredRoles.length > 0 && !requiredRoles.includes(profile.role),
    )

    if (isUnauthenticated || hasInsufficientRole) {
      if (
        isUnauthenticated &&
        extractCookieString(request, KB_HAS_REFRESH_COOKIE_NAME) === KB_HAS_REFRESH_COOKIE_VALUE
      ) {
        throw new UnauthorizedException({
          message: 'Access token expired — refresh required.',
          code: 'ACCESS_TOKEN_EXPIRED',
        })
      }

      const exposeRoleHints = !appConfig.isProduction || appConfig.isDemoMode
      throw new ForbiddenException({
        message: 'Protected resource. Issue an authorized session pass first.',
        currentRole: profile.role,
        ...(exposeRoleHints && requiredRoles && requiredRoles.length > 0 ? { requiredRoles } : {}),
      })
    }

    request.sessionProfile = profile
    return true
  }
}
