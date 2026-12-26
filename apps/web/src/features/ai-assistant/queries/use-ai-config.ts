import { type AiPublicConfigResponse, AiPublicConfigResponseSchema, API_ENDPOINTS } from '@repo/shared-schemas'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/lib/api-client'

const AI_CONFIG_STALE_TIME_MS = 60_000

export function aiConfigQueryKey(isUnlocked: boolean) {
  return ['ai-config', isUnlocked] as const
}

export function fetchAiConfig(signal?: AbortSignal): Promise<AiPublicConfigResponse> {
  return apiClient.get(API_ENDPOINTS.aiConfig, AiPublicConfigResponseSchema, { signal })
}

export function aiConfigQueryOptions(isUnlocked: boolean, enabled: boolean) {
  return queryOptions({
    queryKey: aiConfigQueryKey(isUnlocked),
    queryFn: ({ signal }) => fetchAiConfig(signal),
    staleTime: AI_CONFIG_STALE_TIME_MS,
    enabled,
  })
}

export function useAiConfig(isUnlocked: boolean, enabled: boolean) {
  return useQuery(aiConfigQueryOptions(isUnlocked, enabled))
}
