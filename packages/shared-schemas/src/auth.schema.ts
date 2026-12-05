import { z } from 'zod'
import { ExplorationProgressSchema, OnboardingSyncInputSchema } from './exploration.schema.js'
import { SupportedLocaleEnum } from './locale.schema.js'
import { RoleEnum, VisitorRoleTypeEnum } from './roles.schema.js'

export const KB_ACCESS_COOKIE_NAME = 'kb_access_token'
export const KB_ACCESS_TOKEN_TTL_SECONDS = 60 * 15 // 15 minutes
export const KB_ACCESS_COOKIE_MAX_AGE_MS = KB_ACCESS_TOKEN_TTL_SECONDS * 1000

export const KB_REFRESH_COOKIE_NAME = 'kb_refresh_token'
export const KB_REFRESH_COOKIE_PATH = '/api/auth'
export const KB_REFRESH_SESSION_TTL_SECONDS = 60 * 60 * 24 // 1 day legacy fallback
export const KB_REFRESH_COOKIE_MAX_AGE_MS = KB_REFRESH_SESSION_TTL_SECONDS * 1000

/** 7-day rolling refresh session TTL for verified Email + Password accounts. */
export const KB_ACCOUNT_REFRESH_TTL_SECONDS = 60 * 60 * 24 * 7
export const KB_ACCOUNT_REFRESH_COOKIE_MAX_AGE_MS = KB_ACCOUNT_REFRESH_TTL_SECONDS * 1000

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

export const AuthTokenTypeEnum = z.enum(['EMAIL_VERIFICATION', 'PASSWORD_RESET'])
export type AuthTokenType = z.infer<typeof AuthTokenTypeEnum>
export const AUTH_TOKEN_TYPES = AuthTokenTypeEnum.enum

export const NormalizedEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254, 'Email is too long')

export const PasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one digit')

export const RegisterSchema = z.object({
  firstName: z
    .string()
    .trim()
    .max(50, 'Maximum 50 characters')
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  lastName: z
    .string()
    .trim()
    .max(50, 'Maximum 50 characters')
    .optional()
    .transform((value) => (value && value.length > 0 ? value : undefined)),
  email: NormalizedEmailSchema,
  password: PasswordSchema,
  locale: SupportedLocaleEnum.optional(),
  onboarding: OnboardingSyncInputSchema.optional(),
})

export type RegisterInput = z.infer<typeof RegisterSchema>

export const LoginSchema = z.object({
  email: NormalizedEmailSchema,
  password: z.string().min(1, 'Password is required').max(128),
  onboarding: OnboardingSyncInputSchema.optional(),
})

export type LoginInput = z.infer<typeof LoginSchema>

export const VerifyEmailSchema = z.union([
  z.object({
    token: z.string().trim().min(16).max(256),
  }),
  z.object({
    email: NormalizedEmailSchema,
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Verification code must be 6 digits'),
  }),
])

export type VerifyEmailInput = z.infer<typeof VerifyEmailSchema>

export const ResendVerificationSchema = z.object({
  email: NormalizedEmailSchema,
  locale: SupportedLocaleEnum.optional(),
})

export type ResendVerificationInput = z.infer<typeof ResendVerificationSchema>

export const ForgotPasswordSchema = z.object({
  email: NormalizedEmailSchema,
  locale: SupportedLocaleEnum.optional(),
})

export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>

export const ResetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: PasswordSchema,
})

export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>

export const AuthActionMessageResponseSchema = z.object({
  ok: z.boolean(),
  message: z.string(),
  requiresEmailVerification: z.boolean().optional(),
})

export type AuthActionMessageResponse = z.infer<typeof AuthActionMessageResponseSchema>

/**
 * Legacy Guest Pass input schema — kept strictly for transitional compilation during Batches A–C
 * and removed completely once Batch D replaces GuestPassModal with AuthModal.
 */
export const GuestPassFormSchema = z.object({
  displayName: z.string().trim().min(2, 'Введите имя или никнейм (минимум 2 символа)').max(50, 'Максимум 50 символов'),
  visitorType: VisitorRoleTypeEnum,
  adminPasscode: z.string().trim().max(100).optional(),
})

export type GuestPassFormInput = z.infer<typeof GuestPassFormSchema>

export const SessionProfileSchema = z.object({
  id: z.uuid().nullable(),
  displayName: z.string().nullable(),
  firstName: z.string().nullable().optional(),
  lastName: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  emailVerifiedAt: z.iso.datetime().nullable().optional(),
  onboardingCompletedAt: z.iso.datetime().nullable().optional(),
  onboarding: ExplorationProgressSchema.optional(),
  visitorType: VisitorRoleTypeEnum.nullable(),
  role: RoleEnum,
  expiresAt: z.iso.datetime().nullable(),
})

export type SessionProfile = z.infer<typeof SessionProfileSchema>

/**
 * Minimal HS256 JWT access payload (15m TTL):
 * - `sub`: stable `User.id` (used for PostHog Persons, Sentry User, helpful dedup, onboarding)
 * - `sid`: `AuthSession.id` (used for per-device revocation and refresh rotation)
 * - Intentionally excludes `email` so PII never rides inside cookie JWT payloads.
 */
export const JwtSessionPayloadSchema = z.object({
  jti: z.uuid().optional(),
  sub: z.uuid(),
  sid: z.uuid().optional(),
  displayName: z.string().trim().min(1).max(100),
  visitorType: VisitorRoleTypeEnum.optional(),
  role: RoleEnum,
  iat: z.number().int().optional(),
  expiresAt: z.iso.datetime(),
})

export type JwtSessionPayload = z.infer<typeof JwtSessionPayloadSchema>
