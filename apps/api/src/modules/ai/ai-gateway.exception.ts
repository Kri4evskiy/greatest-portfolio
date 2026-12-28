import { HttpException, type HttpStatus } from '@nestjs/common'
import type { AiErrorCode } from '@repo/shared-schemas'

export interface AiGatewayHttpExceptionExtra {
  retryAfterSeconds?: number | undefined
  quotaLimit?: number | undefined
}

/**
 * Structured pre-stream HTTP error thrown by `AiGatewayService` before SSE headers are flushed.
 * Caught by `AiController` to attach `Retry-After` headers on `429` responses.
 */
export class AiGatewayHttpException extends HttpException {
  constructor(
    status: HttpStatus,
    readonly code: AiErrorCode,
    message: string,
    readonly extra?: AiGatewayHttpExceptionExtra | undefined,
  ) {
    super(
      {
        code,
        message,
        ...(extra?.retryAfterSeconds !== undefined ? { retryAfterSeconds: extra.retryAfterSeconds } : {}),
        ...(extra?.quotaLimit !== undefined ? { quotaLimit: extra.quotaLimit } : {}),
      },
      status,
    )
  }
}
