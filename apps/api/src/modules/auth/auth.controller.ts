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
import { normalizeUserAgent } from '../../common/utils/log-sanitizer.util.js'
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

  private buildCookieOptions(path: string, maxAge?: number | undefined) {
    return {
      httpOnly: true,
      secure: appConfig.isProduction && !appConfig.isDemoMode,
      sameSite: 'lax' as const,
      path,
      ...(maxAge !== undefined ? { maxAge } : {}),
    }
  }

  private setAuthCookies(res: Response, accessToken: string, refreshToken: string, sessionMaxAgeMs: number): void {
    res.setHeader('Cache-Control', 'no-store, private')
    res.cookie(
      KB_ACCESS_COOKIE_NAME,
      accessToken,
      this.buildCookieOptions('/', Math.min(KB_ACCESS_COOKIE_MAX_AGE_MS, sessionMaxAgeMs)),
    )
    res.cookie(KB_REFRESH_COOKIE_NAME, refreshToken, this.buildCookieOptions(KB_REFRESH_COOKIE_PATH, sessionMaxAgeMs))
    res.cookie(KB_HAS_REFRESH_COOKIE_NAME, KB_HAS_REFRESH_COOKIE_VALUE, this.buildCookieOptions('/', sessionMaxAgeMs))
  }

  private clearAuthCookies(res: Response): void {
    res.setHeader('Cache-Control', 'no-store, private')
    res.clearCookie(KB_ACCESS_COOKIE_NAME, this.buildCookieOptions('/'))
    res.clearCookie(KB_REFRESH_COOKIE_NAME, this.buildCookieOptions(KB_REFRESH_COOKIE_PATH))
    res.clearCookie(KB_HAS_REFRESH_COOKIE_NAME, this.buildCookieOptions('/'))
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
    const userAgent = normalizeUserAgent(req.headers['user-agent'])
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
    const userAgent = normalizeUserAgent(req.headers['user-agent'])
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
  async getMe(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<SessionProfile> {
    res.setHeader('Cache-Control', 'no-store, private')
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
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const accessToken = extractCookieString(req, KB_ACCESS_COOKIE_NAME)
    const refreshToken = extractCookieString(req, KB_REFRESH_COOKIE_NAME)

    await this.authService.logout(accessToken, refreshToken)
    this.clearAuthCookies(res)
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
