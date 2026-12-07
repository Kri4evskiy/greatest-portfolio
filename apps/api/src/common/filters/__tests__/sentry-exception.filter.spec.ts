import {
  type ArgumentsHost,
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { captureExceptionMock, withScopeMock, setTagMock, setExtraMock, setUserMock } = vi.hoisted(() => {
  const setTag = vi.fn()
  const setExtra = vi.fn()
  const setUser = vi.fn()
  const captureException = vi.fn(() => '')
  const withScope = vi.fn(
    (callback: (scope: { setTag: typeof setTag; setExtra: typeof setExtra; setUser: typeof setUser }) => unknown) =>
      callback({ setTag, setExtra, setUser }),
  )
  return {
    captureExceptionMock: captureException,
    withScopeMock: withScope,
    setTagMock: setTag,
    setExtraMock: setExtra,
    setUserMock: setUser,
  }
})

vi.mock('@sentry/nestjs', () => ({
  captureException: captureExceptionMock,
  withScope: withScopeMock,
}))

import { SentryExceptionFilter } from '../sentry-exception.filter.js'

function createMockHost(options: {
  url?: string
  method?: string
  requestId?: string
  headersSent?: boolean
  sessionProfile?: {
    id: string
    displayName: string
    role: 'GUEST' | 'USER' | 'ADMIN'
    expiresAt: string
  }
}) {
  const statusFn = vi.fn().mockReturnThis()
  const jsonFn = vi.fn()
  const response = {
    headersSent: options.headersSent ?? false,
    status: statusFn,
    json: jsonFn,
  }
  const request = {
    url: options.url ?? '/api/test',
    method: options.method ?? 'GET',
    requestId: options.requestId,
    sessionProfile: options.sessionProfile,
  }
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost

  return { host, response, statusFn, jsonFn }
}

describe('SentryExceptionFilter (5xx-only quota guard & SSE safety)', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('does NOT report 4xx client errors (400/403) to Sentry while still returning normalized JSON', () => {
    const filter = new SentryExceptionFilter()

    const { host: host400, statusFn: status400 } = createMockHost({ requestId: 'req-400' })
    filter.catch(new BadRequestException('Invalid payload'), host400)
    expect(status400).toHaveBeenCalledWith(400)

    const { host: host403, statusFn: status403 } = createMockHost({ requestId: 'req-403' })
    filter.catch(new ForbiddenException('Forbidden'), host403)
    expect(status403).toHaveBeenCalledWith(403)

    expect(captureExceptionMock).not.toHaveBeenCalled()
    expect(withScopeMock).not.toHaveBeenCalled()
  })

  it('reports 5xx exceptions to Sentry with requestId and authenticated sessionProfile tags', () => {
    const filter = new SentryExceptionFilter()
    const error = new InternalServerErrorException('Database timeout')
    const { host, statusFn, jsonFn } = createMockHost({
      url: '/api/knowledge/metrics',
      method: 'GET',
      requestId: 'req-500-abc',
      sessionProfile: {
        id: '550e8400-e29b-41d4-a716-446655440000',
        displayName: 'Stanislav Krychevskyi',
        role: 'ADMIN',
        expiresAt: '2026-12-03T00:00:00.000Z',
      },
    })

    filter.catch(error, host)

    expect(captureExceptionMock).toHaveBeenCalledWith(error)
    expect(setTagMock).toHaveBeenCalledWith('requestId', 'req-500-abc')
    expect(setTagMock).toHaveBeenCalledWith('http.status_code', '500')
    expect(setTagMock).toHaveBeenCalledWith('role', 'ADMIN')
    expect(setUserMock).toHaveBeenCalledWith({
      id: '550e8400-e29b-41d4-a716-446655440000',
      username: 'Stanislav Krychevskyi',
    })
    expect(setExtraMock).toHaveBeenCalledWith('path', '/api/knowledge/metrics')
    expect(statusFn).toHaveBeenCalledWith(500)
    expect(jsonFn).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        requestId: 'req-500-abc',
      }),
    )
  })

  it('captures 5xx but skips writing response body when response.headersSent is true (SSE guard)', () => {
    const filter = new SentryExceptionFilter()
    const { host, statusFn, jsonFn } = createMockHost({
      url: '/api/telemetry/stream',
      headersSent: true,
      requestId: 'req-sse-drop',
    })

    filter.catch(new Error('Stream write after close'), host)

    expect(captureExceptionMock).toHaveBeenCalledTimes(1)
    expect(statusFn).not.toHaveBeenCalled()
    expect(jsonFn).not.toHaveBeenCalled()
  })

  it('recognizes CJS/ESM dual-package ThrottlerException (429) without turning it into a 500 or sending to Sentry', () => {
    const captureAnonymous = vi.fn()
    const filter = new SentryExceptionFilter({ captureAnonymous })
    const { host, statusFn, jsonFn } = createMockHost({
      url: '/api/telemetry/stream',
      method: 'GET',
      requestId: 'req-429-dual',
    })

    // Simulate a CJS ThrottlerException that does not share prototype with ESM HttpException
    const foreignThrottlerError = Object.assign(new Error('ThrottlerException: Too Many Requests'), {
      getStatus: () => 429,
      getResponse: () => 'ThrottlerException: Too Many Requests',
    })

    filter.catch(foreignThrottlerError, host)

    expect(statusFn).toHaveBeenCalledWith(429)
    expect(jsonFn).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 429,
        requestId: 'req-429-dual',
        message: 'ThrottlerException: Too Many Requests',
      }),
    )
    expect(captureExceptionMock).not.toHaveBeenCalled()
    expect(captureAnonymous).toHaveBeenCalledWith('rate_limit_triggered', {
      method: 'GET',
      path: '/api/telemetry/stream',
    })
  })
})
