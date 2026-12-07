import type { NextFunction, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import type { RequestWithCorrelationId } from '../../utils/request-id.util.js'
import { CsrfOriginMiddleware } from '../csrf-origin.middleware.js'

function createMockResponse() {
  const json = vi.fn()
  const status = vi.fn().mockReturnValue({ json })
  return {
    res: { status } as unknown as Response,
    status,
    json,
  }
}

describe('CsrfOriginMiddleware (Content-Type, Origin/Sec-Fetch-Site & error metadata)', () => {
  it('blocks non-JSON Content-Type on mutating requests even when Content-Length is 0 and returns requestId + path', () => {
    const middleware = new CsrfOriginMiddleware()
    const next = vi.fn()
    const { res, status, json } = createMockResponse()

    const req = {
      method: 'POST',
      originalUrl: '/api/auth/logout',
      requestId: 'req-csrf-415',
      headers: {
        'content-length': '0',
        'content-type': 'text/plain',
      },
    } as unknown as RequestWithCorrelationId

    middleware.use(req, res, next as unknown as NextFunction)

    expect(next).not.toHaveBeenCalled()
    expect(status).toHaveBeenCalledWith(415)
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 415,
        path: '/api/auth/logout',
        requestId: 'req-csrf-415',
      }),
    )
  })

  it('allows empty-body mutations without Content-Type (e.g. cookie-based logout/refresh) and valid JSON requests', () => {
    const middleware = new CsrfOriginMiddleware()
    const emptyNext = vi.fn()
    const jsonNext = vi.fn()
    const { res } = createMockResponse()

    middleware.use(
      {
        method: 'POST',
        originalUrl: '/api/auth/logout',
        headers: {},
      } as unknown as RequestWithCorrelationId,
      res,
      emptyNext as unknown as NextFunction,
    )
    expect(emptyNext).toHaveBeenCalledTimes(1)

    middleware.use(
      {
        method: 'POST',
        originalUrl: '/api/auth/login',
        headers: {
          'content-type': 'application/json',
          'sec-fetch-site': 'same-origin',
        },
      } as unknown as RequestWithCorrelationId,
      res,
      jsonNext as unknown as NextFunction,
    )
    expect(jsonNext).toHaveBeenCalledTimes(1)
  })

  it('blocks disallowed Origin / cross-site Sec-Fetch-Site and includes requestId + path in 403 body', () => {
    const middleware = new CsrfOriginMiddleware()
    const next = vi.fn()
    const { res, status, json } = createMockResponse()

    const req = {
      method: 'DELETE',
      originalUrl: '/api/auth/sessions/123',
      requestId: 'req-csrf-403',
      headers: {
        origin: 'https://attacker.example',
        'sec-fetch-site': 'cross-site',
      },
    } as unknown as RequestWithCorrelationId

    middleware.use(req, res, next as unknown as NextFunction)

    expect(next).not.toHaveBeenCalled()
    expect(status).toHaveBeenCalledWith(403)
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        path: '/api/auth/sessions/123',
        requestId: 'req-csrf-403',
      }),
    )
  })
})
