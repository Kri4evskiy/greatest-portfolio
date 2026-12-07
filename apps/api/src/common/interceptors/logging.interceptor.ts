import {
  type CallHandler,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common'
import type { Response } from 'express'
import { type Observable, tap } from 'rxjs'
import { sanitizeLogValue } from '../utils/log-sanitizer.util.js'
import type { RequestWithCorrelationId } from '../utils/request-id.util.js'

function resolveErrorStatus(error: unknown, responseStatusCode: number): number {
  if (error instanceof HttpException) {
    return error.getStatus()
  }
  return responseStatusCode >= 400 ? responseStatusCode : HttpStatus.INTERNAL_SERVER_ERROR
}

/**
 * Cross-cutting interceptor that logs HTTP completion latency/status (including 4xx/5xx errors)
 * while skipping per-emission noise on long-lived SSE telemetry streams.
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoggingInterceptor.name)

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle()
    }

    const http = context.switchToHttp()
    const request = http.getRequest<RequestWithCorrelationId>()
    const response = http.getResponse<Response>()
    const isSseStream = request.originalUrl.includes('/telemetry/stream')
    const startedAt = Date.now()
    const reqTag = request.requestId ? ` [reqId:${sanitizeLogValue(request.requestId, 64)}]` : ''
    const safeUrl = sanitizeLogValue(request.originalUrl)

    return next.handle().pipe(
      tap({
        next: () => {
          if (isSseStream) {
            return
          }
          const durationMs = Date.now() - startedAt
          this.logger.debug(`${request.method} ${safeUrl} ${response.statusCode} (${durationMs}ms)${reqTag}`)
        },
        error: (error: unknown) => {
          const durationMs = Date.now() - startedAt
          const status = resolveErrorStatus(error, response.statusCode)
          const message = `${request.method} ${safeUrl} ${status} (${durationMs}ms)${reqTag}`
          if (status >= 500) {
            this.logger.error(message)
          } else {
            this.logger.warn(message)
          }
        },
      }),
    )
  }
}
