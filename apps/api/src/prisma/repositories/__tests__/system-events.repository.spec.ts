import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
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

    const unknownCursor = await repo.getCursorPaginatedSystemEvents({
      limit: 10,
      cursor: randomUUID(),
    })
    expect(unknownCursor).toEqual({
      items: [],
      limit: 10,
      hasMore: false,
      nextCursor: null,
    })
  })
})
