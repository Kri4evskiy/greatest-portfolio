import { randomUUID } from 'node:crypto'
import { AUTH_TOKEN_TYPES, EXPLORATION_MILESTONES, EXPLORATION_STEPS } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import { INITIAL_ARTICLE_SEEDS } from '../../migrations/scripts/seed-data.js'
import {
  DEV_DEMO_ADMIN_EMAIL,
  DEV_DEMO_USER_EMAIL,
  formatUserDisplayName,
  MAX_MEMORY_SESSIONS,
  MAX_OTP_ATTEMPTS,
  PrismaService,
  toSessionProfile,
} from '../prisma.service.js'

describe('PrismaService (In-Memory fallback parity)', () => {
  it('seeds all INITIAL_ARTICLE_SEEDS and paginates with offset, category filter, and sortBy parity', async () => {
    const prisma = new PrismaService()

    const all = await prisma.getAllArticleMetrics()
    expect(all).toHaveLength(INITIAL_ARTICLE_SEEDS.length)

    // Page 1 (limit=5, offset=0, sortBy=viewsCount)
    const page1 = await prisma.getPaginatedArticleMetrics({
      limit: 5,
      offset: 0,
      sortBy: 'viewsCount',
    })
    expect(page1.items).toHaveLength(5)
    expect(page1.total).toBe(10)
    expect(page1.hasMore).toBe(true)
    expect(page1.nextOffset).toBe(5)
    expect(page1.items[0]?.slug).toBe('this-project--knowledge-engine--server-mdx-ast-dual-theme-shiki')

    // Page 2 (limit=5, offset=5)
    const page2 = await prisma.getPaginatedArticleMetrics({
      limit: 5,
      offset: 5,
      sortBy: 'viewsCount',
    })
    expect(page2.items).toHaveLength(5)
    expect(page2.hasMore).toBe(false)
    expect(page2.nextOffset).toBeNull()

    // Sorting by helpfulCount changes rank order (e.g. 49 helpful > 47 helpful despite 151 < 156 views)
    const byHelpful = await prisma.getPaginatedArticleMetrics({
      limit: 10,
      offset: 0,
      sortBy: 'helpfulCount',
    })
    const nestIdx = byHelpful.items.findIndex((i) => i.slug === 'nestjs--ai-mcp--nestjs-ai-and-mcp-architecture')
    const tsIdx = byHelpful.items.findIndex((i) => i.slug === 'strict-typescript-zod-contracts')
    expect(nestIdx).toBeGreaterThan(-1)
    expect(tsIdx).toBeGreaterThan(-1)
    expect(nestIdx).toBeLessThan(tsIdx)

    // Category filter parity
    const tsOnly = await prisma.getPaginatedArticleMetrics({
      limit: 5,
      offset: 0,
      category: 'typescript',
      sortBy: 'viewsCount',
    })
    expect(tsOnly.total).toBe(2)
    expect(tsOnly.hasMore).toBe(false)
    expect(tsOnly.items.every((item) => item.category === 'typescript')).toBe(true)

    // Empty category returns empty page
    const emptyCategory = await prisma.getPaginatedArticleMetrics({
      limit: 5,
      offset: 0,
      category: 'system-design',
      sortBy: 'viewsCount',
    })
    expect(emptyCategory).toEqual({
      items: [],
      total: 0,
      limit: 5,
      offset: 0,
      hasMore: false,
      nextOffset: null,
    })
  })

  it('filters system events by eventType, traverses cursors cleanly, and enforces MAX_MEMORY_SYSTEM_EVENTS = 200', async () => {
    const prisma = new PrismaService()

    for (let i = 1; i <= 205; i += 1) {
      await prisma.logSystemEvent(i % 2 === 0 ? 'ARTICLE_VIEWED' : 'GUEST_PASS_ISSUED', {
        id: randomUUID(),
        message: `Event #${i}`,
        slug: i % 2 === 0 ? `article-${i}` : undefined,
      })
    }

    // Total capped at 200 (newest 205..6 kept, oldest 5..1 dropped)
    const page1 = await prisma.getCursorPaginatedSystemEvents({ limit: 50 })
    const page2 = await prisma.getCursorPaginatedSystemEvents({ limit: 50, cursor: page1.nextCursor ?? undefined })
    const page3 = await prisma.getCursorPaginatedSystemEvents({ limit: 50, cursor: page2.nextCursor ?? undefined })
    const page4 = await prisma.getCursorPaginatedSystemEvents({ limit: 50, cursor: page3.nextCursor ?? undefined })

    expect(page1.items[0]?.message).toBe('Event #205')
    expect(page1.hasMore).toBe(true)
    expect(page4.items).toHaveLength(50)
    expect(page4.hasMore).toBe(false)
    expect(page4.nextCursor).toBeNull()
    expect(page4.items.at(-1)?.message).toBe('Event #6')

    // eventType filtering
    const viewedOnly = await prisma.getCursorPaginatedSystemEvents({
      limit: 10,
      eventType: 'ARTICLE_VIEWED',
    })
    expect(viewedOnly.items).toHaveLength(10)
    expect(viewedOnly.items.every((item) => item.type === 'ARTICLE_VIEWED')).toBe(true)

    // Unknown cursor returns empty page cleanly
    const unknownCursor = await prisma.getCursorPaginatedSystemEvents({
      limit: 10,
      cursor: randomUUID(),
    })
    expect(unknownCursor).toEqual({
      items: [],
      limit: 10,
      hasMore: false,
      nextCursor: null,
    })
  })

  it('increments views/helpful counters and creates auth sessions in memory', async () => {
    const prisma = new PrismaService()

    const incremented = await prisma.incrementArticleView('adr-full-stack-catalog', 'typescript')
    expect(incremented.viewsCount).toBe(143)

    const helpful = await prisma.incrementArticleHelpful('adr-full-stack-catalog', 'typescript')
    expect(helpful.helpfulCount).toBe(39)

    const user = await prisma.createUser({
      email: 'member@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'USER',
    })
    const expiresAt = new Date(Date.now() + 60_000)
    const session = await prisma.createAuthSession({
      userId: user.id,
      userAgent: 'Vitest',
      expiresAt,
    })
    expect(session.id).toMatch(/^[0-9a-f-]{36}$/i)
    expect(session.userId).toBe(user.id)
  })

  it('bounds memoryAuthSessions at MAX_MEMORY_SESSIONS and prunes expired sessions', async () => {
    const prisma = new PrismaService()
    const user = await prisma.createUser({
      email: 'sessions@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'USER',
    })

    // Insert expired session first
    await prisma.createAuthSession({
      userId: user.id,
      expiresAt: new Date(Date.now() - 1000),
    })

    const future = new Date(Date.now() + 60_000)
    for (let i = 0; i < MAX_MEMORY_SESSIONS + 25; i += 1) {
      await prisma.createAuthSession({
        userId: user.id,
        expiresAt: future,
      })
    }

    const stats = prisma.getMemoryStoreStats()
    expect(stats.sessions).toBe(MAX_MEMORY_SESSIONS)
  })

  it('seeds verified dev/demo accounts only in development or demo mode and never in cloud production', async () => {
    const prisma = new PrismaService()

    // Cloud production (NODE_ENV=production, isDemoMode=false) must never seed dev/demo accounts
    expect(await prisma.seedDevDemoAccountsIfAllowed({ nodeEnv: 'production', isDemoMode: false })).toBe(false)
    expect(await prisma.findUserByEmail(DEV_DEMO_ADMIN_EMAIL)).toBeNull()
    expect(await prisma.findUserByEmail(DEV_DEMO_USER_EMAIL)).toBeNull()

    // Local development seeds verified ADMIN + USER accounts idempotently
    expect(await prisma.seedDevDemoAccountsIfAllowed({ nodeEnv: 'development', isDemoMode: false })).toBe(true)
    const admin = await prisma.findUserByEmail(DEV_DEMO_ADMIN_EMAIL)
    const demoUser = await prisma.findUserByEmail(DEV_DEMO_USER_EMAIL)
    expect(admin?.role).toBe('ADMIN')
    expect(admin?.emailVerifiedAt).not.toBeNull()
    expect(demoUser?.role).toBe('USER')
    expect(demoUser?.emailVerifiedAt).not.toBeNull()

    // Re-running seed is idempotent
    expect(await prisma.seedDevDemoAccountsIfAllowed({ nodeEnv: 'development', isDemoMode: false })).toBe(false)
  })

  it('supports User, AuthSession rotation/revocation, server-clamped onboarding steps, and single-use AuthToken lockout', async () => {
    const prisma = new PrismaService()

    const user = await prisma.createUser({
      email: '  Owner@Example.COM ',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'ADMIN',
    })
    expect(user.email).toBe('owner@example.com')
    expect(user.firstName).toBeNull()
    expect(user.lastName).toBeNull()
    expect(user.emailVerifiedAt).toBeNull()

    // Display name fallbacks (never empty, never leaks domain, no leading whitespace)
    expect(formatUserDisplayName({ firstName: 'Stanislav', lastName: 'Krychevskyi', email: 'a@b.com' })).toBe(
      'Stanislav Krychevskyi',
    )
    expect(formatUserDisplayName({ firstName: null, lastName: '  Krychevskyi ', email: 'a@b.com' })).toBe('Krychevskyi')
    expect(formatUserDisplayName({ firstName: null, lastName: null, email: 'owner@example.com' })).toBe('owner')
    expect(
      formatUserDisplayName({
        firstName: null,
        lastName: null,
        email: `${'a'.repeat(55)}@example.com`,
      }),
    ).toHaveLength(40)
    expect(formatUserDisplayName({ firstName: '  ', lastName: '', email: '@example.com' })).toBe('Member')

    const foundByEmail = await prisma.findUserByEmail('OWNER@example.com')
    expect(foundByEmail?.id).toBe(user.id)

    const verified = await prisma.markUserEmailVerified(user.id)
    expect(verified?.emailVerifiedAt).not.toBeNull()

    // Multi-device AuthSession rotation & global revocation
    const sessionA = await prisma.createAuthSession({
      userId: user.id,
      refreshTokenHash: 'hash-a1',
      expiresAt: new Date(Date.now() + 60_000),
    })
    const sessionB = await prisma.createAuthSession({
      userId: user.id,
      refreshTokenHash: 'hash-b1',
      expiresAt: new Date(Date.now() + 60_000),
    })

    expect(await prisma.rotateAuthSessionRefreshHash(sessionA.id, 'hash-a1', 'hash-a2')).toBe(true)
    expect(await prisma.rotateAuthSessionRefreshHash(sessionA.id, 'hash-a1', 'hash-a3')).toBe(false)

    const adminStatsBefore = await prisma.getAdminDatabaseStats()
    expect(adminStatsBefore.usersCount).toBe(1)
    expect(adminStatsBefore.activeSessionsCount).toBe(2)

    const revokedIds = await prisma.revokeAllUserSessions(user.id)
    expect(revokedIds.sort()).toEqual([sessionA.id, sessionB.id].sort())
    expect((await prisma.getAdminDatabaseStats()).activeSessionsCount).toBe(0)

    // Onboarding sync: clamps forged far-past & far-future timestamps and computes onboardingCompletedAt strictly server-side
    const ancientIso = '2020-01-01T00:00:00.000Z'
    const farFutureIso = '2099-01-01T00:00:00.000Z'
    const partial = await prisma.syncUserOnboardingSteps(user.id, {
      startedAt: ancientIso,
      source: 'pre_signup_merge',
      steps: [{ stepKey: EXPLORATION_STEPS.CMD_K, completedAt: farFutureIso }],
    })
    expect(partial.completedAt).toBeNull()
    expect(Date.parse(partial.startedAt ?? '')).toBeGreaterThan(Date.now() - 31 * 24 * 60 * 60 * 1000)
    expect(Date.parse(partial.steps[EXPLORATION_STEPS.CMD_K] ?? '')).toBeLessThanOrEqual(Date.now() + 6 * 60 * 1000)

    // Completing all 6 milestones stamps onboardingCompletedAt on server
    const allCompleted = await prisma.syncUserOnboardingSteps(user.id, {
      source: 'web',
      steps: EXPLORATION_MILESTONES.map((stepKey) => ({ stepKey })),
    })
    expect(allCompleted.completedAt).not.toBeNull()
    expect((await prisma.findUserById(user.id))?.onboardingCompletedAt).not.toBeNull()

    // AuthToken: issuing a new token invalidates prior active token; >= 5 failed attempts auto-invalidates
    const firstToken = await prisma.createAuthToken({
      userId: user.id,
      type: AUTH_TOKEN_TYPES.EMAIL_VERIFICATION,
      tokenHash: 'tok-hash-1',
      codeHash: 'code-hash-1',
      expiresAt: new Date(Date.now() + 15 * 60_000),
    })
    const secondToken = await prisma.createAuthToken({
      userId: user.id,
      type: AUTH_TOKEN_TYPES.EMAIL_VERIFICATION,
      tokenHash: 'tok-hash-2',
      codeHash: 'code-hash-2',
      expiresAt: new Date(Date.now() + 15 * 60_000),
    })
    expect(await prisma.findValidAuthTokenByHash(firstToken.tokenHash, AUTH_TOKEN_TYPES.EMAIL_VERIFICATION)).toBeNull()
    expect(
      (await prisma.findValidAuthTokenByHash(secondToken.tokenHash, AUTH_TOKEN_TYPES.EMAIL_VERIFICATION))?.id,
    ).toBe(secondToken.id)

    for (let attempt = 1; attempt < MAX_OTP_ATTEMPTS; attempt += 1) {
      const res = await prisma.incrementAuthTokenAttempts(secondToken.id)
      expect(res.invalidated).toBe(false)
    }
    const lockedOut = await prisma.incrementAuthTokenAttempts(secondToken.id)
    expect(lockedOut).toEqual({ attempts: MAX_OTP_ATTEMPTS, invalidated: true })
    expect(await prisma.consumeAuthToken(secondToken.id)).toBe(false)

    // Public DTO mapper strictly strips passwordHash
    const profileDto = toSessionProfile(user, sessionA, allCompleted)
    expect('passwordHash' in profileDto).toBe(false)
    expect(profileDto.displayName).toBe('owner')
    expect(profileDto.email).toBe('owner@example.com')
    expect(profileDto.onboardingCompletedAt).not.toBeNull()
  })
})
