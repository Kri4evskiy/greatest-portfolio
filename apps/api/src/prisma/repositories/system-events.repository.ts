import { randomUUID } from 'node:crypto'
import { Logger } from '@nestjs/common'
import {
  type PaginatedSystemEventsResponse,
  type SystemEventLogItem,
  type SystemEventsQuery,
  TelemetryEventTypeEnum,
  VisitorRoleTypeEnum,
} from '@repo/shared-schemas'
import { isValidUuid } from '../../common/utils/uuid.util.js'
import type { Prisma } from '../../generated/prisma/client.js'
import type { PrismaClientAccessor } from '../prisma.types.js'

export const MAX_MEMORY_SYSTEM_EVENTS = 200

function toPublicSystemEventItem(
  id: string,
  eventType: string,
  payload: unknown,
  createdAt: Date,
): SystemEventLogItem | null {
  const parsedType = TelemetryEventTypeEnum.safeParse(eventType)
  if (!parsedType.success) {
    return null
  }

  const record =
    typeof payload === 'object' && payload !== null && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : null

  const message =
    typeof record?.message === 'string' && record.message.trim().length > 0 ? record.message : parsedType.data
  const parsedRole = VisitorRoleTypeEnum.safeParse(record?.actorRole)
  const actorRole = parsedRole.success ? parsedRole.data : undefined
  const slug = typeof record?.slug === 'string' && record.slug.trim().length > 0 ? record.slug : undefined

  return {
    id,
    type: parsedType.data,
    message,
    ...(actorRole ? { actorRole } : {}),
    ...(slug ? { slug } : {}),
    createdAt: createdAt.toISOString(),
  }
}

/**
 * Domain repository for `SystemEventLog` with bounded In-Memory cap (200) and cursor pagination.
 */
export class SystemEventsRepository {
  private readonly logger = new Logger(SystemEventsRepository.name)
  private readonly memoryEvents: SystemEventLogItem[] = []

  constructor(private readonly getClient: PrismaClientAccessor) {}

  getMemoryCount(): number {
    return this.memoryEvents.length
  }

  async logSystemEvent(eventType: string, payload: Record<string, unknown>): Promise<void> {
    const now = new Date()
    const eventId = isValidUuid(payload.id) ? payload.id : randomUUID()
    const inMemoryItem = toPublicSystemEventItem(eventId, eventType, payload, now)
    if (inMemoryItem) {
      this.memoryEvents.unshift(inMemoryItem)
      if (this.memoryEvents.length > MAX_MEMORY_SYSTEM_EVENTS) {
        this.memoryEvents.pop()
      }
    }

    const client = this.getClient()
    if (!client) {
      return
    }
    try {
      const jsonPayload = JSON.parse(JSON.stringify(payload)) as Prisma.InputJsonValue
      await client.systemEventLog.create({
        data: {
          id: eventId,
          eventType,
          payload: jsonPayload,
        },
      })
    } catch (err) {
      this.logger.warn(`Prisma logSystemEvent fallback: ${String(err)}`)
    }
  }

  async getCursorPaginatedSystemEvents(query: SystemEventsQuery): Promise<PaginatedSystemEventsResponse> {
    const client = this.getClient()
    if (client) {
      try {
        const rows = await client.systemEventLog.findMany({
          ...(query.eventType ? { where: { eventType: query.eventType } } : {}),
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: query.limit + 1,
          ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        })
        const hasMore = rows.length > query.limit
        const pageRows = hasMore ? rows.slice(0, query.limit) : rows
        const items = pageRows
          .map((row) => toPublicSystemEventItem(row.id, row.eventType, row.payload, row.createdAt))
          .filter((item): item is SystemEventLogItem => item !== null)
        const lastRow = pageRows.at(-1)
        return {
          items,
          limit: query.limit,
          hasMore,
          nextCursor: hasMore && lastRow ? lastRow.id : null,
        }
      } catch (err) {
        this.logger.warn(`Prisma getCursorPaginatedSystemEvents fallback: ${String(err)}`)
      }
    }

    const filteredEvents = query.eventType
      ? this.memoryEvents.filter((item) => item.type === query.eventType)
      : this.memoryEvents

    let startIndex = 0
    if (query.cursor) {
      const cursorIndex = filteredEvents.findIndex((item) => item.id === query.cursor)
      if (cursorIndex === -1) {
        return {
          items: [],
          limit: query.limit,
          hasMore: false,
          nextCursor: null,
        }
      }
      startIndex = cursorIndex + 1
    }

    const sliced = filteredEvents.slice(startIndex, startIndex + query.limit + 1)
    const hasMore = sliced.length > query.limit
    const items = hasMore ? sliced.slice(0, query.limit) : sliced
    return {
      items,
      limit: query.limit,
      hasMore,
      nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null,
    }
  }
}
