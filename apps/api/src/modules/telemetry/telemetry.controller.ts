import { Controller, Get, Inject, MessageEvent, Query, Req, Sse, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import { type PaginatedSystemEventsResponse, ROLES, type TelemetryAdminDiagnostics } from '@repo/shared-schemas'
import type { Request } from 'express'
import { EMPTY, finalize, Observable, Subject } from 'rxjs'
import { SkipTimeout } from '../../common/decorators/skip-timeout.decorator.js'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js'
import { Roles } from '../auth/decorators/roles.decorator.js'
import { JwtRolesGuard } from '../auth/guards/jwt-roles.guard.js'
import { type SystemEventsQuery, SystemEventsQuerySchema } from './dto/telemetry.dto.js'
import { TelemetryService } from './telemetry.service.js'

const SystemEventsQueryPipe = new ZodValidationPipe(SystemEventsQuerySchema)

@Controller('telemetry')
export class TelemetryController {
  constructor(
    @Inject(TelemetryService)
    private readonly telemetryService: TelemetryService,
  ) {}

  // Free-Tier DoS guard: limit SSE reconnect storms to 15 handshakes/min/IP
  // (enough for multi-page navigation & post-login full document redirects, while active
  // concurrent streams remain strictly capped at 2/IP & 50 global in TelemetryService)
  // while keeping @SkipTimeout() so long-lived streams (up to 3m TTL) stay open.
  // Explicitly hooks `res.once('close')` because reverse proxies (Render/Envoy) reuse pooled
  // keep-alive TCP sockets where `req.socket` stays open after an individual SSE response ends.
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @SkipTimeout()
  @Sse('stream')
  streamEvents(@Req() req: Request): Observable<MessageEvent> {
    const res = req.res
    if (res?.destroyed || res?.writableEnded) {
      return EMPTY
    }

    res?.setHeader('X-Accel-Buffering', 'no')
    res?.setHeader('Cache-Control', 'no-cache, no-transform')

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown'
    const disconnect$ = new Subject<void>()
    const onResponseClose = (): void => {
      disconnect$.next()
      disconnect$.complete()
    }
    res?.once('close', onResponseClose)

    try {
      return this.telemetryService.getEventStream(clientIp, disconnect$.asObservable()).pipe(
        finalize(() => {
          res?.off('close', onResponseClose)
          disconnect$.complete()
        }),
      )
    } catch (error) {
      res?.off('close', onResponseClose)
      disconnect$.complete()
      throw error
    }
  }

  @Get('stats')
  @UseGuards(JwtRolesGuard)
  @Roles(ROLES.USER, ROLES.ADMIN)
  async getStats() {
    return this.telemetryService.getMicroserviceStats()
  }

  @Get('events')
  @UseGuards(JwtRolesGuard)
  @Roles(ROLES.USER, ROLES.ADMIN)
  async getEvents(@Query(SystemEventsQueryPipe) query: SystemEventsQuery): Promise<PaginatedSystemEventsResponse> {
    return this.telemetryService.getSystemEvents(query)
  }

  // Dedicated ADMIN-only RBAC endpoint stub for operational diagnostics
  // (future home for Redis cache flush / moderation controls).
  @Get('admin-diagnostics')
  @UseGuards(JwtRolesGuard)
  @Roles(ROLES.ADMIN)
  getAdminDiagnostics(): TelemetryAdminDiagnostics {
    return this.telemetryService.getAdminDiagnostics()
  }
}
