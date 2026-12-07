'use client'

import { API_ENDPOINTS, type SystemCapabilities, SystemCapabilitiesSchema } from '@repo/shared-schemas'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { apiClient } from '@/shared/lib/api-client'

export const SYSTEM_CAPABILITIES_QUERY_KEY = ['system', 'capabilities'] as const

export function fetchSystemCapabilities(signal?: AbortSignal): Promise<SystemCapabilities> {
  return apiClient.get(API_ENDPOINTS.capabilities, SystemCapabilitiesSchema, { signal })
}

export function systemCapabilitiesQueryOptions() {
  return queryOptions({
    queryKey: SYSTEM_CAPABILITIES_QUERY_KEY,
    queryFn: ({ signal }) => fetchSystemCapabilities(signal),
    staleTime: 1000 * 30,
  })
}

export function useSystemCapabilities() {
  return useQuery(systemCapabilitiesQueryOptions())
}
