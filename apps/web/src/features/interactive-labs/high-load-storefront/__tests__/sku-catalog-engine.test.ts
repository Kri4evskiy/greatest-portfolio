// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import {
  applyTicksToCatalog,
  applyTicksToCatalogById,
  filterAndSortSkuIds,
  filterAndSortSkus,
  formatPriceUsd,
  generateSkuCatalog,
  generateSyntheticTickBatch,
  packTicksToInt32Array,
  RingTickBuffer,
  resolveStockStatus,
  StorefrontCatalogStore,
  TICK_STRIDE,
  unpackTicksFromInt32Array,
} from '../lib/sku-catalog-engine'

describe('sku-catalog-engine', () => {
  it('generates deterministic 10 000+ SKU catalogs with valid codes, categories, and prices', () => {
    const first = generateSkuCatalog(10_000, 42)
    const second = generateSkuCatalog(10_000, 42)

    expect(first).toHaveLength(10_000)
    expect(first[0]?.skuCode).toBe('SKU-00001')
    expect(first[9_999]?.skuCode).toBe('SKU-10000')
    expect(first[123]).toEqual(second[123])
    expect(first.every((item) => item.priceCents >= 1900 && item.stock >= 0)).toBe(true)
  })

  it('filters by faceted category, stock status, and query and sorts deterministically', () => {
    const catalog = generateSkuCatalog(500, 7)

    const filtered = filterAndSortSkus(catalog, {
      query: 'SKU-00',
      category: 'audio',
      stockStatus: 'in_stock',
      sortBy: 'price_desc',
    })

    expect(filtered.length).toBeGreaterThan(0)
    expect(filtered.every((item) => item.category === 'audio' && item.stockStatus === 'in_stock')).toBe(true)

    for (let i = 1; i < filtered.length; i++) {
      const prev = filtered[i - 1]
      const curr = filtered[i]
      if (prev && curr) {
        expect(prev.priceCents).toBeGreaterThanOrEqual(curr.priceCents)
      }
    }
  })

  it('coalesces duplicate SKU updates in RingTickBuffer and tracks bounded overflow', () => {
    const buffer = new RingTickBuffer(16)

    // Push 20 updates into a 16-slot ring buffer targeting only 4 unique SKUs
    for (let i = 0; i < 20; i++) {
      buffer.push({
        id: i % 4,
        priceCents: 5000 + i * 100,
        deltaCents: 100,
        stock: 10 + i,
        stockStatus: resolveStockStatus(10 + i),
      })
    }

    const statsBeforeFlush = buffer.getStats()
    expect(statsBeforeFlush.ingestedCount).toBe(20)
    expect(statsBeforeFlush.overflowDrops).toBe(4)
    expect(statsBeforeFlush.buffered).toBe(16)

    const { updates, drained, coalesced } = buffer.flushCoalesced()
    expect(drained).toBe(16)
    expect(updates.size).toBe(4)
    expect(coalesced).toBe(12)
    // Last-write-wins: for id=3, latest push was i=19 => priceCents = 6900
    expect(updates.get(3)?.priceCents).toBe(6900)
  })

  it('applies synthetic tick batches to catalog items and formats USD prices', () => {
    const catalog = generateSkuCatalog(200, 99)
    const ticks = generateSyntheticTickBatch(catalog, 50, 123)
    const buffer = new RingTickBuffer(128)
    buffer.pushBatch(ticks)

    const { updates } = buffer.flushCoalesced()
    const applied = applyTicksToCatalog(catalog, updates, 5)

    expect(applied).toBe(updates.size)
    expect(applied).toBeGreaterThan(0)
    expect(formatPriceUsd(19995)).toBe('$199.95')
  })

  it('returns matching Int32Array IDs in filterAndSortSkuIds', () => {
    const catalog = generateSkuCatalog(400, 11)
    const criteria = {
      query: 'SKU-00',
      category: 'compute' as const,
      stockStatus: 'all' as const,
      sortBy: 'price_asc' as const,
    }

    const expectedItems = filterAndSortSkus(catalog, criteria)
    const ids = filterAndSortSkuIds(catalog, criteria)

    expect(ids).toBeInstanceOf(Int32Array)
    expect(Array.from(ids)).toEqual(expectedItems.map((item) => item.id))
  })

  it('packs and unpacks ticks via Int32Array round-trip with derived stockStatus', () => {
    const ticks = [
      { id: 0, priceCents: 1299, deltaCents: -100, stock: 0, stockStatus: 'out_of_stock' as const },
      { id: 15, priceCents: 4999, deltaCents: 250, stock: 5, stockStatus: 'low_stock' as const },
      { id: 42, priceCents: 19900, deltaCents: 0, stock: 80, stockStatus: 'in_stock' as const },
    ]

    const packed = packTicksToInt32Array(ticks)
    expect(packed).toBeInstanceOf(Int32Array)
    expect(packed).toHaveLength(ticks.length * TICK_STRIDE)

    const unpacked = unpackTicksFromInt32Array(packed)
    expect(unpacked).toEqual(ticks)
  })

  it('updates matching items in O(U) via applyTicksToCatalogById and ignores out-of-bounds IDs', () => {
    const catalog = generateSkuCatalog(20, 5)
    const updates = new Map([
      [3, { id: 3, priceCents: 7777, deltaCents: 500, stock: 2, stockStatus: 'low_stock' as const }],
      [999, { id: 999, priceCents: 1000, deltaCents: 0, stock: 1, stockStatus: 'low_stock' as const }],
    ])

    const applied = applyTicksToCatalogById(catalog, updates, 9)
    expect(applied).toBe(1)
    expect(catalog[3]?.priceCents).toBe(7777)
    expect(catalog[3]?.stockStatus).toBe('low_stock')
    expect(catalog[3]?.updatedTick).toBe(9)
  })

  it('isolates immutable per-row updates and flash expiration in StorefrontCatalogStore', () => {
    const catalog = generateSkuCatalog(10, 3)
    const store = new StorefrontCatalogStore()
    store.setCatalog(catalog)

    const row1Listener = vi.fn()
    const row2Listener = vi.fn()
    const unsub1 = store.subscribeRow(1, row1Listener)
    const unsub2 = store.subscribeRow(2, row2Listener)

    const snap1Initial = store.getRowSnapshot(1)
    expect(snap1Initial).toBe(store.getRowSnapshot(1))

    // Update only SKU 1 at tick 1
    store.applyTicks(
      new Map([[1, { id: 1, priceCents: 8888, deltaCents: 120, stock: 9, stockStatus: 'low_stock' as const }]]),
      1,
    )

    const snap1Updated = store.getRowSnapshot(1)
    expect(snap1Updated?.item.priceCents).toBe(8888)
    expect(snap1Updated?.item).not.toBe(snap1Initial?.item)
    expect(snap1Updated?.isFresh).toBe(true)
    expect(row1Listener).toHaveBeenCalledTimes(1)
    expect(row2Listener).toHaveBeenCalledTimes(0)

    // Advance past FLASH_DURATION_TICKS (3) => isFresh resets to false
    store.applyTicks(new Map(), 5)
    expect(store.getRowSnapshot(1)?.isFresh).toBe(false)
    expect(row1Listener).toHaveBeenCalledTimes(2)
    expect(row2Listener).toHaveBeenCalledTimes(0)

    // Fresh update + clearFlashes
    store.applyTicks(
      new Map([[2, { id: 2, priceCents: 5555, deltaCents: -50, stock: 40, stockStatus: 'in_stock' as const }]]),
      6,
    )
    expect(store.getRowSnapshot(2)?.isFresh).toBe(true)
    store.clearFlashes()
    expect(store.getRowSnapshot(2)?.isFresh).toBe(false)

    unsub1()
    unsub2()
  })
})
