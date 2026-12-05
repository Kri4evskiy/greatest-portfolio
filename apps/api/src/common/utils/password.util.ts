import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

/**
 * Render Free-Tier safe async `crypto.scrypt` parameters:
 * - N = 16384, r = 8, p = 1 uses ~16 MB RAM per operation (strictly capped by `maxmem: 32 MB`),
 *   keeping `NODE_OPTIONS=--max-old-space-size=384` safe under concurrent logins.
 * - Always runs asynchronously on libuv worker threads so the Node.js Event Loop & SSE streams never stall.
 */
export const SCRYPT_PARAMS = {
  N: 16_384,
  r: 8,
  p: 1,
  keylen: 64,
  maxmem: 32 * 1024 * 1024,
  saltBytes: 16,
} as const

/** Upper bounds protecting against DoS from corrupted/malicious stored scrypt parameter headers. */
const MAX_ALLOWED_SCRYPT_N = 131_072
const MAX_ALLOWED_SCRYPT_R = 16
const MAX_ALLOWED_SCRYPT_P = 4
const HEX_STRING_REGEX = /^[0-9a-f]+$/i

function deriveScryptKey(
  password: string,
  saltHex: string,
  params: { N: number; r: number; p: number; keylen: number; maxmem: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      saltHex,
      params.keylen,
      { N: params.N, r: params.r, p: params.p, maxmem: params.maxmem },
      (error, derivedKey) => {
        if (error) {
          reject(error)
          return
        }
        resolve(derivedKey)
      },
    )
  })
}

export async function hashPassword(plainPassword: string): Promise<string> {
  const saltHex = randomBytes(SCRYPT_PARAMS.saltBytes).toString('hex')
  const derived = await deriveScryptKey(plainPassword, saltHex, SCRYPT_PARAMS)
  return `scrypt$${SCRYPT_PARAMS.N}$${SCRYPT_PARAMS.r}$${SCRYPT_PARAMS.p}$${saltHex}$${derived.toString('hex')}`
}

export async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$')
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false
  }

  const N = Number.parseInt(parts[1] ?? '', 10)
  const r = Number.parseInt(parts[2] ?? '', 10)
  const p = Number.parseInt(parts[3] ?? '', 10)
  const saltHex = parts[4] ?? ''
  const expectedHex = parts[5] ?? ''

  if (
    !Number.isSafeInteger(N) ||
    !Number.isSafeInteger(r) ||
    !Number.isSafeInteger(p) ||
    N <= 1 ||
    N > MAX_ALLOWED_SCRYPT_N ||
    r <= 0 ||
    r > MAX_ALLOWED_SCRYPT_R ||
    p <= 0 ||
    p > MAX_ALLOWED_SCRYPT_P
  ) {
    return false
  }
  if (
    !saltHex ||
    !expectedHex ||
    expectedHex.length % 2 !== 0 ||
    !HEX_STRING_REGEX.test(saltHex) ||
    !HEX_STRING_REGEX.test(expectedHex)
  ) {
    return false
  }

  const expectedBuffer = Buffer.from(expectedHex, 'hex')
  if (expectedBuffer.length === 0) {
    return false
  }

  try {
    const derived = await deriveScryptKey(plainPassword, saltHex, {
      N,
      r,
      p,
      keylen: expectedBuffer.length,
      maxmem: SCRYPT_PARAMS.maxmem,
    })
    if (derived.length !== expectedBuffer.length) {
      return false
    }
    return timingSafeEqual(derived, expectedBuffer)
  } catch {
    return false
  }
}

let cachedDummyHashPromise: Promise<string> | null = null

/**
 * Lazily computed dummy scrypt hash used when a login email is not found,
 * equalizing timing against valid-email failures to prevent User Enumeration.
 * Clears cached promise on rejection so a transient error never poisons future logins.
 */
export function getDummyPasswordHash(): Promise<string> {
  if (!cachedDummyHashPromise) {
    cachedDummyHashPromise = hashPassword('workfolio-dummy-timing-equalizer-2026').catch((err: unknown) => {
      cachedDummyHashPromise = null
      throw err
    })
  }
  return cachedDummyHashPromise
}
