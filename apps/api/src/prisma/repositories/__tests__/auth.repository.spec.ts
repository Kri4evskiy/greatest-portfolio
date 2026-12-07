import { AUTH_TOKEN_TYPES, EXPLORATION_MILESTONES, EXPLORATION_STEPS } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import { formatUserDisplayName, MAX_OTP_ATTEMPTS, toSessionProfile } from '../../prisma.types.js'
import { AuthRepository, DEV_DEMO_ADMIN_EMAIL, DEV_DEMO_USER_EMAIL, MAX_MEMORY_SESSIONS } from '../auth.repository.js'

describe('AuthRepository (Users, AuthSessions, Onboarding, AuthTokens & Dev/Demo Seed)', () => {
  it('supports User normalization, safe displayName fallbacks, idempotent email verification, and DTO mapping without passwordHash', async () => {
    const repo = new AuthRepository(() => null)

    const user = await repo.createUser({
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

    const foundByEmail = await repo.findUserByEmail('OWNER@example.com')
    expect(foundByEmail?.id).toBe(user.id)

    const firstVerifyDate = new Date('2026-12-06T10:00:00.000Z')
    const verifiedOnce = await repo.markUserEmailVerified(user.id, firstVerifyDate)
    const verifiedTwice = await repo.markUserEmailVerified(user.id, new Date('2026-12-06T12:00:00.000Z'))
    expect(verifiedOnce?.emailVerifiedAt?.toISOString()).toBe(firstVerifyDate.toISOString())
    expect(verifiedTwice?.emailVerifiedAt?.toISOString()).toBe(firstVerifyDate.toISOString())

    const session = await repo.createAuthSession({
      userId: user.id,
      expiresAt: new Date(Date.now() + 60_000),
    })

    const profileDto = toSessionProfile(user, session)
    expect('passwordHash' in profileDto).toBe(false)
    expect(profileDto.displayName).toBe('owner')
    expect(profileDto.email).toBe('owner@example.com')
  })

  it('handles AuthSession CAS rotation, hash sync, global revocation, and bounds memoryAuthSessions at MAX_MEMORY_SESSIONS', async () => {
    const repo = new AuthRepository(() => null)
    const user = await repo.createUser({
      email: 'sessions@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'USER',
    })

    const sessionA = await repo.createAuthSession({
      userId: user.id,
      refreshTokenHash: 'hash-a1',
      expiresAt: new Date(Date.now() + 60_000),
    })
    const sessionB = await repo.createAuthSession({
      userId: user.id,
      refreshTokenHash: 'hash-b1',
      expiresAt: new Date(Date.now() + 60_000),
    })

    expect(await repo.rotateAuthSessionRefreshHash(sessionA.id, 'hash-a1', 'hash-a2')).toBe(true)
    expect(await repo.rotateAuthSessionRefreshHash(sessionA.id, 'hash-a1', 'hash-a3')).toBe(false)

    await repo.setAuthSessionRefreshHash(sessionA.id, 'hash-a-synced')
    expect((await repo.findAuthSessionById(sessionA.id))?.refreshTokenHash).toBe('hash-a-synced')

    expect(repo.getMemoryCounts()).toEqual({ users: 1, activeSessions: 2 })

    const revokedIds = await repo.revokeAllUserSessions(user.id)
    expect(revokedIds.sort()).toEqual([sessionA.id, sessionB.id].sort())
    expect(repo.getMemoryCounts().activeSessions).toBe(0)

    // Expired sessions are pruned and total active sessions stay bounded at MAX_MEMORY_SESSIONS
    await repo.createAuthSession({
      userId: user.id,
      expiresAt: new Date(Date.now() - 1000),
    })
    const future = new Date(Date.now() + 60_000)
    for (let i = 0; i < MAX_MEMORY_SESSIONS + 25; i += 1) {
      await repo.createAuthSession({ userId: user.id, expiresAt: future })
    }
    expect(repo.getMemoryCounts().activeSessions).toBe(MAX_MEMORY_SESSIONS)
  })

  it('clamps onboarding timestamps server-side and computes onboardingCompletedAt only when all 6 milestones complete', async () => {
    const repo = new AuthRepository(() => null)
    const user = await repo.createUser({
      email: 'onboarding@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'USER',
    })

    const ancientIso = '2020-01-01T00:00:00.000Z'
    const farFutureIso = '2099-01-01T00:00:00.000Z'
    const partial = await repo.syncUserOnboardingSteps(user.id, {
      startedAt: ancientIso,
      source: 'pre_signup_merge',
      steps: [{ stepKey: EXPLORATION_STEPS.CMD_K, completedAt: farFutureIso }],
    })
    expect(partial.completedAt).toBeNull()
    expect(Date.parse(partial.startedAt ?? '')).toBeGreaterThan(Date.now() - 31 * 24 * 60 * 60 * 1000)
    expect(Date.parse(partial.steps[EXPLORATION_STEPS.CMD_K] ?? '')).toBeLessThanOrEqual(Date.now() + 6 * 60 * 1000)

    const allCompleted = await repo.syncUserOnboardingSteps(user.id, {
      source: 'web',
      steps: EXPLORATION_MILESTONES.map((stepKey) => ({ stepKey })),
    })
    expect(allCompleted.completedAt).not.toBeNull()
    expect((await repo.findUserById(user.id))?.onboardingCompletedAt).not.toBeNull()
  })

  it('invalidates prior AuthTokens on re-issue and enforces 5-attempt OTP lockout', async () => {
    const repo = new AuthRepository(() => null)
    const user = await repo.createUser({
      email: 'tokens@example.com',
      passwordHash: 'scrypt$16384$8$1$salt$hash',
      role: 'USER',
    })

    const firstToken = await repo.createAuthToken({
      userId: user.id,
      type: AUTH_TOKEN_TYPES.EMAIL_VERIFICATION,
      tokenHash: 'tok-hash-1',
      codeHash: 'code-hash-1',
      expiresAt: new Date(Date.now() + 15 * 60_000),
    })
    const secondToken = await repo.createAuthToken({
      userId: user.id,
      type: AUTH_TOKEN_TYPES.EMAIL_VERIFICATION,
      tokenHash: 'tok-hash-2',
      codeHash: 'code-hash-2',
      expiresAt: new Date(Date.now() + 15 * 60_000),
    })

    expect(await repo.findValidAuthTokenByHash(firstToken.tokenHash, AUTH_TOKEN_TYPES.EMAIL_VERIFICATION)).toBeNull()
    expect((await repo.findValidAuthTokenByHash(secondToken.tokenHash, AUTH_TOKEN_TYPES.EMAIL_VERIFICATION))?.id).toBe(
      secondToken.id,
    )

    for (let attempt = 1; attempt < MAX_OTP_ATTEMPTS; attempt += 1) {
      const res = await repo.incrementAuthTokenAttempts(secondToken.id)
      expect(res.invalidated).toBe(false)
    }
    const lockedOut = await repo.incrementAuthTokenAttempts(secondToken.id)
    expect(lockedOut).toEqual({ attempts: MAX_OTP_ATTEMPTS, invalidated: true })
    expect(await repo.consumeAuthToken(secondToken.id)).toBe(false)

    // Atomic OTP attempt claim reserves attempts cleanly and respects allowAtMaxAttempts on the 5th winning attempt
    const atomicToken = await repo.createAuthToken({
      userId: user.id,
      type: AUTH_TOKEN_TYPES.EMAIL_VERIFICATION,
      tokenHash: 'tok-hash-atomic',
      codeHash: 'code-hash-atomic',
      expiresAt: new Date(Date.now() + 15 * 60_000),
    })
    for (let i = 1; i <= MAX_OTP_ATTEMPTS; i += 1) {
      const claimed = await repo.claimOtpAuthTokenAttempt(user.id, AUTH_TOKEN_TYPES.EMAIL_VERIFICATION)
      expect(claimed?.attempts).toBe(i)
    }
    expect(await repo.claimOtpAuthTokenAttempt(user.id, AUTH_TOKEN_TYPES.EMAIL_VERIFICATION)).toBeNull()
    expect(await repo.consumeAuthToken(atomicToken.id, { allowAtMaxAttempts: true })).toBe(true)
  })

  it('seeds verified dev/demo accounts strictly in development or demo mode and never in cloud production', async () => {
    const repo = new AuthRepository(() => null)

    expect(await repo.seedDevDemoAccountsIfAllowed({ nodeEnv: 'production', isDemoMode: false })).toBe(false)
    expect(await repo.findUserByEmail(DEV_DEMO_ADMIN_EMAIL)).toBeNull()
    expect(await repo.findUserByEmail(DEV_DEMO_USER_EMAIL)).toBeNull()

    expect(await repo.seedDevDemoAccountsIfAllowed({ nodeEnv: 'development', isDemoMode: false })).toBe(true)
    const admin = await repo.findUserByEmail(DEV_DEMO_ADMIN_EMAIL)
    const demoUser = await repo.findUserByEmail(DEV_DEMO_USER_EMAIL)
    expect(admin?.role).toBe('ADMIN')
    expect(admin?.emailVerifiedAt).not.toBeNull()
    expect(demoUser?.role).toBe('USER')
    expect(demoUser?.emailVerifiedAt).not.toBeNull()

    // Re-running seed is idempotent
    expect(await repo.seedDevDemoAccountsIfAllowed({ nodeEnv: 'development', isDemoMode: false })).toBe(false)
  })
})
