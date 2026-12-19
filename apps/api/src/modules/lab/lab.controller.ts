import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Query, Req, Res, UseGuards } from '@nestjs/common'
import { Throttle } from '@nestjs/throttler'
import {
  type RedisBatchBenchmarkRequest,
  RedisBatchBenchmarkRequestSchema,
  type RedisBatchBenchmarkResponse,
  type RedisProbeQuery,
  RedisProbeQuerySchema,
  type RedisProbeResponse,
  ROLES,
  type RwaMetricsQuery,
  RwaMetricsQuerySchema,
  type RwaMetricsResponse,
  type SessionProfile,
  type StorefrontStampedeRequest,
  StorefrontStampedeRequestSchema,
  type StorefrontStampedeResponse,
} from '@repo/shared-schemas'
import type { Request, Response } from 'express'
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js'
import { Roles } from '../auth/decorators/roles.decorator.js'
import { JwtRolesGuard } from '../auth/guards/jwt-roles.guard.js'
import { LabService } from './lab.service.js'
import { RwaLabService } from './rwa-lab.service.js'

const ProbeQueryPipe = new ZodValidationPipe(RedisProbeQuerySchema)
const BatchBenchmarkBodyPipe = new ZodValidationPipe(RedisBatchBenchmarkRequestSchema)
const StampedeProbeBodyPipe = new ZodValidationPipe(StorefrontStampedeRequestSchema)
const RwaMetricsQueryPipe = new ZodValidationPipe(RwaMetricsQuerySchema)

@Controller('lab')
@UseGuards(JwtRolesGuard)
@Roles(ROLES.USER, ROLES.ADMIN)
export class LabController {
  constructor(
    @Inject(LabService)
    private readonly labService: LabService,
    @Inject(RwaLabService)
    private readonly rwaLabService: RwaLabService,
  ) {}

  /**
   * Deliberately tight `@Throttle` (6 req / 15s) so clicking "Burst 10 requests" in
   * `/lab/redis-playground` demonstrates real Cache MISS -> Cache HIT -> HTTP 429 behavior.
   */
  @Get('redis/probe')
  @Throttle({ default: { limit: 6, ttl: 15_000 } })
  async probeRedisCache(
    @Query(ProbeQueryPipe) query: RedisProbeQuery,
    @Req() req: Request & { sessionProfile?: SessionProfile },
    @Res({ passthrough: true }) res: Response,
  ): Promise<RedisProbeResponse> {
    const actorKey = req.sessionProfile?.id ?? 'anonymous'
    const result = await this.labService.probeCacheAside(actorKey, query.bypassCache)
    res.setHeader('Server-Timing', result.serverTiming)
    res.setHeader('Cache-Control', 'no-store')
    return result
  }

  /**
   * Controlled Batch Throughput Benchmark: processes up to 5 000 synthetic events
   * in a single throttled request with Token Bucket backpressure (Free-Tier safe).
   */
  @Post('redis/batch-benchmark')
  @Throttle({ default: { limit: 3, ttl: 30_000 } })
  @HttpCode(HttpStatus.OK)
  async runBatchBenchmark(
    @Body(BatchBenchmarkBodyPipe) body: RedisBatchBenchmarkRequest,
    @Req() req: Request & { sessionProfile?: SessionProfile },
    @Res({ passthrough: true }) res: Response,
  ): Promise<RedisBatchBenchmarkResponse> {
    const actorKey = req.sessionProfile?.id ?? 'anonymous'
    const result = await this.labService.runBatchThroughputBenchmark(actorKey, body)
    res.setHeader('Server-Timing', `batch;dur=${result.totalDurationMs}`)
    res.setHeader('Cache-Control', 'no-store')
    return result
  }

  /**
   * Free-Tier-safe Cache Stampede vs Single-Flight probe: simulates 10..50 concurrent callers
   * on a hot expired SKU inside 1 throttled request (0 Neon SQL spam, max 1 Redis write).
   */
  @Post('storefront/stampede-probe')
  @Throttle({ default: { limit: 4, ttl: 30_000 } })
  @HttpCode(HttpStatus.OK)
  async runStorefrontStampedeProbe(
    @Body(StampedeProbeBodyPipe) body: StorefrontStampedeRequest,
    @Req() req: Request & { sessionProfile?: SessionProfile },
    @Res({ passthrough: true }) res: Response,
  ): Promise<StorefrontStampedeResponse> {
    const actorKey = req.sessionProfile?.id ?? 'anonymous'
    const result = await this.labService.runStampedeProbe(actorKey, body)
    res.setHeader('Server-Timing', result.serverTiming)
    res.setHeader('Cache-Control', 'no-store')
    return result
  }

  /**
   * Read-only RWA protocol TVL/yield series cached for 60s in Redis and protected by a Circuit Breaker.
   * Zero private keys, zero wallet custody, zero transactions.
   */
  @Get('rwa/metrics')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async getRwaMetrics(
    @Query(RwaMetricsQueryPipe) query: RwaMetricsQuery,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RwaMetricsResponse> {
    const result = await this.rwaLabService.getRwaMetrics(query)
    res.setHeader('Server-Timing', `rwa;desc="${result.source}";dur=${result.durationMs}`)
    res.setHeader('Cache-Control', 'no-store')
    return result
  }
}
