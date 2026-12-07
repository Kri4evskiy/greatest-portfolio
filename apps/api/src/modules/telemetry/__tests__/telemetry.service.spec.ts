import { HttpException, ServiceUnavailableException } from '@nestjs/common'
import type { ClientProxy } from '@nestjs/microservices'
import { of, Subject, throwError } from 'rxjs'
import { describe, expect, it, vi } from 'vitest'
import { PrismaService } from '../../../prisma/prisma.service.js'
import type { RedisService } from '../../../redis/redis.service.js'
import { MAX_SSE_STREAMS_PER_IP, TelemetryService } from '../telemetry.service.js'

describe('TelemetryService (SSE capacity limits, async emit safety & monotonic counter)', () => {
  it('handles async ClientProxy.emit errors gracefully and tracks monotonic local event count', async () => {
    const mockClient = {
      emit: vi.fn(() => throwError(() => new Error('ECONNREFUSED'))),
      send: vi.fn(() => throwError(() => new Error('ECONNREFUSED'))),
      close: vi.fn(async () => undefined),
    } as unknown as ClientProxy

    const prisma = new PrismaService()
    const service = new TelemetryService(mockClient, prisma)

    for (let i = 0; i < 30; i += 1) {
      await service.publishEvent({
        type: 'ARTICLE_VIEWED',
        message: `Event ${i}`,
      })
    }

    const stats = await service.getMicroserviceStats()
    expect(stats.microserviceConnected).toBe(false)
    // Monotonic counter keeps counting past recentEvents ring-buffer cap (25)
    expect(stats.totalEventsProcessed).toBe(30)
    expect(stats.recentEvents).toHaveLength(5)

    await service.onModuleDestroy()
  })

  it('enforces per-IP SSE connection cap and releases slots on unsubscribe', async () => {
    const mockClient = {
      emit: vi.fn(() => throwError(() => new Error('offline'))),
      send: vi.fn(() => throwError(() => new Error('offline'))),
      close: vi.fn(async () => undefined),
    } as unknown as ClientProxy

    const prisma = new PrismaService()
    const service = new TelemetryService(mockClient, prisma)

    const subs = []
    for (let i = 0; i < MAX_SSE_STREAMS_PER_IP; i += 1) {
      subs.push(service.getEventStream('203.0.113.10').subscribe())
    }

    expect(() => service.getEventStream('203.0.113.10')).toThrow(HttpException)
    expect(service.getAdminDiagnostics().activeSseStreams).toBe(MAX_SSE_STREAMS_PER_IP)

    // Unsubscribing releases the slot so a new connection from the same IP succeeds
    subs[0]?.unsubscribe()
    expect(service.getAdminDiagnostics().activeSseStreams).toBe(MAX_SSE_STREAMS_PER_IP - 1)

    const reconnected = service.getEventStream('203.0.113.10').subscribe()
    expect(service.getAdminDiagnostics().activeSseStreams).toBe(MAX_SSE_STREAMS_PER_IP)

    // Different IP still succeeds under global cap
    const otherIp = service.getEventStream('203.0.113.11').subscribe()
    expect(service.getAdminDiagnostics().activeSseStreams).toBe(MAX_SSE_STREAMS_PER_IP + 1)

    for (const sub of [...subs, reconnected, otherIp]) {
      sub.unsubscribe()
    }
    expect(service.getAdminDiagnostics().activeSseStreams).toBe(0)
    expect(ServiceUnavailableException).toBeDefined()

    await service.onModuleDestroy()
  })

  it('releases SSE slots immediately on response close signal (including pre-subscribe aborts)', async () => {
    const mockClient = {
      emit: vi.fn(() => throwError(() => new Error('offline'))),
      send: vi.fn(() => throwError(() => new Error('offline'))),
      close: vi.fn(async () => undefined),
    } as unknown as ClientProxy

    const prisma = new PrismaService()
    const service = new TelemetryService(mockClient, prisma)

    // 1. Active stream completes & releases slot immediately when response close fires
    const activeDisconnect$ = new Subject<void>()
    let completed = false
    const sub = service.getEventStream('198.51.100.1', activeDisconnect$.asObservable()).subscribe({
      complete: () => {
        completed = true
      },
    })
    expect(service.getAdminDiagnostics().activeSseStreams).toBe(1)

    activeDisconnect$.next()
    activeDisconnect$.complete()
    expect(completed).toBe(true)
    expect(service.getAdminDiagnostics().activeSseStreams).toBe(0)
    sub.unsubscribe()

    // 2. Client aborting BEFORE Observable subscription still releases slot without leaking
    const abortedDisconnect$ = new Subject<void>()
    service.getEventStream('198.51.100.2', abortedDisconnect$.asObservable())
    expect(service.getAdminDiagnostics().activeSseStreams).toBe(1)

    abortedDisconnect$.next()
    abortedDisconnect$.complete()
    expect(service.getAdminDiagnostics().activeSseStreams).toBe(0)

    await service.onModuleDestroy()
  })

  it('skips DB logSystemEvent persistence when publishEvent is called with { persistToDb: false }', async () => {
    const mockClient = {
      emit: vi.fn(() => throwError(() => new Error('offline'))),
      send: vi.fn(() => throwError(() => new Error('offline'))),
      close: vi.fn(async () => undefined),
    } as unknown as ClientProxy

    const prisma = new PrismaService()
    const logSpy = vi.spyOn(prisma, 'logSystemEvent')
    const service = new TelemetryService(mockClient, prisma)

    await service.publishEvent(
      {
        type: 'ARTICLE_VIEWED',
        message: 'Reader opened article',
        slug: 'adr-full-stack-catalog',
      },
      { persistToDb: false },
    )

    expect(logSpy).not.toHaveBeenCalled()
    expect(service.getAdminDiagnostics().totalEventsProcessed).toBe(1)

    await service.onModuleDestroy()
  })

  it('coalesces concurrent stats calls, uses cached checkMicroserviceConnected, and opens circuit breaker after 3 failures', async () => {
    const sendMock = vi.fn(() =>
      of({
        totalEventsProcessed: 12,
        recentEvents: [],
      }),
    )
    const emitMock = vi.fn(() => of(undefined))
    const mockClient = {
      emit: emitMock,
      send: sendMock,
      close: vi.fn(async () => undefined),
    } as unknown as ClientProxy

    const redis = {
      isReady: vi.fn().mockReturnValue(true),
      getJson: vi.fn().mockResolvedValueOnce(null).mockResolvedValue({
        totalEventsProcessed: 12,
        recentEvents: [],
        microserviceConnected: true,
      }),
      setJsonWithJitter: vi.fn().mockResolvedValue(true),
      del: vi.fn().mockResolvedValue(true),
    } as unknown as RedisService

    const prisma = new PrismaService()
    const service = new TelemetryService(mockClient, prisma, redis, 'tcp-secret-token')

    // Concurrent calls coalesce into a single TCP RPC and send authToken
    const [first, second] = await Promise.all([service.getMicroserviceStats(), service.getMicroserviceStats()])
    expect(first.microserviceConnected).toBe(true)
    expect(second.totalEventsProcessed).toBe(12)
    expect(sendMock).toHaveBeenCalledTimes(1)
    expect(sendMock).toHaveBeenCalledWith('telemetry.stats', { authToken: 'tcp-secret-token' })

    // Health check reuses cached stats (no extra TCP call)
    await expect(service.checkMicroserviceConnected()).resolves.toBe(true)
    expect(sendMock).toHaveBeenCalledTimes(1)

    // publishEvent envelopes event payload when authToken is configured
    await service.publishEvent({ type: 'ARTICLE_VIEWED', message: 'Hello' }, { persistToDb: false })
    expect(emitMock).toHaveBeenCalledWith(
      'telemetry.event',
      expect.objectContaining({
        authToken: 'tcp-secret-token',
        event: expect.objectContaining({ type: 'ARTICLE_VIEWED', message: 'Hello' }),
      }),
    )

    // After 3 consecutive TCP failures, circuit breaker short-circuits the 4th attempt
    const failingSend = vi.fn(() => throwError(() => new Error('ECONNREFUSED')))
    const breakerClient = {
      emit: emitMock,
      send: failingSend,
      close: vi.fn(async () => undefined),
    } as unknown as ClientProxy
    const breakerService = new TelemetryService(breakerClient, prisma)

    await breakerService.getMicroserviceStats({ bypassCache: true })
    await breakerService.getMicroserviceStats({ bypassCache: true })
    await breakerService.getMicroserviceStats({ bypassCache: true })
    await breakerService.getMicroserviceStats({ bypassCache: true })
    expect(failingSend).toHaveBeenCalledTimes(3)

    await service.onModuleDestroy()
    await breakerService.onModuleDestroy()
  })
})
