import { describe, expect, it } from 'vitest'
import {
  applyTicksToCatalog,
  filterAndSortSkus,
  formatPriceUsd,
  generateSkuCatalog,
  generateSyntheticTickBatch,
  RingTickBuffer,
  resolveStockStatus,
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
})
