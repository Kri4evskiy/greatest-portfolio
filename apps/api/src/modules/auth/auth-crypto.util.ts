import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { LOCALE_METADATA, type SupportedLocale } from '@repo/shared-schemas'
import { isValidUuid } from '../../common/utils/uuid.util.js'

/**
 * Atomic Refresh Token Rotation + Reuse Detection Lua script.
 *
 * KEYS[1] = active refresh hash key (`auth:rt:<sid>`)
 * KEYS[2] = previously-used hash key (`auth:rt:used:<sid>:<presentedHash>`)
 * KEYS[3] = revoked session marker (`auth:revoked:<sid>`)
 * ARGV[1] = presentedHash (SHA-256 hex)
 * ARGV[2] = nextHash (SHA-256 hex)
 * ARGV[3] = remainingSessionTtlSeconds
 * ARGV[4] = accessTtlSeconds (900)
 *
 * Returns: 'OK' | 'REUSE' | 'REVOKED' | 'MISSING' | 'MISMATCH'
 */
export const ROTATE_REFRESH_TOKEN_LUA_SCRIPT = `
local activeKey = KEYS[1]
local usedKey = KEYS[2]
local revokedKey = KEYS[3]
local presentedHash = ARGV[1]
local nextHash = ARGV[2]
local sessionTtl = tonumber(ARGV[3])
local accessTtl = tonumber(ARGV[4])

if redis.call('EXISTS', revokedKey) == 1 then
  return 'REVOKED'
end

if redis.call('EXISTS', usedKey) == 1 then
  redis.call('DEL', activeKey)
  redis.call('SET', revokedKey, '1', 'EX', accessTtl)
  return 'REUSE'
end

local currentHash = redis.call('GET', activeKey)
if not currentHash then
  return 'MISSING'
end

if currentHash ~= presentedHash then
  return 'MISMATCH'
end

redis.call('SET', activeKey, nextHash, 'EX', sessionTtl)
redis.call('SET', usedKey, '1', 'EX', sessionTtl)
return 'OK'
`.trim()

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export function hmacOtpHex(secret: string, userId: string, otpCode: string): string {
  return createHmac('sha256', secret).update(`${userId}:${otpCode}`).digest('hex')
}

export function timingSafeHexEqual(candidateHex: string, expectedHex: string): boolean {
  if (candidateHex.length !== expectedHex.length || candidateHex.length === 0) {
    return false
  }
  const a = Buffer.from(candidateHex, 'hex')
  const b = Buffer.from(expectedHex, 'hex')
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b)
}

export function generateSixDigitOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0')
}

export function generateUrlTokenPair(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString('base64url')
  return {
    rawToken,
    tokenHash: sha256Hex(rawToken),
  }
}

export function generateOpaqueRefreshTokenPair(sessionId: string): {
  refreshToken: string
  refreshTokenHash: string
} {
  const secret = randomBytes(32).toString('base64url')
  const refreshToken = `${sessionId}.${secret}`
  return {
    refreshToken,
    refreshTokenHash: sha256Hex(refreshToken),
  }
}

export function parseOpaqueRefreshToken(token: string | undefined): { sessionId: string; tokenHash: string } | null {
  if (!token) {
    return null
  }
  const dotIndex = token.indexOf('.')
  if (dotIndex <= 0 || dotIndex === token.length - 1) {
    return null
  }
  const sessionId = token.slice(0, dotIndex)
  const secretPart = token.slice(dotIndex + 1)
  if (!isValidUuid(sessionId) || secretPart.length < 24 || secretPart.length > 128) {
    return null
  }
  return {
    sessionId,
    tokenHash: sha256Hex(token),
  }
}

export function buildLocalizedAuthUrl(
  publicWebOrigin: string,
  path: '/auth/verify-email' | '/auth/reset-password',
  rawToken: string,
  locale: SupportedLocale,
): string {
  const prefix = LOCALE_METADATA[locale].urlPrefix
  return `${publicWebOrigin}${prefix}${path}?token=${encodeURIComponent(rawToken)}`
}
