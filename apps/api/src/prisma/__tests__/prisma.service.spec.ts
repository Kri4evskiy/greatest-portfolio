import { describe, expect, it } from 'vitest'
import { INITIAL_ARTICLE_SEEDS } from '../../migrations/scripts/seed-data.js'
import { PrismaService } from '../prisma.service.js'

describe('PrismaService (Lifecycle & Domain Repository Facade)', () => {
  it('composes auth, knowledge, and events repositories and aggregates AdminDatabaseStats in fallback mode', async () => {
    const prisma = new PrismaService()
    expect(prisma.isDatabaseConnected()).toBe(false)

    const user = await prisma.createUser({
      email: 'facade@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'USER',
    })
    await prisma.createAuthSession({
      userId: user.id,
      expiresAt: new Date(Date.now() + 60_000),
    })
    await prisma.logSystemEvent('USER_AUTHENTICATED', { message: 'Member signed in' })

    const stats = await prisma.getAdminDatabaseStats()
    expect(stats).toEqual({
      mode: 'in-memory-fallback',
      databaseSizeBytes: null,
      usersCount: 1,
      activeSessionsCount: 1,
      sessionsCount: 1,
      articleMetricsCount: INITIAL_ARTICLE_SEEDS.length,
      systemEventsCount: 1,
    })

    expect(await prisma.tryReconnect()).toBe(false)
    await prisma.onModuleDestroy()
    expect(await prisma.tryReconnect({ force: true })).toBe(false)
  })
})
