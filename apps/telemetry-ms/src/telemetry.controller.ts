import { createHash, timingSafeEqual } from 'node:crypto'
import { Controller, Inject, Logger, Optional, UnauthorizedException } from '@nestjs/common'
import { EventPattern, MessagePattern, Payload } from '@nestjs/microservices'
import { TelemetryEvent, TelemetryEventSchema } from '@repo/shared-schemas'
import { loadTelemetryMsConfig } from './config/telemetry-ms.config.js'
import { sanitizeTelemetryLog } from './utils/log-sanitizer.util.js'

export const TELEMETRY_MS_AUTH_TOKEN = 'TELEMETRY_MS_AUTH_TOKEN'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function sha256Buffer(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest()
}

function tokensMatchConstantTime(candidate: unknown, expected: string): boolean {
  if (typeof candidate !== 'string' || candidate.length === 0) {
    return false
  }
  return timingSafeEqual(sha256Buffer(candidate), sha256Buffer(expected))
}

@Controller()
export class TelemetryMicroserviceController {
  private readonly logger = new Logger(TelemetryMicroserviceController.name)
  private readonly authToken: string | undefined
  private totalEventsProcessed = 0
  private readonly recentEvents: TelemetryEvent[] = []

  constructor(@Optional() @Inject(TELEMETRY_MS_AUTH_TOKEN) authToken?: string) {
    this.authToken = authToken !== undefined ? authToken || undefined : loadTelemetryMsConfig().authToken
  }

  @EventPattern('telemetry.event')
  handleTelemetryEvent(@Payload() rawPayload: unknown): TelemetryEvent | null {
    const payloadObj = isRecord(rawPayload) ? rawPayload : null
    if (this.authToken && !tokensMatchConstantTime(payloadObj?.authToken, this.authToken)) {
      this.logger.warn('Rejected unauthenticated telemetry.event TCP payload')
      return null
    }

    const eventCandidate = payloadObj && 'event' in payloadObj ? payloadObj.event : rawPayload
    const parsed = TelemetryEventSchema.safeParse(eventCandidate)
    if (!parsed.success) {
      this.logger.warn(`Invalid telemetry payload received: ${parsed.error.message}`)
      return null
    }

    const enriched: TelemetryEvent = {
      ...parsed.data,
      timestamp: parsed.data.timestamp || new Date().toISOString(),
    }

    this.totalEventsProcessed += 1
    this.recentEvents.unshift(enriched)
    if (this.recentEvents.length > 50) {
      this.recentEvents.pop()
    }

    this.logger.log(`[Event #${this.totalEventsProcessed}] ${enriched.type}: ${sanitizeTelemetryLog(enriched.message)}`)

    return enriched
  }

  @MessagePattern('telemetry.stats')
  getStats(@Payload() rawPayload?: unknown): {
    totalEventsProcessed: number
    recentEvents: TelemetryEvent[]
    uptimeSeconds: number
  } {
    if (this.authToken) {
      const candidateToken = isRecord(rawPayload) ? rawPayload.authToken : undefined
      if (!tokensMatchConstantTime(candidateToken, this.authToken)) {
        this.logger.warn('Rejected unauthenticated telemetry.stats TCP request')
        throw new UnauthorizedException('Unauthorized telemetry microservice request')
      }
    }

    return {
      totalEventsProcessed: this.totalEventsProcessed,
      recentEvents: this.recentEvents.slice(0, 10),
      uptimeSeconds: Math.floor(process.uptime()),
    }
  }
}
