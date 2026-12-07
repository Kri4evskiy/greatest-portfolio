import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'
import { DatabaseHousekeepingService } from '../database-housekeeping.service.js'
import { PrismaService } from '../prisma.service.js'

describe('DatabaseHousekeepingService (P0-4 Neon Free-Tier Retention & Redis Lock)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('prunes expired tokens (>24h), stale sessions (>7d), unverified USER accounts (>3d), and old SystemEventLog rows while keeping verified/ADMIN/fresh records', async () => {
    vi.useFakeTimers()
    const prisma = new PrismaService()
    const housekeeping = new DatabaseHousekeepingService(prisma)

    const t0 = new Date('2026-12-01T00:00:00.000Z')
    vi.setSystemTime(t0)

    const staleUnverifiedUser = await prisma.createUser({
      email: 'stale-unverified@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'USER',
      emailVerifiedAt: null,
    })
    const staleVerifiedUser = await prisma.createUser({
      email: 'stale-verified@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'USER',
      emailVerifiedAt: t0,
    })
    const staleUnverifiedAdmin = await prisma.createUser({
      email: 'admin-unverified@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'ADMIN',
      emailVerifiedAt: null,
    })

    const expiredToken = await prisma.createAuthToken({
      userId: staleVerifiedUser.id,
      type: 'EMAIL_VERIFICATION',
      tokenHash: 'hash-expired-token',
      expiresAt: new Date(t0.getTime() + 15 * 60 * 1000),
    })
    const staleSession = await prisma.createAuthSession({
      userId: staleVerifiedUser.id,
      expiresAt: new Date(t0.getTime() + 14 * 24 * 60 * 60 * 1000),
    })
    await prisma.revokeAuthSession(staleSession.id)
    await prisma.logSystemEvent('USER_AUTHENTICATED', { message: 'Old login event' })

    const tRecent = new Date('2026-12-08T12:00:00.000Z')
    vi.setSystemTime(tRecent)

    const freshUnverifiedUser = await prisma.createUser({
      email: 'fresh-unverified@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'USER',
      emailVerifiedAt: null,
    })
    await prisma.createAuthSession({
      userId: staleVerifiedUser.id,
      expiresAt: new Date(tRecent.getTime() + 7 * 24 * 60 * 60 * 1000),
    })
    await prisma.logSystemEvent('USER_AUTHENTICATED', { message: 'Fresh login event' })

    const now = new Date('2026-12-10T00:00:00.000Z')
    vi.setSystemTime(now)
    const result = await housekeeping.runHousekeeping(now)

    expect(result.skipped).toBe(false)
    expect(result.deletedTokens).toBe(1)
    expect(result.deletedSessions).toBe(1)
    expect(result.deletedUnverifiedUsers).toBe(1)
    expect(result.deletedSystemEvents).toBe(1)

    expect(await prisma.findUserById(staleUnverifiedUser.id)).toBeNull()
    expect(await prisma.findUserById(staleVerifiedUser.id)).not.toBeNull()
    expect(await prisma.findUserById(staleUnverifiedAdmin.id)).not.toBeNull()
    expect(await prisma.findUserById(freshUnverifiedUser.id)).not.toBeNull()
    expect(await prisma.findAuthSessionById(staleSession.id)).toBeNull()
    expect(await prisma.findValidAuthTokenByHash(expiredToken.tokenHash, 'EMAIL_VERIFICATION')).toBeNull()
  })

  it('skips execution when another instance already holds the Redis distributed housekeeping lock', async () => {
    const prisma = new PrismaService()
    const pruneAuthSpy = vi.spyOn(prisma, 'pruneExpiredAuthRecords')
    const pruneEventsSpy = vi.spyOn(prisma, 'pruneSystemEvents')

    const redis = {
      isReady: vi.fn().mockReturnValue(true),
      setIfNotExists: vi.fn().mockResolvedValue(false),
    } as unknown as RedisService

    const housekeeping = new DatabaseHousekeepingService(prisma, redis)
    const result = await housekeeping.runHousekeeping(new Date('2026-12-10T00:00:00.000Z'))

    expect(redis.setIfNotExists).toHaveBeenCalledWith(REDIS_KEYS.dbHousekeepingLock, '2026-12-10T00:00:00.000Z', 3_600)
    expect(result.skipped).toBe(true)
    expect(pruneAuthSpy).not.toHaveBeenCalled()
    expect(pruneEventsSpy).not.toHaveBeenCalled()
  })
})
