import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common'
import { SERVER_ANALYTICS_EVENTS } from '@repo/shared-schemas'
import * as Sentry from '@sentry/nestjs'
import type { Response } from 'express'
import { appConfig } from '../../config/app.config.js'
import type { RequestWithSession } from '../utils/express-request.util.js'
import { sanitizeLogValue } from '../utils/log-sanitizer.util.js'

export interface RateLimitEventReporter {
  captureAnonymous(event: typeof SERVER_ANALYTICS_EVENTS.rateLimitTriggered, properties?: Record<string, unknown>): void
}

interface HttpExceptionLike {
  getStatus(): number
  getResponse(): string | object
}

/**
 * Dual-package-safe HttpException guard: third-party CJS NestJS packages (e.g. `@nestjs/throttler`)
 * may construct `ThrottlerException` against a CJS `@nestjs/common` prototype while our native ESM
 * filter checks `instanceof` against the ESM `HttpException` class.
 */
function isHttpExceptionLike(exception: unknown): exception is HttpExceptionLike {
  if (exception instanceof HttpException) {
    return true
  }
  if (typeof exception !== 'object' || exception === null) {
    return false
  }
  const candidate = exception as Record<string, unknown>
  return typeof candidate.getStatus === 'function' && typeof candidate.getResponse === 'function'
}

@Catch()
export class SentryExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(SentryExceptionFilter.name)

  constructor(private readonly rateLimitReporter?: RateLimitEventReporter) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp()
    const response = ctx.getResponse<Response>()
    const request = ctx.getRequest<RequestWithSession>()
    const requestId = request.requestId
    const safeUrl = sanitizeLogValue(request.url)

    const isHttp = isHttpExceptionLike(exception)
    const status = isHttp ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR

    const exceptionResponse = isHttp ? exception.getResponse() : { message: 'Internal server error' }

    if (status === HttpStatus.TOO_MANY_REQUESTS) {
      this.rateLimitReporter?.captureAnonymous(SERVER_ANALYTICS_EVENTS.rateLimitTriggered, {
        method: request.method,
        path: safeUrl,
      })
    }

    // Capture strictly 5xx server failures so 4xx client/bot noise (400/401/403/404/429) never burns Sentry free quota.
    if (status >= 500) {
      this.logger.error(
        `[5xx Exception] ${request.method} ${safeUrl} [reqId:${requestId ?? 'n/a'}] (Sentry: ${appConfig.sentryEnabled ? 'active' : 'noop'})`,
        exception instanceof Error ? exception.stack : String(exception),
      )

      Sentry.withScope((scope) => {
        scope.setTag('requestId', requestId ?? 'n/a')
        scope.setTag('http.status_code', String(status))
        scope.setExtra('path', safeUrl)
        scope.setExtra('method', request.method)

        if (request.sessionProfile?.id) {
          scope.setUser({
            id: request.sessionProfile.id,
            ...(request.sessionProfile.displayName ? { username: request.sessionProfile.displayName } : {}),
          })
          scope.setTag('role', request.sessionProfile.role)
        }

        Sentry.captureException(exception)
      })
    }

    // Guard against ERR_HTTP_HEADERS_SENT crashes: when an error occurs mid-stream
    // (e.g. client disconnects during an active SSE /api/telemetry/stream response),
    // HTTP headers have already been flushed and attempting to write a JSON error body
    // would throw an uncaught Node.js error and terminate the worker process.
    if (response.headersSent) {
      return
    }

    response.status(status).json({
      statusCode: status,
      path: safeUrl,
      ...(requestId ? { requestId } : {}),
      timestamp: new Date().toISOString(),
      ...(typeof exceptionResponse === 'string'
        ? { message: exceptionResponse }
        : (exceptionResponse as Record<string, unknown>)),
    })
  }
}
