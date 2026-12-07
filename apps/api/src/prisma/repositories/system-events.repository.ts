import { randomUUID } from 'node:crypto'
import { BadRequestException, Logger } from '@nestjs/common'
import {
  type PaginatedSystemEventsResponse,
  RoleEnum,
  type SystemEventLogItem,
  type SystemEventsQuery,
  TelemetryEventTypeEnum,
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
  const parsedRole = RoleEnum.safeParse(record?.actorRole)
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

function getPrismaErrorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code
    return typeof code === 'string' ? code : null
  }
  return null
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
        if (query.cursor && rows.length === 0) {
          const cursorExists = await client.systemEventLog.findUnique({
            where: { id: query.cursor },
            select: { id: true },
          })
          if (!cursorExists) {
            throw new BadRequestException('Invalid or expired pagination cursor')
          }
        }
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
        if (err instanceof BadRequestException) {
          throw err
        }
        if (getPrismaErrorCode(err) === 'P2025') {
          throw new BadRequestException('Invalid or expired pagination cursor')
        }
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
        throw new BadRequestException('Invalid or expired pagination cursor')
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

  async pruneSystemEvents(options: { olderThan: Date; maxRows: number }): Promise<number> {
    const client = this.getClient()
    const safeMaxRows = Math.max(0, options.maxRows)

    if (client) {
      const aged = await client.systemEventLog.deleteMany({
        where: {
          createdAt: { lt: options.olderThan },
        },
      })

      let overflowCount = 0
      const boundaryRows = await client.systemEventLog.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: safeMaxRows,
        take: 1,
        select: { id: true, createdAt: true },
      })
      const boundary = boundaryRows[0]
      if (boundary) {
        const overflow = await client.systemEventLog.deleteMany({
          where: {
            OR: [
              { createdAt: { lt: boundary.createdAt } },
              { createdAt: boundary.createdAt, id: { lte: boundary.id } },
            ],
          },
        })
        overflowCount = overflow.count
      }

      return aged.count + overflowCount
    }

    const initialLength = this.memoryEvents.length
    const cutoffMs = options.olderThan.getTime()
    const retained = this.memoryEvents.filter((item) => Date.parse(item.createdAt) >= cutoffMs).slice(0, safeMaxRows)
    this.memoryEvents.length = 0
    this.memoryEvents.push(...retained)
    return Math.max(0, initialLength - this.memoryEvents.length)
  }
}
