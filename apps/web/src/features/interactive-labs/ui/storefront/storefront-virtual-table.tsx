'use client'

import { Badge } from '@repo/ui'
import type { VirtualItem } from '@tanstack/react-virtual'
import { useTranslations } from 'next-intl'
import type { RefObject } from 'react'
import { formatPriceUsd, type SkuItem, type SkuStockStatus } from '../../lib/sku-catalog-engine'

interface StorefrontVirtualTableProps {
  readonly items: readonly SkuItem[]
  readonly totalCount: number
  readonly renderMode: 'optimized' | 'naive'
  readonly isComputing: boolean
  readonly frameTick: number
  readonly rowHeightPx: number
  readonly naiveDomCap: number
  readonly scrollContainerRef: RefObject<HTMLDivElement | null>
  readonly virtualRows: readonly VirtualItem[]
  readonly virtualTotalSize: number
  readonly naiveSlice: readonly SkuItem[]
  readonly stockLabels: Readonly<Record<SkuStockStatus, string>>
}

function getStockBadgeClass(status: SkuStockStatus): string {
  if (status === 'in_stock') return 'border-success/35 bg-success/10 text-success'
  if (status === 'low_stock') return 'border-warning/35 bg-warning/10 text-warning'
  return 'border-destructive/35 bg-destructive/10 text-destructive'
}

interface SkuRowProps {
  readonly item: SkuItem
  readonly currentTick: number
  readonly stockLabels: Readonly<Record<SkuStockStatus, string>>
}

function SkuRowContent({ item, currentTick, stockLabels }: SkuRowProps) {
  const isFresh = currentTick > 0 && currentTick - item.updatedTick <= 3 && item.deltaCents !== 0
  const isPriceUp = item.deltaCents > 0

  return (
    <div
      className={`grid h-full grid-cols-[6.5rem_minmax(0,1.4fr)_6.5rem_7rem_6.5rem_6.5rem] items-center gap-2 border-b border-border/50 px-3 text-xs transition-colors ${
        isFresh ? (isPriceUp ? 'bg-success/10' : 'bg-destructive/10') : 'hover:bg-surface-subtle/60'
      }`}
    >
      <span className="font-mono text-[11px] text-muted-foreground">{item.skuCode}</span>
      <span className="truncate font-medium text-foreground">{item.name}</span>
      <span className="truncate font-mono text-[11px] capitalize text-muted-foreground">{item.category}</span>
      <div className="flex items-center justify-end gap-1.5 font-mono">
        <span className="font-semibold text-foreground">{formatPriceUsd(item.priceCents)}</span>
        {item.deltaCents !== 0 ? (
          <span className={`text-[10px] ${isPriceUp ? 'text-success' : 'text-destructive'}`}>
            {isPriceUp ? '+' : ''}
            {(item.deltaCents / 100).toFixed(2)}
          </span>
        ) : null}
      </div>
      <span className="text-right font-mono text-[11px] text-foreground">{item.stock}</span>
      <div className="flex justify-end">
        <span
          className={`rounded-sm border px-1.5 py-0.5 font-mono text-[10px] ${getStockBadgeClass(item.stockStatus)}`}
        >
          {stockLabels[item.stockStatus]}
        </span>
      </div>
    </div>
  )
}

export function StorefrontVirtualTable({
  items,
  totalCount,
  renderMode,
  isComputing,
  frameTick,
  rowHeightPx,
  naiveDomCap,
  scrollContainerRef,
  virtualRows,
  virtualTotalSize,
  naiveSlice,
  stockLabels,
}: StorefrontVirtualTableProps) {
  const t = useTranslations('EngineeringLab.storefront')

  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
      <div className="flex items-center justify-between border-b border-border/70 bg-surface-subtle/60 px-3 py-2 font-mono text-[11px] text-muted-foreground">
        <span>
          {t('showingCount', {
            filtered: items.length.toLocaleString(),
            total: totalCount.toLocaleString(),
          })}
        </span>
        <Badge variant="outline" className="font-mono text-[10px]">
          {isComputing
            ? t('computing')
            : renderMode === 'optimized'
              ? '@tanstack/react-virtual + Worker + rAF'
              : `Unvirtualized DOM (${naiveDomCap.toLocaleString()} cap)`}
        </Badge>
      </div>

      <div className="grid grid-cols-[6.5rem_minmax(0,1.4fr)_6.5rem_7rem_6.5rem_6.5rem] gap-2 border-b border-border/80 bg-surface-subtle/40 px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
        <span>SKU</span>
        <span>{t('colProduct')}</span>
        <span>{t('colCategory')}</span>
        <span className="text-right">{t('colPrice')}</span>
        <span className="text-right">{t('colStock')}</span>
        <span className="text-right">{t('colStatus')}</span>
      </div>

      {items.length === 0 ? (
        <div className="flex h-48 items-center justify-center text-xs text-muted-foreground">{t('emptyFiltered')}</div>
      ) : renderMode === 'optimized' ? (
        <div ref={scrollContainerRef} className="h-[28rem] overflow-y-auto">
          <div
            style={{
              height: `${virtualTotalSize}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualRows.map((virtualRow) => {
              const item = items[virtualRow.index]
              if (!item) return null
              return (
                <div
                  key={item.id}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: `${virtualRow.size}px`,
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                >
                  <SkuRowContent item={item} currentTick={frameTick} stockLabels={stockLabels} />
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <div className="h-[28rem] overflow-y-auto">
          {naiveSlice.map((item) => (
            <div key={item.id} style={{ height: `${rowHeightPx}px` }}>
              <SkuRowContent item={item} currentTick={frameTick} stockLabels={stockLabels} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
