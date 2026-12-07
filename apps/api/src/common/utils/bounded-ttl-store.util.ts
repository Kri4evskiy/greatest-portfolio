/**
 * Bounded in-memory TTL store with lazy expiry pruning and FIFO capacity eviction.
 * Used as a fallback guard when Redis is unconfigured or temporarily unavailable.
 */
export class BoundedTtlStore {
  private readonly entries = new Map<string, number>()

  constructor(
    private readonly maxEntries: number,
    private readonly nowMs: () => number = Date.now,
  ) {}

  get size(): number {
    return this.entries.size
  }

  isActive(key: string): boolean {
    const expiresAt = this.entries.get(key)
    if (expiresAt === undefined) {
      return false
    }
    if (expiresAt <= this.nowMs()) {
      this.entries.delete(key)
      return false
    }
    return true
  }

  set(key: string, ttlMs: number): void {
    const now = this.nowMs()
    if (!this.entries.has(key) && this.entries.size >= this.maxEntries) {
      this.evictOverflow(now)
    }
    this.entries.set(key, now + Math.max(0, ttlMs))
  }

  claim(key: string, ttlMs: number): boolean {
    if (this.isActive(key)) {
      return false
    }
    this.set(key, ttlMs)
    return true
  }

  delete(key: string): void {
    this.entries.delete(key)
  }

  clear(): void {
    this.entries.clear()
  }

  private evictOverflow(now: number): void {
    for (const [entryKey, expiresAt] of this.entries) {
      if (expiresAt <= now) {
        this.entries.delete(entryKey)
      }
    }
    while (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value
      if (oldestKey === undefined) {
        break
      }
      this.entries.delete(oldestKey)
    }
  }
}
