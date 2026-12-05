import type {
  AuthTokenType,
  ExplorationMilestone,
  ExplorationProgress,
  OnboardingStepSource,
  Role,
  SessionProfile,
  VisitorRoleType,
} from '@repo/shared-schemas'

export const MAX_OTP_ATTEMPTS = 5
export const ONBOARDING_CLAMP_PAST_MS = 30 * 24 * 60 * 60 * 1000 // 30 days
export const ONBOARDING_CLAMP_FUTURE_MS = 5 * 60 * 1000 // 5 minutes
const MAX_EMAIL_LOCAL_PART_DISPLAY_LENGTH = 40

export interface AdminDatabaseStats {
  mode: 'postgresql' | 'in-memory-fallback'
  databaseSizeBytes: number | null
  usersCount: number
  activeSessionsCount: number
  /** Legacy alias equal to `activeSessionsCount` for transitional compatibility. */
  sessionsCount: number
  articleMetricsCount: number
  systemEventsCount: number
}

export interface StoredUser {
  id: string
  email: string
  passwordHash: string
  firstName: string | null
  lastName: string | null
  role: Role
  emailVerifiedAt: Date | null
  passwordChangedAt: Date | null
  lastLoginAt: Date | null
  firstSeenAt: Date | null
  onboardingVersion: number
  onboardingCompletedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export interface StoredAuthSession {
  id: string
  userId: string
  refreshTokenHash: string | null
  userAgent: string | null
  revokedAt: Date | null
  createdAt: Date
  expiresAt: Date
}

export interface StoredOnboardingStep {
  userId: string
  stepKey: ExplorationMilestone
  completedAt: Date
  source: OnboardingStepSource
}

export interface StoredAuthToken {
  id: string
  userId: string
  type: AuthTokenType
  tokenHash: string
  codeHash: string | null
  attempts: number
  expiresAt: Date
  consumedAt: Date | null
  createdAt: Date
}

/**
 * Legacy Guest Pass session shape — retained strictly until Batch C replaces Guest Pass auth.
 */
export interface StoredVisitorSession {
  id: string
  displayName: string
  visitorType: VisitorRoleType
  role: Role
  userAgent: string | null
  refreshTokenHash: string | null
  revokedAt: Date | null
  createdAt: Date
  expiresAt: Date
}

/**
 * Produces a non-empty safe display name guaranteed to satisfy `JwtSessionPayloadSchema` (`min(1)`):
 * 1. Joins trimmed `firstName` and `lastName` without leading/trailing whitespace.
 * 2. Falls back to the local part of `email` before `@` (truncated to 40 chars, never including the domain
 *    so full email PII never leaks into JWT cookies).
 * 3. Final fallback: `'Member'`.
 */
export function formatUserDisplayName(user: Pick<StoredUser, 'firstName' | 'lastName' | 'email'>): string {
  const fullName = [user.firstName?.trim(), user.lastName?.trim()].filter(Boolean).join(' ')
  if (fullName.length > 0) {
    return fullName
  }

  const atIndex = user.email.indexOf('@')
  const localPart = (atIndex >= 0 ? user.email.slice(0, atIndex) : user.email).trim()
  if (localPart.length > 0) {
    return localPart.slice(0, MAX_EMAIL_LOCAL_PART_DISPLAY_LENGTH)
  }

  return 'Member'
}

/**
 * Explicit public DTO mapper that strictly strips `passwordHash` and internal security fields
 * so raw `StoredUser` / Prisma `User` rows are never returned directly from controllers or services.
 */
export function toSessionProfile(
  user: StoredUser,
  session: Pick<StoredAuthSession, 'expiresAt'>,
  onboarding?: ExplorationProgress,
): SessionProfile {
  return {
    id: user.id,
    displayName: formatUserDisplayName(user),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
    onboardingCompletedAt: user.onboardingCompletedAt ? user.onboardingCompletedAt.toISOString() : null,
    ...(onboarding ? { onboarding } : {}),
    visitorType: null,
    role: user.role,
    expiresAt: session.expiresAt.toISOString(),
  }
}

/**
 * Clamps client-reported onboarding timestamps to `[now - 30d, now + 5m]` so forged or skewed
 * browser clocks can never corrupt Time-to-Sign-Up / Time-to-Activate analytics.
 */
export function clampOnboardingTimestamp(rawIso: string | null | undefined, now: Date = new Date()): Date {
  if (!rawIso) {
    return now
  }
  const parsedMs = Date.parse(rawIso)
  if (!Number.isFinite(parsedMs)) {
    return now
  }
  const nowMs = now.getTime()
  const minMs = nowMs - ONBOARDING_CLAMP_PAST_MS
  const maxMs = nowMs + ONBOARDING_CLAMP_FUTURE_MS
  const clampedMs = Math.min(Math.max(parsedMs, minMs), maxMs)
  return new Date(clampedMs)
}
