import { SystemCapabilitiesSchema } from '@repo/shared-schemas'
import { describe, expect, it, vi } from 'vitest'
import { AppController } from '../app.controller.js'
import type { TelemetryService } from '../modules/telemetry/telemetry.service.js'
import type { PrismaService } from '../prisma/prisma.service.js'

describe('AppController (/api/health & /api/capabilities)', () => {
  it('returns cached database state on GET /api/health without touching SQL or telemetry', () => {
    const prisma = {
      isDatabaseConnected: vi.fn().mockReturnValue(true),
    } as unknown as PrismaService
    const telemetry = {
      checkMicroserviceConnected: vi.fn(),
    } as unknown as TelemetryService

    const controller = new AppController(prisma, telemetry)
    const result = controller.check()

    expect(result.status).toBe('ok')
    expect(result.databaseConnected).toBe(true)
    expect(typeof result.timestamp).toBe('string')
    expect(prisma.isDatabaseConnected).toHaveBeenCalledTimes(1)
    expect(telemetry.checkMicroserviceConnected).not.toHaveBeenCalled()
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
})
