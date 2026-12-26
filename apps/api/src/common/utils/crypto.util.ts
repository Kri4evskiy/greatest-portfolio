import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * Computes a lowercase hexadecimal SHA-256 digest for opaque tokens, replay-shield keys,
 * and normalized cache hashes (safe to share across domain modules without coupling them).
 */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

/**
 * Compares two non-empty hexadecimal digests in constant time to prevent timing side-channels
 * on HMAC signatures, OTP hashes, and signed anti-abuse cookies.
 */
export function timingSafeHexEqual(candidateHex: string, expectedHex: string): boolean {
  if (candidateHex.length !== expectedHex.length || candidateHex.length === 0) {
    return false
  }
  const a = Buffer.from(candidateHex, 'hex')
  const b = Buffer.from(expectedHex, 'hex')
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b)
}
