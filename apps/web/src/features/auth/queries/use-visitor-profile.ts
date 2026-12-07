'use client'

import {
  API_ENDPOINTS,
  type AuthActionMessageResponse,
  AuthActionMessageResponseSchema,
  type ExplorationProgress,
  ExplorationProgressSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type OnboardingSyncInput,
  type RegisterInput,
  type ResendVerificationInput,
  type ResetPasswordInput,
  ROLES,
  type SessionProfile,
  SessionProfileSchema,
  type VerifyEmailInput,
} from '@repo/shared-schemas'
import { type QueryClient, queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { ApiClientError, apiClient } from '@/shared/lib/api-client'
import { explorationStore } from '@/shared/store/use-exploration-store'
import { broadcastAuthSessionChange } from '../lib/auth-cross-tab-sync'
import { clearClientAuthState } from '../lib/clear-client-auth-state'

export const VISITOR_PROFILE_QUERY_KEY = ['auth', 'me'] as const

const FALLBACK_GUEST_PROFILE: SessionProfile = {
  id: null,
  displayName: null,
  firstName: null,
  lastName: null,
  email: null,
  emailVerifiedAt: null,
  onboardingCompletedAt: null,
  role: ROLES.GUEST,
  expiresAt: null,
}

function applyAuthenticatedProfile(queryClient: QueryClient, profile: SessionProfile): void {
  queryClient.setQueryData(VISITOR_PROFILE_QUERY_KEY, profile)
  if (profile.onboarding) {
    explorationStore.getState().actions.hydrateFromServer(profile.onboarding)
  }
  void queryClient.invalidateQueries({ queryKey: ['knowledge'] })
  broadcastAuthSessionChange('login')
}

export async function fetchVisitorProfile(signal?: AbortSignal): Promise<SessionProfile> {
  try {
    return await apiClient.get(API_ENDPOINTS.authMe, SessionProfileSchema, { signal })
  } catch (error) {
    if (signal?.aborted) {
      throw error
    }
    // Only coerce explicit 401/403 auth responses into a cached GUEST profile.
    // Transient 5xx/network failures must reject so TanStack Query does NOT cache
    // an authenticated user as GUEST for staleTime (10m).
    if (error instanceof ApiClientError && (error.status === 401 || error.status === 403)) {
      return FALLBACK_GUEST_PROFILE
    }
    throw error
  }
}

export function registerAccount(input: RegisterInput): Promise<AuthActionMessageResponse> {
  return apiClient.post(API_ENDPOINTS.authRegister, AuthActionMessageResponseSchema, input)
}

export function loginWithPassword(input: LoginInput): Promise<SessionProfile> {
  return apiClient.post(API_ENDPOINTS.authLogin, SessionProfileSchema, input)
}

export function verifyEmailAccount(input: VerifyEmailInput): Promise<SessionProfile> {
  return apiClient.post(API_ENDPOINTS.authVerifyEmail, SessionProfileSchema, input)
}

export function resendVerificationEmail(input: ResendVerificationInput): Promise<AuthActionMessageResponse> {
  return apiClient.post(API_ENDPOINTS.authResendVerification, AuthActionMessageResponseSchema, input)
}

export function requestPasswordReset(input: ForgotPasswordInput): Promise<AuthActionMessageResponse> {
  return apiClient.post(API_ENDPOINTS.authForgotPassword, AuthActionMessageResponseSchema, input)
}

export function resetAccountPassword(input: ResetPasswordInput): Promise<AuthActionMessageResponse> {
  return apiClient.post(API_ENDPOINTS.authResetPassword, AuthActionMessageResponseSchema, input)
}

export async function logoutVisitorSession(): Promise<void> {
  try {
    await apiClient.post(API_ENDPOINTS.authLogout, z.unknown())
  } catch {
    // Even if the network request fails, proceed with local guest reset
  }
}

export function logoutAllUserSessions(): Promise<AuthActionMessageResponse> {
  return apiClient.post(API_ENDPOINTS.authLogoutAll, AuthActionMessageResponseSchema)
}

export function syncOnboardingProgress(input: OnboardingSyncInput): Promise<ExplorationProgress> {
  return apiClient.post(API_ENDPOINTS.userOnboardingSync, ExplorationProgressSchema, input)
}

export function visitorProfileQueryOptions() {
  return queryOptions({
    queryKey: VISITOR_PROFILE_QUERY_KEY,
    queryFn: ({ signal }) => fetchVisitorProfile(signal),
    staleTime: 1000 * 60 * 10,
  })
}

export function useVisitorProfile() {
  return useQuery(visitorProfileQueryOptions())
}

export function useRegisterMutation() {
  return useMutation({
    mutationFn: registerAccount,
  })
}

export function useLoginMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: loginWithPassword,
    onSuccess: (profile) => {
      applyAuthenticatedProfile(queryClient, profile)
    },
  })
}

export function useVerifyEmailMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: verifyEmailAccount,
    onSuccess: (profile) => {
      applyAuthenticatedProfile(queryClient, profile)
    },
  })
}

export function useResendVerificationMutation() {
  return useMutation({
    mutationFn: resendVerificationEmail,
  })
}

export function useForgotPasswordMutation() {
  return useMutation({
    mutationFn: requestPasswordReset,
  })
}

export function useResetPasswordMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: resetAccountPassword,
    onSuccess: () => {
      clearClientAuthState(queryClient, {
        profileQueryKey: VISITOR_PROFILE_QUERY_KEY,
        fallbackGuestProfile: FALLBACK_GUEST_PROFILE,
      })
      broadcastAuthSessionChange('logout')
    },
  })
}

export interface LogoutMutationOptions {
  /**
   * When logging out from a protected route, skip mutating the current page's query cache
   * before full-page navigation (`window.location.replace`) so neither the departing protected
   * page nor the landing page flickers between authenticated and guest UI states.
   */
  readonly skipCacheUpdate?: boolean
}

export function useLogoutMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (_options?: LogoutMutationOptions) => logoutVisitorSession(),
    onSuccess: (_data, options) => {
      clearClientAuthState(queryClient, {
        skipProfileReset: options?.skipCacheUpdate,
        profileQueryKey: VISITOR_PROFILE_QUERY_KEY,
        fallbackGuestProfile: FALLBACK_GUEST_PROFILE,
      })
      broadcastAuthSessionChange('logout')
    },
  })
}

export function useLogoutAllMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: logoutAllUserSessions,
    onSuccess: () => {
      clearClientAuthState(queryClient, {
        profileQueryKey: VISITOR_PROFILE_QUERY_KEY,
        fallbackGuestProfile: FALLBACK_GUEST_PROFILE,
      })
      broadcastAuthSessionChange('logout')
    },
  })
}

export function useSyncOnboardingMutation() {
  return useMutation({
    mutationFn: syncOnboardingProgress,
    onSuccess: (progress) => {
      explorationStore.getState().actions.hydrateFromServer(progress)
    },
  })
}
