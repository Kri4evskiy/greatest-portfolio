import { SystemCapabilitiesSchema } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import { AppController } from '../app.controller.js'
import type { TelemetryService } from '../modules/telemetry/telemetry.service.js'
import type { PrismaService } from '../prisma/prisma.service.js'
import type { RedisService } from '../redis/redis.service.js'

describe('AppController (/api/health & /api/capabilities)', () => {
  it('returns cached database state on GET /api/health without touching SQL, Redis, or telemetry', () => {
    const prisma = {
      isDatabaseConnected: vi.fn().mockReturnValue(true),
    } as unknown as PrismaService
    const telemetry = {
      checkMicroserviceConnected: vi.fn(),
    } as unknown as TelemetryService
    const redis = {
      isReady: vi.fn().mockReturnValue(true),
    } as unknown as RedisService

    const controller = new AppController(prisma, telemetry, redis)
    const result = controller.check()

    expect(result.status).toBe('ok')
    expect(result.databaseConnected).toBe(true)
    expect(typeof result.timestamp).toBe('string')
    expect(prisma.isDatabaseConnected).toHaveBeenCalledTimes(1)
    expect(telemetry.checkMicroserviceConnected).not.toHaveBeenCalled()
    expect(redis.isReady).not.toHaveBeenCalled()
  })

  it('marks GET /api/health with @SkipThrottle() and Cache-Control: no-store so probes hit the live process with 0 Redis commands', () => {
    const metadataKeys = Reflect.getMetadataKeys(AppController.prototype.check) as unknown[]
    const skipThrottleKey = metadataKeys.find(
      (key): key is string => typeof key === 'string' && key.includes('THROTTLER:SKIP'),
    )
    expect(skipThrottleKey).toBeDefined()
    expect(Reflect.getMetadata(skipThrottleKey as string, AppController.prototype.check)).toBe(true)

    const headersKey = metadataKeys.find((key): key is string => typeof key === 'string' && key.includes('__headers__'))
    expect(headersKey).toBeDefined()
    const headers = Reflect.getMetadata(headersKey as string, AppController.prototype.check) as Array<{
      name: string
      value: string
    }>
    expect(headers).toContainEqual({
      name: 'Cache-Control',
      value: 'no-store',
    })
  })

  it('marks GET /api/capabilities with X-Robots-Tag: noindex, nofollow and Cache-Control: no-store', () => {
    const metadataKeys = Reflect.getMetadataKeys(AppController.prototype.getCapabilities) as unknown[]
    const headersKey = metadataKeys.find((key): key is string => typeof key === 'string' && key.includes('__headers__'))
    expect(headersKey).toBeDefined()
    const headers = Reflect.getMetadata(headersKey as string, AppController.prototype.getCapabilities) as Array<{
      name: string
      value: string
    }>
    expect(headers).toContainEqual({
      name: 'X-Robots-Tag',
      value: 'noindex, nofollow',
    })
    expect(headers).toContainEqual({
      name: 'Cache-Control',
      value: 'no-store',
    })
  })

  it('reports telemetryMode=in-process-fallback when TCP microservice is disconnected', async () => {
    const prisma = {
      isDatabaseConnected: vi.fn().mockReturnValue(false),
    } as unknown as PrismaService
    const telemetry = {
      checkMicroserviceConnected: vi.fn().mockResolvedValue(false),
    } as unknown as TelemetryService

    const controller = new AppController(prisma, telemetry)
    const capabilities = await controller.getCapabilities()

    expect(SystemCapabilitiesSchema.parse(capabilities)).toEqual(capabilities)
    expect(capabilities.persistence).toBe('in-memory-fallback')
    expect(capabilities.rateLimiter).toBe('in-memory')
    expect(capabilities.integrations.redisCache).toBe(false)
    expect(capabilities.telemetryTcpConnected).toBe(false)
    expect(capabilities.telemetryMode).toBe('in-process-fallback')
    expect(typeof capabilities.integrations.posthogAnalytics).toBe('boolean')
  })

  it('reports telemetryMode=tcp-microservice when TCP microservice responds', async () => {
    const prisma = {
      isDatabaseConnected: vi.fn().mockReturnValue(true),
    } as unknown as PrismaService
    const telemetry = {
      checkMicroserviceConnected: vi.fn().mockResolvedValue(true),
    } as unknown as TelemetryService

    const controller = new AppController(prisma, telemetry)
    const capabilities = await controller.getCapabilities()

    expect(SystemCapabilitiesSchema.parse(capabilities)).toEqual(capabilities)
    expect(capabilities.persistence).toBe('postgresql')
    expect(capabilities.telemetryTcpConnected).toBe(true)
    expect(capabilities.telemetryMode).toBe('tcp-microservice')
  })

  it('reports rateLimiter=redis and integrations.redisCache=true when RedisService is ready', async () => {
    const prisma = {
      isDatabaseConnected: vi.fn().mockReturnValue(true),
    } as unknown as PrismaService
    const telemetry = {
      checkMicroserviceConnected: vi.fn().mockResolvedValue(false),
    } as unknown as TelemetryService
    const redis = {
      isReady: vi.fn().mockReturnValue(true),
    } as unknown as RedisService

    const controller = new AppController(prisma, telemetry, redis)
    const capabilities = await controller.getCapabilities()

    expect(SystemCapabilitiesSchema.parse(capabilities)).toEqual(capabilities)
    expect(capabilities.rateLimiter).toBe('redis')
    expect(capabilities.integrations.redisCache).toBe(true)
  })
})
