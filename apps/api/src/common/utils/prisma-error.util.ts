/**
 * Extracts Prisma's known error code (e.g. `P2002`, `P2025`) from an unknown thrown value.
 */
export function getPrismaErrorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code
    return typeof code === 'string' ? code : null
  }
  return null
}
