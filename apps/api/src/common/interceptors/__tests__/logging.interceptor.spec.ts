import { BadRequestException, type CallHandler, type ExecutionContext, Logger } from '@nestjs/common'
import { firstValueFrom, of, throwError } from 'rxjs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LoggingInterceptor } from '../logging.interceptor.js'

function createHttpContext(url: string, requestId?: string, statusCode = 200): ExecutionContext {
  const req = {
    method: 'GET',
    originalUrl: url,
    requestId,
  }
  const res = { statusCode }

  return {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as unknown as ExecutionContext
}

describe('LoggingInterceptor (SSE heartbeat filtering & 4xx/5xx error logging)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('logs normal HTTP completions with correlation ID and suppresses SSE stream emissions', async () => {
    const debugSpy = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined)
    const interceptor = new LoggingInterceptor()
    const next: CallHandler = { handle: () => of({ ok: true }) }

    await firstValueFrom(interceptor.intercept(createHttpContext('/api/capabilities', 'req-123456'), next))
    expect(debugSpy).toHaveBeenCalledTimes(1)
    expect(debugSpy.mock.calls[0]?.[0]).toContain('/api/capabilities 200')
    expect(debugSpy.mock.calls[0]?.[0]).toContain('[reqId:req-123456]')

    debugSpy.mockClear()

    // SSE telemetry stream emissions (15s heartbeats) produce zero debug log noise
    await firstValueFrom(interceptor.intercept(createHttpContext('/api/telemetry/stream', 'req-sse-1'), next))
    expect(debugSpy).not.toHaveBeenCalled()
  })

  it('logs 4xx and 5xx HTTP errors via warn/error handlers', async () => {
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined)
    const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
    const interceptor = new LoggingInterceptor()

    await expect(
      firstValueFrom(
        interceptor.intercept(createHttpContext('/api/knowledge/unknown', 'req-400'), {
          handle: () => throwError(() => new BadRequestException('Invalid')),
        }),
      ),
    ).rejects.toThrow(BadRequestException)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain('400')
    expect(warnSpy.mock.calls[0]?.[0]).toContain('[reqId:req-400]')

    await expect(
      firstValueFrom(
        interceptor.intercept(createHttpContext('/api/health/boom', 'req-500'), {
          handle: () => throwError(() => new Error('Unexpected crash')),
        }),
      ),
    ).rejects.toThrow('Unexpected crash')
    expect(errorSpy).toHaveBeenCalledTimes(1)
    expect(errorSpy.mock.calls[0]?.[0]).toContain('500')
    expect(errorSpy.mock.calls[0]?.[0]).toContain('[reqId:req-500]')
  })
})
