import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { ROLES } from '@repo/shared-schemas'
import type { Request, Response } from 'express'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js'
import { extractCookieString, type RequestWithSession } from '../../common/utils/express-request.util.js'
import { appConfig } from '../../config/app.config.js'
import {
  AuthService,
  KB_ACCESS_COOKIE_MAX_AGE_MS,
  KB_ACCESS_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_VALUE,
  KB_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_PATH,
} from './auth.service.js'
import { Roles } from './decorators/roles.decorator.js'
import {
  type AuthActionMessageResponse,
  type ForgotPasswordInput,
  ForgotPasswordSchema,
  type LoginInput,
  LoginSchema,
  type RegisterInput,
  RegisterSchema,
  type ResendVerificationInput,
  ResendVerificationSchema,
  type ResetPasswordInput,
  ResetPasswordSchema,
  type SessionProfile,
  type VerifyEmailInput,
  VerifyEmailSchema,
} from './dto/auth.dto.js'
import { JwtRolesGuard } from './guards/jwt-roles.guard.js'

const RegisterPipe = new ZodValidationPipe(RegisterSchema)
const LoginPipe = new ZodValidationPipe(LoginSchema)
const VerifyEmailPipe = new ZodValidationPipe(VerifyEmailSchema)
const ResendVerificationPipe = new ZodValidationPipe(ResendVerificationSchema)
const ForgotPasswordPipe = new ZodValidationPipe(ForgotPasswordSchema)
const ResetPasswordPipe = new ZodValidationPipe(ResetPasswordSchema)

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  private isSecureCookieEnabled(): boolean {
    return appConfig.isProduction && !appConfig.isDemoMode
  }

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string, sessionMaxAgeMs: number): void {
    const secure = this.isSecureCookieEnabled()

    res.cookie(KB_ACCESS_COOKIE_NAME, accessToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: Math.min(KB_ACCESS_COOKIE_MAX_AGE_MS, sessionMaxAgeMs),
    })

    res.cookie(KB_REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: KB_REFRESH_COOKIE_PATH,
      maxAge: sessionMaxAgeMs,
    })

    res.cookie(KB_HAS_REFRESH_COOKIE_NAME, KB_HAS_REFRESH_COOKIE_VALUE, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: sessionMaxAgeMs,
    })
  }

  private clearAuthCookies(res: Response): void {
    const secure = this.isSecureCookieEnabled()

    res.clearCookie(KB_ACCESS_COOKIE_NAME, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
    })

    res.clearCookie(KB_REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: KB_REFRESH_COOKIE_PATH,
    })

    res.clearCookie(KB_HAS_REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
    })
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('register')
  @HttpCode(HttpStatus.OK)
  async register(@Body(RegisterPipe) body: RegisterInput): Promise<AuthActionMessageResponse> {
    return this.authService.register(body)
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(
    @Body(VerifyEmailPipe) body: VerifyEmailInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionProfile> {
    const userAgent = req.headers['user-agent']
    const { profile, accessToken, refreshToken, sessionMaxAgeMs } = await this.authService.verifyEmail(body, userAgent)
    this.setAuthCookies(res, accessToken, refreshToken, sessionMaxAgeMs)
    return profile
  }

  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  async resendVerification(
    @Body(ResendVerificationPipe) body: ResendVerificationInput,
  ): Promise<AuthActionMessageResponse> {
    return this.authService.resendVerification(body)
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(LoginPipe) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionProfile> {
    const userAgent = req.headers['user-agent']
    const { profile, accessToken, refreshToken, sessionMaxAgeMs } = await this.authService.login(body, userAgent)
    this.setAuthCookies(res, accessToken, refreshToken, sessionMaxAgeMs)
    return profile
  }

  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body(ForgotPasswordPipe) body: ForgotPasswordInput): Promise<AuthActionMessageResponse> {
    return this.authService.forgotPassword(body)
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(
    @Body(ResetPasswordPipe) body: ResetPasswordInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthActionMessageResponse> {
    const response = await this.authService.resetPassword(body)
    this.clearAuthCookies(res)
    return response
  }

  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<SessionProfile> {
    const refreshToken = extractCookieString(req, KB_REFRESH_COOKIE_NAME)

    try {
      const {
        profile,
        accessToken,
        refreshToken: nextRefreshToken,
        sessionMaxAgeMs,
      } = await this.authService.refreshSession(refreshToken)

      this.setAuthCookies(res, accessToken, nextRefreshToken, sessionMaxAgeMs)
      return profile
    } catch (error: unknown) {
      this.clearAuthCookies(res)
      throw error
    }
  }

  @Get('me')
  async getMe(@Req() req: Request): Promise<SessionProfile> {
    const token = extractCookieString(req, KB_ACCESS_COOKIE_NAME)
    const profile = await this.authService.getCurrentSessionProfile(token)

    // When the short-lived 15m access token expired but the 7d refresh session marker is still present,
    // signal 401 so the client apiClient single-flight interceptor silently calls POST /api/auth/refresh.
    if (
      profile.role === ROLES.GUEST &&
      extractCookieString(req, KB_HAS_REFRESH_COOKIE_NAME) === KB_HAS_REFRESH_COOKIE_VALUE
    ) {
      throw new UnauthorizedException('Access token expired — refresh required')
    }

    return profile
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<SessionProfile> {
    const accessToken = extractCookieString(req, KB_ACCESS_COOKIE_NAME)
    const refreshToken = extractCookieString(req, KB_REFRESH_COOKIE_NAME)
    const { sessionId, userId } = this.authService.extractSessionContextFromTokens(accessToken, refreshToken)

    await this.authService.revokeSession(sessionId, userId)
    this.clearAuthCookies(res)
    return this.authService.getGuestProfile()
  }

  @UseGuards(JwtRolesGuard)
  @Roles(ROLES.USER, ROLES.ADMIN)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  async logoutAll(
    @Req() req: RequestWithSession,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthActionMessageResponse> {
    const userId = req.sessionProfile?.id
    if (!userId) {
      throw new UnauthorizedException('Active user session required')
    }

    await this.authService.revokeAllUserSessions(userId)
    this.clearAuthCookies(res)
    return {
      ok: true,
      message: 'All active sessions have been revoked.',
    }
  }
}
