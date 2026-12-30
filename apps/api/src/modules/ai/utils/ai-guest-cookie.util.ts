import { createHmac, randomUUID } from 'node:crypto'
import { sha256Hex, timingSafeHexEqual } from '../../../common/utils/crypto.util.js'
import { isValidUuid } from '../../../common/utils/uuid.util.js'
import { AI_GUEST_HASH_LENGTH } from '../ai.constants.js'

const GUEST_HMAC_CONTEXT = 'ai-guest'
const GUEST_HMAC_HEX_LENGTH = 64

export interface VerifiedAiGuestCookie {
  uuid: string
  cookieIdHash: string
}

export interface MintedAiGuestCookie extends VerifiedAiGuestCookie {
  cookieValue: string
}

/** Derives a domain-separated HMAC key from `JWT_SECRET` so guest cookie signing is isolated from auth JWTs. */
function deriveAiGuestKey(jwtSecret: string): Buffer {
  return createHmac('sha256', jwtSecret).update(GUEST_HMAC_CONTEXT).digest()
}

function computeCookieSignature(uuid: string, jwtSecret: string): string {
  const key = deriveAiGuestKey(jwtSecret)
  return createHmac('sha256', key).update(uuid).digest('hex')
}

/** Signs a random guest UUID as `<uuid>.<hmac-sha256-hex>` (0 PII) for the `kb_ai_guest_id` cookie. */
export function signAiGuestCookie(uuid: string, jwtSecret: string): string {
  const sig = computeCookieSignature(uuid, jwtSecret)
  return `${uuid}.${sig}`
}

/** Verifies UUID format and constant-time HMAC signature; returns a truncated SHA-256 hash for Redis keys. */
export function verifyAiGuestCookie(rawCookie: string | undefined, jwtSecret: string): VerifiedAiGuestCookie | null {
  if (!rawCookie) {
    return null
  }
  const dotIndex = rawCookie.indexOf('.')
  if (dotIndex <= 0 || dotIndex === rawCookie.length - 1) {
    return null
  }
  const uuid = rawCookie.slice(0, dotIndex)
  const presentedSig = rawCookie.slice(dotIndex + 1)
  if (!isValidUuid(uuid) || presentedSig.length !== GUEST_HMAC_HEX_LENGTH) {
    return null
  }
  const expectedSig = computeCookieSignature(uuid, jwtSecret)
  if (!timingSafeHexEqual(presentedSig, expectedSig)) {
    return null
  }
  return {
    uuid,
    cookieIdHash: sha256Hex(uuid).slice(0, AI_GUEST_HASH_LENGTH),
  }
}

/** Mints a new random signed guest cookie pair and its non-reversible Redis bucket hash. */
export function mintAiGuestCookie(jwtSecret: string): MintedAiGuestCookie {
  const uuid = randomUUID()
  return {
    uuid,
    cookieValue: signAiGuestCookie(uuid, jwtSecret),
    cookieIdHash: sha256Hex(uuid).slice(0, AI_GUEST_HASH_LENGTH),
  }
}

/** Computes a keyed, truncated HMAC hash of the client IP (0 raw IP PII stored in Redis). */
export function hashClientIpForAi(rawIp: string, jwtSecret: string): string {
  const key = deriveAiGuestKey(jwtSecret)
  return createHmac('sha256', key)
    .update(`ip:${rawIp || 'unknown'}`)
    .digest('hex')
    .slice(0, AI_GUEST_HASH_LENGTH)
}

/** Returns the UTC calendar day key (`YYYY-MM-DD`) used to bucket daily AI quotas. */
export function getUtcDateKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10)
}
