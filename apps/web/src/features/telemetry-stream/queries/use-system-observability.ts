'use client'

import {
  type AdminFinopsProvider,
  type AdminFinopsTabResponse,
  AdminFinopsTabResponseSchema,
  API_ENDPOINTS,
  type PaginatedSystemEventsResponse,
  PaginatedSystemEventsResponseSchema,
  type SystemCapabilities,
  SystemCapabilitiesSchema,
  type TelemetryAdminDiagnostics,
  TelemetryAdminDiagnosticsSchema,
  type TelemetryEventType,
  type TelemetryStatsResponse,
  TelemetryStatsResponseSchema,
} from '@repo/shared-schemas'
import {
  infiniteQueryOptions,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { apiClient } from '@/shared/lib/api-client'

export const SYSTEM_CAPABILITIES_QUERY_KEY = ['system', 'capabilities'] as const
export const TELEMETRY_STATS_QUERY_KEY = ['telemetry', 'stats'] as const
export const TELEMETRY_EVENTS_QUERY_KEY = ['telemetry', 'events'] as const
export const TELEMETRY_ADMIN_DIAGNOSTICS_QUERY_KEY = ['telemetry', 'admin-diagnostics'] as const
export const ADMIN_FINOPS_QUERY_KEY = ['admin', 'finops'] as const

export interface FetchPaginatedTelemetryEventsParams {
  limit: number
  cursor?: string | undefined
  eventType?: TelemetryEventType | undefined
}

export interface UsePaginatedTelemetryEventsParams {
  limit?: number
  eventType?: TelemetryEventType | undefined
}

export function fetchSystemCapabilities(signal?: AbortSignal): Promise<SystemCapabilities> {
  return apiClient.get(API_ENDPOINTS.capabilities, SystemCapabilitiesSchema, { signal })
}

export function fetchTelemetryStats(signal?: AbortSignal): Promise<TelemetryStatsResponse> {
  return apiClient.get(API_ENDPOINTS.telemetryStats, TelemetryStatsResponseSchema, { signal })
}

export function fetchPaginatedTelemetryEvents(
  params: FetchPaginatedTelemetryEventsParams,
  signal?: AbortSignal,
): Promise<PaginatedSystemEventsResponse> {
  return apiClient.get(API_ENDPOINTS.telemetryEvents, PaginatedSystemEventsResponseSchema, {
    signal,
    params: {
      limit: params.limit,
      cursor: params.cursor,
      eventType: params.eventType,
    },
  })
}

export function systemCapabilitiesQueryOptions() {
  return queryOptions({
    queryKey: SYSTEM_CAPABILITIES_QUERY_KEY,
    queryFn: ({ signal }) => fetchSystemCapabilities(signal),
    staleTime: 1000 * 30,
  })
}

export function telemetryStatsQueryOptions() {
  return queryOptions({
    queryKey: TELEMETRY_STATS_QUERY_KEY,
    queryFn: ({ signal }) => fetchTelemetryStats(signal),
    staleTime: 1000 * 15,
  })
}

export function paginatedTelemetryEventsQueryOptions(params: UsePaginatedTelemetryEventsParams = {}) {
  const limit = params.limit ?? 8

  return infiniteQueryOptions({
    queryKey: [...TELEMETRY_EVENTS_QUERY_KEY, { limit, eventType: params.eventType ?? null }] as const,
    queryFn: ({ pageParam, signal }) =>
      fetchPaginatedTelemetryEvents(
        {
          limit,
          cursor: pageParam ?? undefined,
          eventType: params.eventType,
        },
        signal,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? (lastPage.nextCursor ?? undefined) : undefined),
    staleTime: 1000 * 15,
  })
}

export function fetchAdminDiagnostics(signal?: AbortSignal): Promise<TelemetryAdminDiagnostics> {
  return apiClient.get(API_ENDPOINTS.telemetryAdminDiagnostics, TelemetryAdminDiagnosticsSchema, { signal })
}

export function fetchAdminFinopsTab(
  provider: AdminFinopsProvider,
  options?: { refresh?: boolean | undefined; signal?: AbortSignal | undefined },
): Promise<AdminFinopsTabResponse> {
  return apiClient.get(API_ENDPOINTS.adminFinopsProvider, AdminFinopsTabResponseSchema, {
    pathParams: { provider },
    ...(options?.refresh ? { params: { refresh: '1' } } : {}),
    ...(options?.signal ? { signal: options.signal } : {}),
  })
}

export function useAdminDiagnostics(enabled: boolean) {
  return useQuery({
    queryKey: TELEMETRY_ADMIN_DIAGNOSTICS_QUERY_KEY,
    queryFn: ({ signal }) => fetchAdminDiagnostics(signal),
    enabled,
    staleTime: 1000 * 15,
    retry: false,
  })
}

export function adminFinopsTabQueryOptions(provider: AdminFinopsProvider, enabled: boolean) {
  return queryOptions({
    queryKey: [...ADMIN_FINOPS_QUERY_KEY, provider] as const,
    queryFn: ({ signal }) => fetchAdminFinopsTab(provider, { signal }),
    enabled,
    staleTime: 1000 * 60 * 5,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
}

/**
 * Lazy per-tab Admin Cloud FinOps query.
 * Strictly disabled for non-ADMIN roles and inactive tabs (Zero Idle Polling).
 */
export function useAdminFinopsTab(provider: AdminFinopsProvider, enabled: boolean) {
  return useQuery(adminFinopsTabQueryOptions(provider, enabled))
}

export function useRefreshAdminFinopsMutation(provider: AdminFinopsProvider) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => fetchAdminFinopsTab(provider, { refresh: true }),
    onSuccess: (fresh) => {
      queryClient.setQueryData([...ADMIN_FINOPS_QUERY_KEY, provider], fresh)
    },
  })
}

export function useSystemCapabilities() {
  return useQuery(systemCapabilitiesQueryOptions())
}

export function useTelemetryStats() {
  return useQuery(telemetryStatsQueryOptions())
}

export function usePaginatedTelemetryEvents(params: UsePaginatedTelemetryEventsParams = {}) {
  return useInfiniteQuery(paginatedTelemetryEventsQueryOptions(params))
}
