const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Validates standard RFC 4122 / UUID string formatting before database or Redis key lookups.
 */
export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value)
}
