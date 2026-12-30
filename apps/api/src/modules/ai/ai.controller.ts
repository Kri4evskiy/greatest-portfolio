import { randomUUID } from 'node:crypto'
import { Body, Controller, Get, Inject, Post, Req, Res, UnauthorizedException } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import {
  AI_ERROR_CODE,
  AI_STREAM_EVENT_TYPE,
  KB_ACCESS_COOKIE_NAME,
  KB_AI_GUEST_COOKIE_MAX_AGE_MS,
  KB_AI_GUEST_COOKIE_NAME,
  KB_AI_GUEST_COOKIE_PATH,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_HAS_REFRESH_COOKIE_VALUE,
  ROLES,
  type SessionProfile,
} from '@repo/shared-schemas'
import type { Request, Response } from 'express'
import { SkipTimeout } from '../../common/decorators/skip-timeout.decorator.js'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js'
import { extractCookieString, type RequestWithSession } from '../../common/utils/express-request.util.js'
import { appConfig } from '../../config/app.config.js'
import { AuthService } from '../auth/auth.service.js'
import { AI_CHAT_ROUTE_THROTTLE, AI_CONFIG_CACHE_CONTROL, AI_SSE_RESPONSE_HEADERS } from './ai.constants.js'
import {
  type AiChatRequest,
  AiChatRequestSchema,
  type AiPublicConfigResponse,
  type AiStreamEvent,
} from './dto/ai.dto.js'
import { AiGatewayHttpException } from './exceptions/ai-gateway.exception.js'
import { AiGatewayService } from './services/ai-gateway.service.js'
import type { AiQuotaActor } from './services/ai-quota.service.js'
import { hashClientIpForAi, mintAiGuestCookie, verifyAiGuestCookie } from './utils/ai-guest-cookie.util.js'

const AiChatRequestPipe = new ZodValidationPipe(AiChatRequestSchema)

function extractClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown'
}

@Controller('ai')
export class AiController {
  constructor(
    @Inject(AiGatewayService) private readonly aiGatewayService: AiGatewayService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  /** Returns live AI Gateway capabilities, provider limits, Turnstile requirement, and quota status. */
  @Get('config')
  async getConfig(
    @Req() req: RequestWithSession,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AiPublicConfigResponse> {
    res.setHeader('Cache-Control', AI_CONFIG_CACHE_CONTROL)
    const profile = await this.resolveOptionalSession(req)
    const actor = this.resolveActor(req, profile, false)
    return this.aiGatewayService.getPublicConfig(actor, profile.role)
  }

  /**
   * Streams AI answers over SSE (`POST /api/ai/chat`). Uses `@SkipTimeout()` and attaches
   * `res.once('close')` (Envoy keep-alive safe) while minting `kb_ai_guest_id` before `flushHeaders()`.
   */
  @Post('chat')
  @SkipTimeout()
  @Throttle({ default: { limit: AI_CHAT_ROUTE_THROTTLE.limit, ttl: AI_CHAT_ROUTE_THROTTLE.ttl } })
  async streamChat(
    @Body(AiChatRequestPipe) body: AiChatRequest,
    @Req() req: RequestWithSession,
    @Res() res: Response,
  ): Promise<void> {
    const requestId = req.requestId ?? randomUUID()
    const profile = await this.resolveOptionalSession(req)
    // Attach signed HttpOnly anti-VPN cookie strictly BEFORE SSE headers are flushed.
    const actor = this.resolveActor(req, profile, profile.role === ROLES.GUEST, res)
    const rawIp = req.ip || req.socket.remoteAddress || undefined

    const abortController = new AbortController()
    const onResponseClose = (): void => {
      if (!res.writableEnded) {
        abortController.abort(new Error('Client disconnected'))
      }
    }
    res.once('close', onResponseClose)

    let headersFlushed = false
    const onPrepareHeaders = (): void => {
      if (headersFlushed || res.headersSent) {
        return
      }
      headersFlushed = true
      res.status(200)
      res.setHeader('Content-Type', AI_SSE_RESPONSE_HEADERS.contentType)
      res.setHeader('Cache-Control', AI_SSE_RESPONSE_HEADERS.cacheControl)
      res.setHeader('Connection', AI_SSE_RESPONSE_HEADERS.connection)
      res.setHeader('X-Accel-Buffering', AI_SSE_RESPONSE_HEADERS.accelBuffering)
      res.setHeader('X-Request-Id', requestId)
      res.flushHeaders()
    }

    const onEvent = (event: AiStreamEvent): void => {
      if (res.destroyed || res.writableEnded) {
        return
      }
      res.write(`data: ${JSON.stringify(event)}\n\n`)
    }

    try {
      await this.aiGatewayService.handleChatStream({
        requestId,
        body,
        actor,
        remoteIp: rawIp,
        signal: abortController.signal,
        onPrepareHeaders,
        onEvent,
      })

      if (headersFlushed && !res.destroyed && !res.writableEnded) {
        res.end()
      }
    } catch (error: unknown) {
      if (error instanceof AiGatewayHttpException && error.extra?.retryAfterSeconds !== undefined && !res.headersSent) {
        res.setHeader('Retry-After', String(error.extra.retryAfterSeconds))
      }
      if (headersFlushed) {
        if (!res.destroyed && !res.writableEnded) {
          onEvent({
            type: AI_STREAM_EVENT_TYPE.error,
            code: AI_ERROR_CODE.INTERNAL_ERROR,
            message: 'AI stream interrupted.',
          })
          res.end()
        }
        return
      }
      throw error
    } finally {
      res.off('close', onResponseClose)
    }
  }

  /**
   * Resolves the optional JWT session cookie; returns `401 ACCESS_TOKEN_EXPIRED` when
   * `kb_has_refresh=1` is present so the client can transparently call single-flight refresh.
   */
  private async resolveOptionalSession(req: Request): Promise<SessionProfile> {
    const accessToken = extractCookieString(req, KB_ACCESS_COOKIE_NAME)
    const profile = await this.authService.resolveSessionFromToken(accessToken)
    if (
      profile.role === ROLES.GUEST &&
      extractCookieString(req, KB_HAS_REFRESH_COOKIE_NAME) === KB_HAS_REFRESH_COOKIE_VALUE
    ) {
      throw new UnauthorizedException({
        code: AI_ERROR_CODE.ACCESS_TOKEN_EXPIRED,
        message: 'Access token expired — refresh required.',
      })
    }
    return profile
  }

  /**
   * Builds the HMAC-hashed quota actor from session, client IP, and `kb_ai_guest_id` cookie.
   * When `mintGuestCookie` is true for an anonymous visitor without a valid cookie, attaches
   * a fresh `HttpOnly` cookie (`Path=/api/ai`, `24h`, `0 PII`) before headers are flushed.
   */
  private resolveActor(req: Request, profile: SessionProfile, mintGuestCookie: boolean, res?: Response): AiQuotaActor {
    const ipHash = hashClientIpForAi(extractClientIp(req), appConfig.jwtSecret)
    const existingGuest = verifyAiGuestCookie(extractCookieString(req, KB_AI_GUEST_COOKIE_NAME), appConfig.jwtSecret)

    if (profile.role !== ROLES.GUEST && profile.id) {
      return {
        role: profile.role,
        userId: profile.id,
        ipHash,
        ...(existingGuest ? { cookieIdHash: existingGuest.cookieIdHash } : {}),
      }
    }

    if (existingGuest) {
      return {
        role: ROLES.GUEST,
        ipHash,
        cookieIdHash: existingGuest.cookieIdHash,
      }
    }

    if (mintGuestCookie && res) {
      const minted = mintAiGuestCookie(appConfig.jwtSecret)
      res.cookie(KB_AI_GUEST_COOKIE_NAME, minted.cookieValue, this.buildGuestCookieOptions())
      return {
        role: ROLES.GUEST,
        ipHash,
        cookieIdHash: minted.cookieIdHash,
      }
    }

    return {
      role: ROLES.GUEST,
      ipHash,
    }
  }

  private buildGuestCookieOptions() {
    return {
      httpOnly: true,
      secure: appConfig.isProduction && !appConfig.isDemoMode,
      sameSite: 'lax' as const,
      path: KB_AI_GUEST_COOKIE_PATH,
      maxAge: KB_AI_GUEST_COOKIE_MAX_AGE_MS,
    }
  }
}
