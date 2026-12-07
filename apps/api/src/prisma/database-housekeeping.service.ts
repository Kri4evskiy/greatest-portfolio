import { Inject, Injectable, Logger, type OnModuleDestroy, type OnModuleInit, Optional } from '@nestjs/common'
import { RedisService } from '../redis/redis.service.js'
import { REDIS_KEYS } from '../redis/redis-keys.js'
import { PrismaService } from './prisma.service.js'

export const SYSTEM_EVENT_RETENTION_DAYS = 7
export const SYSTEM_EVENT_MAX_ROWS = 5_000
export const AUTH_TOKEN_RETENTION_HOURS = 24
export const AUTH_SESSION_RETENTION_DAYS = 7
export const UNVERIFIED_USER_RETENTION_DAYS = 3
export const HOUSEKEEPING_INTERVAL_MS = 6 * 60 * 60 * 1000
export const HOUSEKEEPING_INITIAL_DELAY_MS = 60_000
export const HOUSEKEEPING_LOCK_TTL_SECONDS = 3_600

export interface DatabaseHousekeepingResult {
  skipped: boolean
  ranAt: string
  deletedSystemEvents: number
  deletedTokens: number
  deletedSessions: number
  deletedUnverifiedUsers: number
}

/**
 * Periodically prunes expired/stale PostgreSQL (and In-Memory) records under a distributed Redis lock
 * so Neon Free Tier storage (512 MB) stays bounded while preserving Neon Scale-to-Zero idle windows.
 */
@Injectable()
export class DatabaseHousekeepingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseHousekeepingService.name)
  private initialTimer: ReturnType<typeof setTimeout> | null = null
  private intervalTimer: ReturnType<typeof setInterval> | null = null
  private lastResult: DatabaseHousekeepingResult | null = null

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional() @Inject(RedisService) private readonly redis?: RedisService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') {
      return
    }

    this.initialTimer = setTimeout(() => {
      void this.runHousekeeping()
    }, HOUSEKEEPING_INITIAL_DELAY_MS)
    this.initialTimer.unref()

    this.intervalTimer = setInterval(() => {
      void this.runHousekeeping()
    }, HOUSEKEEPING_INTERVAL_MS)
    this.intervalTimer.unref()
  }

  onModuleDestroy(): void {
    if (this.initialTimer) {
      clearTimeout(this.initialTimer)
      this.initialTimer = null
    }
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer)
      this.intervalTimer = null
    }
  }

  getLastResult(): DatabaseHousekeepingResult | null {
    return this.lastResult
  }

  async runHousekeeping(now = new Date(), options?: { skipLock?: boolean }): Promise<DatabaseHousekeepingResult> {
    const ranAt = now.toISOString()

    if (!options?.skipLock && this.redis?.isReady()) {
      const acquired = await this.redis.setIfNotExists(
        REDIS_KEYS.dbHousekeepingLock,
        ranAt,
        HOUSEKEEPING_LOCK_TTL_SECONDS,
      )
      if (acquired === false) {
        const skippedResult: DatabaseHousekeepingResult = {
          skipped: true,
          ranAt,
          deletedSystemEvents: 0,
          deletedTokens: 0,
          deletedSessions: 0,
          deletedUnverifiedUsers: 0,
        }
        this.lastResult = skippedResult
        return skippedResult
      }
    }

    if (this.prisma.isDatabaseConfigured() && !this.prisma.isDatabaseConnected()) {
      await this.prisma.tryReconnect()
    }

    const systemEventsBefore = new Date(now.getTime() - SYSTEM_EVENT_RETENTION_DAYS * 86_400_000)
    const expiredTokensBefore = new Date(now.getTime() - AUTH_TOKEN_RETENTION_HOURS * 3_600_000)
    const staleSessionsBefore = new Date(now.getTime() - AUTH_SESSION_RETENTION_DAYS * 86_400_000)
    const unverifiedUsersBefore = new Date(now.getTime() - UNVERIFIED_USER_RETENTION_DAYS * 86_400_000)

    let deletedTokens = 0
    let deletedSessions = 0
    let deletedUnverifiedUsers = 0
    let deletedSystemEvents = 0

    try {
      const [authCounts, systemEventCount] = await Promise.all([
        this.prisma.pruneExpiredAuthRecords({
          expiredTokensBefore,
          staleSessionsBefore,
          unverifiedUsersBefore,
        }),
        this.prisma.pruneSystemEvents({
          olderThan: systemEventsBefore,
          maxRows: SYSTEM_EVENT_MAX_ROWS,
        }),
      ])

      deletedTokens = authCounts.deletedTokens
      deletedSessions = authCounts.deletedSessions
      deletedUnverifiedUsers = authCounts.deletedUnverifiedUsers
      deletedSystemEvents = systemEventCount

      const totalDeleted = deletedTokens + deletedSessions + deletedUnverifiedUsers + deletedSystemEvents
      if (totalDeleted > 0) {
        this.logger.log(
          `Database housekeeping pruned ${totalDeleted} rows (tokens=${deletedTokens}, sessions=${deletedSessions}, unverifiedUsers=${deletedUnverifiedUsers}, systemEvents=${deletedSystemEvents})`,
        )
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      this.logger.warn(`Database housekeeping failed: ${message}`)
    }

    const result: DatabaseHousekeepingResult = {
      skipped: false,
      ranAt,
      deletedSystemEvents,
      deletedTokens,
      deletedSessions,
      deletedUnverifiedUsers,
    }
    this.lastResult = result
    return result
  }
}
