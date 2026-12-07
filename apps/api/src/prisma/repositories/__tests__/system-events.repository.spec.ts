import { randomUUID } from 'node:crypto'
import { BadRequestException } from '@nestjs/common'
import { describe, expect, it, vi } from 'vitest'
import { MAX_MEMORY_SYSTEM_EVENTS, SystemEventsRepository } from '../system-events.repository.js'

describe('SystemEventsRepository (Cursor pagination & bounded memory cap)', () => {
  it('filters events by eventType, traverses cursors cleanly, and enforces MAX_MEMORY_SYSTEM_EVENTS = 200', async () => {
    const repo = new SystemEventsRepository(() => null)

    for (let i = 1; i <= MAX_MEMORY_SYSTEM_EVENTS + 5; i += 1) {
      await repo.logSystemEvent(i % 2 === 0 ? 'ARTICLE_VIEWED' : 'USER_AUTHENTICATED', {
        id: randomUUID(),
        message: `Event #${i}`,
        slug: i % 2 === 0 ? `article-${i}` : undefined,
      })
    }

    expect(repo.getMemoryCount()).toBe(MAX_MEMORY_SYSTEM_EVENTS)

    const page1 = await repo.getCursorPaginatedSystemEvents({ limit: 50 })
    const page2 = await repo.getCursorPaginatedSystemEvents({ limit: 50, cursor: page1.nextCursor ?? undefined })
    const page3 = await repo.getCursorPaginatedSystemEvents({ limit: 50, cursor: page2.nextCursor ?? undefined })
    const page4 = await repo.getCursorPaginatedSystemEvents({ limit: 50, cursor: page3.nextCursor ?? undefined })

    expect(page1.items[0]?.message).toBe('Event #205')
    expect(page1.hasMore).toBe(true)
    expect(page4.items).toHaveLength(50)
    expect(page4.hasMore).toBe(false)
    expect(page4.nextCursor).toBeNull()
    expect(page4.items.at(-1)?.message).toBe('Event #6')

    const viewedOnly = await repo.getCursorPaginatedSystemEvents({
      limit: 10,
      eventType: 'ARTICLE_VIEWED',
    })
    expect(viewedOnly.items).toHaveLength(10)
    expect(viewedOnly.items.every((item) => item.type === 'ARTICLE_VIEWED')).toBe(true)

    await expect(
      repo.getCursorPaginatedSystemEvents({
        limit: 10,
        cursor: randomUUID(),
      }),
    ).rejects.toThrow(BadRequestException)
  })

  it('throws BadRequestException on Prisma P2025 or missing cursor instead of masking with memory fallback', async () => {
    const mockClient = {
      systemEventLog: {
        findMany: vi
          .fn()
          .mockRejectedValueOnce({ code: 'P2025', message: 'Record to query does not exist' })
          .mockResolvedValueOnce([]),
        findUnique: vi.fn().mockResolvedValueOnce(null),
      },
    }
    const repo = new SystemEventsRepository(() => mockClient as never)

    await expect(
      repo.getCursorPaginatedSystemEvents({
        limit: 10,
        cursor: randomUUID(),
      }),
    ).rejects.toThrow(BadRequestException)

    // Prisma 7 returns [] when findMany({ cursor }) points to a non-existent row
    await expect(
      repo.getCursorPaginatedSystemEvents({
        limit: 10,
        cursor: randomUUID(),
      }),
    ).rejects.toThrow(BadRequestException)
    expect(mockClient.systemEventLog.findUnique).toHaveBeenCalledTimes(1)
  })

  it('prunes aged and overflow events in both In-Memory and Prisma modes', async () => {
    vi.useFakeTimers()
    try {
      const repo = new SystemEventsRepository(() => null)
      const oldDate = new Date('2026-11-20T10:00:00.000Z')
      const recentDate = new Date('2026-12-06T10:00:00.000Z')

      vi.setSystemTime(oldDate)
      await repo.logSystemEvent('USER_AUTHENTICATED', { message: 'Old event 1' })
      await repo.logSystemEvent('USER_AUTHENTICATED', { message: 'Old event 2' })

      vi.setSystemTime(recentDate)
      await repo.logSystemEvent('USER_AUTHENTICATED', { message: 'Recent event 1' })
      await repo.logSystemEvent('USER_AUTHENTICATED', { message: 'Recent event 2' })
      await repo.logSystemEvent('USER_AUTHENTICATED', { message: 'Recent event 3' })

      const removed = await repo.pruneSystemEvents({
        olderThan: new Date('2026-12-01T00:00:00.000Z'),
        maxRows: 2,
      })

      expect(removed).toBe(3)
      const remaining = await repo.getCursorPaginatedSystemEvents({ limit: 10 })
      expect(remaining.items.map((item) => item.message)).toEqual(['Recent event 3', 'Recent event 2'])
    } finally {
      vi.useRealTimers()
    }

    const boundaryDate = new Date('2026-12-04T00:00:00.000Z')
    const deleteMany = vi.fn().mockResolvedValueOnce({ count: 4 }).mockResolvedValueOnce({ count: 2 })
    const findMany = vi.fn().mockResolvedValue([{ id: 'boundary-id', createdAt: boundaryDate }])
    const prismaRepo = new SystemEventsRepository(
      () =>
        ({
          systemEventLog: { deleteMany, findMany },
        }) as never,
    )

    const prismaRemoved = await prismaRepo.pruneSystemEvents({
      olderThan: new Date('2026-12-01T00:00:00.000Z'),
      maxRows: 5_000,
    })
    expect(prismaRemoved).toBe(6)
    expect(deleteMany).toHaveBeenCalledTimes(2)
    expect(findMany).toHaveBeenCalledTimes(1)
  })
})
