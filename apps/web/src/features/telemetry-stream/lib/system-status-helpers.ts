import {
  LOCALE_METADATA,
  type SupportedLocale,
  type SystemCapabilities,
  type SystemEventLogItem,
  type TelemetryEvent,
  type TelemetryEventType,
} from '@repo/shared-schemas'

export type ArchitectureNodeId =
  | 'edge-proxy'
  | 'nestjs-api'
  | 'persistence'
  | 'telemetry-tcp'
  | 'redis-cache'
  | 'ai-assistant'
  | 's3-storage'
  | 'telegram-auth'

export interface ArchitectureNodeDescriptor {
  id: ArchitectureNodeId
  capabilityGated: boolean
  statusKind: 'online' | 'fallback' | 'gated'
  metaValue?: string | undefined
}

export function buildArchitectureNodes(
  capabilities: SystemCapabilities,
  totalEventsProcessed?: number,
): ArchitectureNodeDescriptor[] {
  const isPostgres = capabilities.persistence === 'postgresql'
  const isTcpMicroservice = capabilities.telemetryMode === 'tcp-microservice'

  return [
    {
      id: 'edge-proxy',
      capabilityGated: false,
      statusKind: 'online',
      metaValue: 'HS256 · next-intl',
    },
    {
      id: 'nestjs-api',
      capabilityGated: false,
      statusKind: 'online',
      metaValue: capabilities.mode.toUpperCase(),
    },
    {
      id: 'persistence',
      capabilityGated: false,
      statusKind: isPostgres ? 'online' : 'fallback',
      metaValue: isPostgres ? 'PostgreSQL' : 'In-Memory Store',
    },
    {
      id: 'telemetry-tcp',
      capabilityGated: false,
      statusKind: isTcpMicroservice ? 'online' : 'fallback',
      metaValue: isTcpMicroservice
        ? typeof totalEventsProcessed === 'number'
          ? `TCP :4001 · ${totalEventsProcessed}`
          : 'TCP :4001'
        : typeof totalEventsProcessed === 'number'
          ? `In-Process · ${totalEventsProcessed}`
          : 'In-Process Fallback',
    },
    {
      id: 'redis-cache',
      capabilityGated: !capabilities.integrations.redisCache,
      statusKind: capabilities.integrations.redisCache ? 'online' : 'gated',
      metaValue: capabilities.integrations.redisCache ? 'REDIS_URL' : 'In-Memory Throttler',
    },
    {
      id: 'ai-assistant',
      capabilityGated: !capabilities.integrations.aiAssistant,
      statusKind: capabilities.integrations.aiAssistant ? 'online' : 'gated',
      metaValue: capabilities.integrations.aiAssistant ? 'Multi-Provider LLM' : 'Local Fallback',
    },
    {
      id: 's3-storage',
      capabilityGated: !capabilities.integrations.s3ObjectStorage,
      statusKind: capabilities.integrations.s3ObjectStorage ? 'online' : 'gated',
      metaValue: capabilities.integrations.s3ObjectStorage ? 'R2 / MinIO' : 'Local SSG / FS',
    },
    {
      id: 'telegram-auth',
      capabilityGated: !capabilities.integrations.telegramBotAuth,
      statusKind: capabilities.integrations.telegramBotAuth ? 'online' : 'gated',
      metaValue: capabilities.integrations.telegramBotAuth ? 'Bot Webhook / Poll' : 'Email + JWT Auth',
    },
  ]
}

export function truncateUuid(uuid: string): string {
  if (uuid.length <= 14) {
    return uuid
  }
  return `${uuid.slice(0, 8)}…${uuid.slice(-4)}`
}

export function formatSystemTimestamp(iso: string, locale: SupportedLocale): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return iso
  }

  return new Intl.DateTimeFormat(LOCALE_METADATA[locale].intlLocale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    day: '2-digit',
    month: 'short',
  }).format(date)
}

export function getTelemetryEventBadgeVariant(type: TelemetryEventType): 'info' | 'success' | 'core' | 'outline' {
  switch (type) {
    case 'USER_AUTHENTICATED':
      return 'info'
    case 'ARTICLE_VIEWED':
      return 'core'
    case 'ARTICLE_HELPFUL':
      return 'success'
    case 'SYSTEM_HEARTBEAT':
      return 'outline'
  }
}

export function toSystemEventLogItem(event: TelemetryEvent): SystemEventLogItem {
  return {
    id: event.id,
    type: event.type,
    message: event.message,
    ...(event.actorRole ? { actorRole: event.actorRole } : {}),
    ...(event.slug ? { slug: event.slug } : {}),
    createdAt: event.timestamp,
  }
}

export function mergeLiveEventsWithPages(
  liveEvents: readonly TelemetryEvent[],
  pagesItems: readonly SystemEventLogItem[],
  eventTypeFilter?: TelemetryEventType | undefined,
): { items: SystemEventLogItem[]; liveIds: Set<string> } {
  const liveIds = new Set<string>()
  const seenIds = new Set<string>()
  const merged: SystemEventLogItem[] = []

  for (const liveEvent of liveEvents) {
    if (eventTypeFilter && liveEvent.type !== eventTypeFilter) {
      continue
    }
    if (seenIds.has(liveEvent.id)) {
      continue
    }
    seenIds.add(liveEvent.id)
    liveIds.add(liveEvent.id)
    merged.push(toSystemEventLogItem(liveEvent))
  }

  for (const item of pagesItems) {
    if (seenIds.has(item.id)) {
      continue
    }
    seenIds.add(item.id)
    merged.push(item)
  }

  return { items: merged, liveIds }
}

export function computeOffsetPagination(total: number, limit: number, offset: number) {
  const safeLimit = Math.max(1, limit)
  const totalPages = Math.max(1, Math.ceil(total / safeLimit))
  const currentPage = Math.min(totalPages, Math.floor(offset / safeLimit) + 1)
  const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1)

  return {
    currentPage,
    totalPages,
    pageNumbers,
  }
}
