import { describe, expect, it } from 'vitest'
import { BoundedTtlStore } from '../bounded-ttl-store.util.js'

describe('BoundedTtlStore (claim, TTL expiry & FIFO eviction)', () => {
  it('claims unused keys, blocks active duplicates, and re-claims after TTL expires', () => {
    let fakeNow = 1_000_000
    const store = new BoundedTtlStore(5, () => fakeNow)

    expect(store.claim('k1', 60_000)).toBe(true)
    expect(store.isActive('k1')).toBe(true)
    expect(store.claim('k1', 60_000)).toBe(false)

    fakeNow += 60_000
    expect(store.isActive('k1')).toBe(false)
    expect(store.claim('k1', 60_000)).toBe(true)
  })

  it('prunes expired keys before evicting oldest FIFO entries at capacity', () => {
    let fakeNow = 10_000
    const store = new BoundedTtlStore(2, () => fakeNow)

    store.set('short', 1_000)
    store.set('long', 60_000)

    fakeNow += 2_000
    // Expired 'short' is pruned cleanly so 'long' stays active when 'fresh' enters
    expect(store.claim('fresh', 60_000)).toBe(true)
    expect(store.isActive('long')).toBe(true)
    expect(store.isActive('fresh')).toBe(true)

    // With both active, adding another key evicts oldest ('long') via FIFO
    expect(store.claim('newest', 60_000)).toBe(true)
    expect(store.isActive('long')).toBe(false)
    expect(store.isActive('fresh')).toBe(true)
    expect(store.isActive('newest')).toBe(true)
    expect(store.size).toBe(2)
  })
})
