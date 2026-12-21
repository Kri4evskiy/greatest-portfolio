// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createInitialNodeSnapshots, simulateRenderCommit } from '../lib/react-compiler-engine'

describe('react-compiler-engine', () => {
  it('auto-memoizes unrelated subtrees in compiler mode vs cascading all 6 nodes in legacy mode', () => {
    const initial = createInitialNodeSnapshots()

    const compilerResult = simulateRenderCommit(initial, 'counter', 'compiler', 1)
    expect(compilerResult.logEntry.renderedCount).toBe(2)
    expect(compilerResult.logEntry.skippedCount).toBe(4)
    expect(compilerResult.nextSnapshots['metrics-chart'].lastOutcome).toBe('skipped')

    const legacyResult = simulateRenderCommit(initial, 'counter', 'legacy', 1)
    expect(legacyResult.logEntry.renderedCount).toBe(6)
    expect(legacyResult.logEntry.skippedCount).toBe(0)
    expect(legacyResult.nextSnapshots['metrics-chart'].lastOutcome).toBe('rendered')
  })

  it('selectively opts out only MetricsChart when "use no memo" directive mode is active', () => {
    const initial = createInitialNodeSnapshots()
    const optOutResult = simulateRenderCommit(initial, 'counter', 'opt-out', 1)

    expect(optOutResult.logEntry.renderedCount).toBe(3)
    expect(optOutResult.logEntry.skippedCount).toBe(3)
    expect(optOutResult.nextSnapshots['metrics-chart'].lastOutcome).toBe('opt-out-rendered')
    expect(optOutResult.nextSnapshots['activity-feed'].lastOutcome).toBe('skipped')
  })

  it('scopes TanStack Query invalidation strictly to ActivityFeed and FeedItem in all modes', () => {
    const initial = createInitialNodeSnapshots()
    const queryResult = simulateRenderCommit(initial, 'query', 'legacy', 1)

    expect(queryResult.logEntry.renderedCount).toBe(2)
    expect(queryResult.logEntry.skippedCount).toBe(4)
    expect(queryResult.nextSnapshots['activity-feed'].lastOutcome).toBe('rendered')
    expect(queryResult.nextSnapshots['feed-item'].lastOutcome).toBe('rendered')
    expect(queryResult.nextSnapshots['app-shell'].lastOutcome).toBe('skipped')
  })
})
