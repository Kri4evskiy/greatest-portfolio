import { z } from 'zod'

const UuidSchema = z.uuid()
const NIL_UUID = '00000000-0000-0000-0000-000000000000'

/**
 * Validates strict RFC 4122 / RFC 9562 UUID strings using Zod v4 (excluding the nil UUID),
 * staying consistent with `@repo/shared-schemas` (`z.uuid()`) and safe for `unknown` runtime inputs.
 */
export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && value !== NIL_UUID && UuidSchema.safeParse(value).success
}
