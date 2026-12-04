import { z } from 'zod'
import { RoleEnum, VisitorRoleTypeEnum } from './roles.schema.js'

export const KB_ACCESS_COOKIE_NAME = 'kb_access_token'
export const KB_ACCESS_TOKEN_TTL_SECONDS = 60 * 15 // 15 minutes
export const KB_ACCESS_COOKIE_MAX_AGE_MS = KB_ACCESS_TOKEN_TTL_SECONDS * 1000

export const KB_REFRESH_COOKIE_NAME = 'kb_refresh_token'
export const KB_REFRESH_COOKIE_PATH = '/api/auth'
export const KB_REFRESH_SESSION_TTL_SECONDS = 60 * 60 * 24 // 1 day (24h Guest Pass session)
export const KB_REFRESH_COOKIE_MAX_AGE_MS = KB_REFRESH_SESSION_TTL_SECONDS * 1000

/** Non-secret marker cookie (Path=/) enabling Edge Proxy silent refresh without widening refresh token scope. */
export const KB_HAS_REFRESH_COOKIE_NAME = 'kb_has_refresh'
export const KB_HAS_REFRESH_COOKIE_VALUE = '1'

/** Total visitor session lifetime (24h), preserved as alias for backward compatibility. */
export const KB_COOKIE_MAX_AGE_MS = KB_REFRESH_COOKIE_MAX_AGE_MS
export const DEFAULT_DEV_JWT_SECRET = 'workfolio-super-secret-jwt-key-2026'

export function resolveJwtSecret(envSecret?: string): string {
  const trimmed = envSecret?.trim()
  return trimmed && trimmed.length > 0 ? trimmed : DEFAULT_DEV_JWT_SECRET
}

export const GuestPassFormSchema = z.object({
  displayName: z.string().trim().min(2, 'Введите имя или никнейм (минимум 2 символа)').max(50, 'Максимум 50 символов'),
  visitorType: VisitorRoleTypeEnum,
  adminPasscode: z.string().trim().max(100).optional(),
})

export type GuestPassFormInput = z.infer<typeof GuestPassFormSchema>

export const SessionProfileSchema = z.object({
  id: z.uuid().nullable(),
  displayName: z.string().nullable(),
  visitorType: VisitorRoleTypeEnum.nullable(),
  role: RoleEnum,
  expiresAt: z.iso.datetime().nullable(),
})

export type SessionProfile = z.infer<typeof SessionProfileSchema>

export const JwtSessionPayloadSchema = z.object({
  jti: z.uuid().optional(),
  sub: z.uuid(),
  displayName: z.string().trim().min(1).max(100),
  visitorType: VisitorRoleTypeEnum,
  role: RoleEnum,
  expiresAt: z.iso.datetime(),
})

export type JwtSessionPayload = z.infer<typeof JwtSessionPayloadSchema>
