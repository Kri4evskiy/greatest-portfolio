import { describe, expect, it } from 'vitest'
import { getDummyPasswordHash, hashPassword, verifyPassword } from '../password.util.js'

describe('password.util (async scrypt + timingSafeEqual)', () => {
  it('hashes passwords in scrypt$N$r$p$salt$hash format and verifies matching passwords', async () => {
    const hash = await hashPassword('StrongPass123!')
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/)

    await expect(verifyPassword('StrongPass123!', hash)).resolves.toBe(true)
    await expect(verifyPassword('WrongPass123!', hash)).resolves.toBe(false)
  })

  it('produces unique per-user salts for identical passwords', async () => {
    const first = await hashPassword('IdenticalPass99')
    const second = await hashPassword('IdenticalPass99')
    expect(first).not.toBe(second)
    await expect(verifyPassword('IdenticalPass99', first)).resolves.toBe(true)
    await expect(verifyPassword('IdenticalPass99', second)).resolves.toBe(true)
  })

  it('safely rejects malformed, non-hex, and DoS-oversized scrypt headers without throwing', async () => {
    await expect(verifyPassword('Password123', 'not-a-valid-hash')).resolves.toBe(false)
    await expect(verifyPassword('Password123', 'scrypt$0$8$1$aa$bb')).resolves.toBe(false)
    await expect(verifyPassword('Password123', 'argon2id$16384$8$1$aa$bb')).resolves.toBe(false)
    // Non-hex salt or digest
    await expect(verifyPassword('Password123', 'scrypt$16384$8$1$zzzz$abcd')).resolves.toBe(false)
    await expect(verifyPassword('Password123', 'scrypt$16384$8$1$abcd$gggg')).resolves.toBe(false)
    // DoS upper-bound protection (N > 131_072, r > 16, p > 4)
    await expect(verifyPassword('Password123', 'scrypt$262144$8$1$abcd$abcd')).resolves.toBe(false)
    await expect(verifyPassword('Password123', 'scrypt$16384$32$1$abcd$abcd')).resolves.toBe(false)
    await expect(verifyPassword('Password123', 'scrypt$16384$8$8$abcd$abcd')).resolves.toBe(false)
  })

  it('caches a valid dummy hash for constant-time missing-user login checks', async () => {
    const dummy1 = await getDummyPasswordHash()
    const dummy2 = await getDummyPasswordHash()
    expect(dummy1).toBe(dummy2)
    await expect(verifyPassword('definitely-not-matching', dummy1)).resolves.toBe(false)
  })
})
