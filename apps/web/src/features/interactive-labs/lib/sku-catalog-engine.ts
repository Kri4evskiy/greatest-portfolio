export const SKU_CATEGORIES = ['electronics', 'audio', 'wearables', 'compute', 'networking'] as const
export type SkuCategory = (typeof SKU_CATEGORIES)[number]

export const SKU_STOCK_STATUSES = ['in_stock', 'low_stock', 'out_of_stock'] as const
export type SkuStockStatus = (typeof SKU_STOCK_STATUSES)[number]

export type SkuSortBy = 'id' | 'price_asc' | 'price_desc' | 'stock_asc'

export interface SkuItem {
  readonly id: number
  readonly skuCode: string
  readonly name: string
  readonly category: SkuCategory
  priceCents: number
  stock: number
  stockStatus: SkuStockStatus
  deltaCents: number
  updatedTick: number
}

export interface SkuFilterCriteria {
  readonly query: string
  readonly category: SkuCategory | 'all'
  readonly stockStatus: SkuStockStatus | 'all'
  readonly sortBy: SkuSortBy
}

export interface SkuPriceTick {
  readonly id: number
  readonly priceCents: number
  readonly deltaCents: number
  readonly stock: number
  readonly stockStatus: SkuStockStatus
}

const BRANDS = ['Aether', 'Kinetix', 'Vortex', 'Nordic', 'Helios', 'Pulse', 'Stratos', 'Vertex'] as const
const ADJECTIVES = ['Pro', 'Ultra', 'Air', 'Studio', 'Edge', 'Core', 'Prime', 'Mini'] as const
const NOUNS_BY_CATEGORY: Readonly<Record<SkuCategory, readonly string[]>> = {
  electronics: ['Display 4K', 'Dock USB4', 'Power Hub', 'Controller'],
  audio: ['Monitor ANC', 'DAC Amp', 'Studio Mic', 'Soundbar'],
  wearables: ['Smart Ring', 'Chrono Watch', 'Fitness Band', 'AR Glass'],
  compute: ['Workstation', 'NVMe Array', 'Mini Node', 'GPU Blade'],
  networking: ['Wi-Fi 7 Mesh', '10GbE Switch', 'PoE Gateway', 'Fiber NIC'],
}

/**
 * Mulberry32 deterministic PRNG so catalog generation is fast, reproducible,
 * and free of crypto overhead for 50 000+ synthetic rows.
 */
function createPrng(initialSeed: number): () => number {
  let state = initialSeed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function resolveStockStatus(stock: number): SkuStockStatus {
  if (stock <= 0) return 'out_of_stock'
  if (stock <= 12) return 'low_stock'
  return 'in_stock'
}

export function generateSkuCatalog(count: number, seed = 42): SkuItem[] {
  const safeCount = Math.max(0, Math.min(100_000, Math.floor(count)))
  const rand = createPrng(seed)
  const items: SkuItem[] = new Array(safeCount)

  for (let i = 0; i < safeCount; i++) {
    const category = SKU_CATEGORIES[i % SKU_CATEGORIES.length] ?? 'electronics'
    const nouns = NOUNS_BY_CATEGORY[category]
    const brand = BRANDS[Math.floor(rand() * BRANDS.length)] ?? 'Aether'
    const noun = nouns[Math.floor(rand() * nouns.length)] ?? 'Module'
    const adjective = ADJECTIVES[Math.floor(rand() * ADJECTIVES.length)] ?? 'Pro'

    // Price between $19.00 and $2,499.00 in integer cents
    const priceCents = 1900 + Math.floor(rand() * 248_000)
    // Skew stock so ~8% are out of stock, ~18% low stock, rest healthy
    const stockRoll = rand()
    const stock = stockRoll < 0.08 ? 0 : stockRoll < 0.26 ? 1 + Math.floor(rand() * 12) : 13 + Math.floor(rand() * 480)

    items[i] = {
      id: i,
      skuCode: `SKU-${String(i + 1).padStart(5, '0')}`,
      name: `${brand} ${noun} ${adjective}`,
      category,
      priceCents,
      stock,
      stockStatus: resolveStockStatus(stock),
      deltaCents: 0,
      updatedTick: 0,
    }
  }

  return items
}

export function filterAndSortSkus(items: readonly SkuItem[], criteria: SkuFilterCriteria): SkuItem[] {
  const normalizedQuery = criteria.query.trim().toLowerCase()
  const hasQuery = normalizedQuery.length > 0

  const filtered: SkuItem[] = []
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (!item) continue
    if (criteria.category !== 'all' && item.category !== criteria.category) continue
    if (criteria.stockStatus !== 'all' && item.stockStatus !== criteria.stockStatus) continue
    if (hasQuery) {
      const matchesCode = item.skuCode.toLowerCase().includes(normalizedQuery)
      const matchesName = item.name.toLowerCase().includes(normalizedQuery)
      if (!matchesCode && !matchesName) continue
    }
    filtered.push(item)
  }

  if (criteria.sortBy === 'price_asc') {
    filtered.sort((a, b) => a.priceCents - b.priceCents || a.id - b.id)
  } else if (criteria.sortBy === 'price_desc') {
    filtered.sort((a, b) => b.priceCents - a.priceCents || a.id - b.id)
  } else if (criteria.sortBy === 'stock_asc') {
    filtered.sort((a, b) => a.stock - b.stock || a.id - b.id)
  } else {
    filtered.sort((a, b) => a.id - b.id)
  }

  return filtered
}

/**
 * Generates a deterministic batch of synthetic price/stock updates targeting
 * active SKU indices, simulating a high-frequency market/inventory firehose.
 */
export function generateSyntheticTickBatch(
  catalog: readonly SkuItem[],
  batchSize: number,
  seed: number,
): SkuPriceTick[] {
  const total = catalog.length
  if (total === 0 || batchSize <= 0) return []

  const rand = createPrng(seed)
  const ticks: SkuPriceTick[] = new Array(batchSize)

  for (let i = 0; i < batchSize; i++) {
    // Bias 60% of ticks toward the first 250 items so live updates are clearly visible in the viewport
    const targetIndex = rand() < 0.6 ? Math.floor(rand() * Math.min(total, 250)) : Math.floor(rand() * total)
    const item = catalog[targetIndex]
    if (!item) continue

    const deltaCents = Math.floor((rand() - 0.5) * 1400) // -$7.00 to +$7.00
    const nextPriceCents = Math.max(900, item.priceCents + deltaCents)
    const stockDelta = Math.floor(rand() * 7) - 3 // -3..+3
    const nextStock = Math.max(0, item.stock + stockDelta)

    ticks[i] = {
      id: item.id,
      priceCents: nextPriceCents,
      deltaCents: nextPriceCents - item.priceCents,
      stock: nextStock,
      stockStatus: resolveStockStatus(nextStock),
    }
  }

  return ticks
}

/**
 * Bounded Ring Buffer that absorbs high-frequency stream events (e.g. 5 000 events/s)
 * and coalesces duplicate SKU updates into a single per-frame Map on `requestAnimationFrame`.
 */
export class RingTickBuffer {
  private readonly slots: Array<SkuPriceTick | undefined>
  private readonly capacity: number
  private writeIndex = 0
  private count = 0
  private ingestedCount = 0
  private overflowDrops = 0

  constructor(capacity = 2048) {
    this.capacity = Math.max(16, Math.floor(capacity))
    this.slots = new Array(this.capacity)
  }

  push(tick: SkuPriceTick): void {
    this.slots[this.writeIndex] = tick
    this.writeIndex = (this.writeIndex + 1) % this.capacity
    this.ingestedCount += 1
    if (this.count < this.capacity) {
      this.count += 1
    } else {
      this.overflowDrops += 1
    }
  }

  pushBatch(ticks: readonly SkuPriceTick[]): void {
    for (let i = 0; i < ticks.length; i++) {
      const tick = ticks[i]
      if (tick) {
        this.push(tick)
      }
    }
  }

  /**
   * Drains buffered ticks into a Map keyed by `sku.id`, keeping only the newest tick per SKU
   * for the upcoming animation frame (last-write-wins coalescing).
   */
  flushCoalesced(): { updates: Map<number, SkuPriceTick>; drained: number; coalesced: number } {
    const updates = new Map<number, SkuPriceTick>()
    const drained = this.count
    if (drained === 0) {
      return { updates, drained: 0, coalesced: 0 }
    }

    const startIndex = (this.writeIndex - drained + this.capacity) % this.capacity
    for (let i = 0; i < drained; i++) {
      const slot = this.slots[(startIndex + i) % this.capacity]
      if (slot) {
        updates.set(slot.id, slot)
      }
    }

    this.count = 0
    this.writeIndex = 0
    return {
      updates,
      drained,
      coalesced: Math.max(0, drained - updates.size),
    }
  }

  getStats(): { ingestedCount: number; overflowDrops: number; buffered: number; capacity: number } {
    return {
      ingestedCount: this.ingestedCount,
      overflowDrops: this.overflowDrops,
      buffered: this.count,
      capacity: this.capacity,
    }
  }

  reset(): void {
    this.writeIndex = 0
    this.count = 0
    this.ingestedCount = 0
    this.overflowDrops = 0
    this.slots.fill(undefined)
  }
}

export function applyTicksToCatalog(
  items: readonly SkuItem[],
  updates: ReadonlyMap<number, SkuPriceTick>,
  tickVersion: number,
): number {
  if (updates.size === 0) return 0
  let applied = 0
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (!item) continue
    const tick = updates.get(item.id)
    if (!tick) continue
    item.priceCents = tick.priceCents
    item.deltaCents = tick.deltaCents
    item.stock = tick.stock
    item.stockStatus = tick.stockStatus
    item.updatedTick = tickVersion
    applied += 1
  }
  return applied
}

export function formatPriceUsd(priceCents: number): string {
  return `$${(priceCents / 100).toFixed(2)}`
}
