'use client'

import { Badge } from '@repo/ui'
import type { VirtualItem } from '@tanstack/react-virtual'
import { useTranslations } from 'next-intl'
import { type RefObject, useSyncExternalStore } from 'react'
import {
  formatPriceUsd,
  type SkuItem,
  type SkuStockStatus,
  type StorefrontCatalogStore,
} from '../lib/sku-catalog-engine'

interface StorefrontVirtualTableProps {
  readonly filteredIds: Int32Array
  readonly catalogStore: StorefrontCatalogStore
  readonly naiveSlice: readonly SkuItem[]
  readonly naiveFilteredCount: number
  readonly naiveTick: number
  readonly totalCount: number
  readonly renderMode: 'optimized' | 'naive'
  readonly isComputing: boolean
  readonly rowHeightPx: number
  readonly naiveDomCap: number
  readonly scrollContainerRef: RefObject<HTMLDivElement | null>
  readonly virtualRows: readonly VirtualItem[]
  readonly virtualTotalSize: number
  readonly stockLabels: Readonly<Record<SkuStockStatus, string>>
}

function getStockBadgeVariant(status: SkuStockStatus): 'success' | 'warning' | 'destructive' {
  if (status === 'in_stock') return 'success'
  if (status === 'low_stock') return 'warning'
  return 'destructive'
}

interface SkuRowViewProps {
  readonly item: SkuItem
  readonly isFresh: boolean
  readonly stockLabels: Readonly<Record<SkuStockStatus, string>>
}

function SkuRowView({ item, isFresh, stockLabels }: SkuRowViewProps) {
  const isPriceUp = item.deltaCents > 0

  return (
    <div
      className={`grid h-full grid-cols-[6.5rem_minmax(0,1.4fr)_6.5rem_7rem_6.5rem_6.5rem] items-center gap-2 border-b border-border/50 px-3 text-xs transition-colors ${
        isFresh ? (isPriceUp ? 'bg-success/10' : 'bg-destructive/10') : 'hover:bg-surface-subtle/60'
      }`}
    >
      <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{item.skuCode}</span>
      <span className="truncate font-medium text-foreground">{item.name}</span>
      <span className="truncate font-mono text-[11px] capitalize text-muted-foreground">{item.category}</span>
      <div className="flex items-center justify-end gap-1.5 font-mono tabular-nums">
        <span className="font-semibold text-foreground">{formatPriceUsd(item.priceCents)}</span>
        {item.deltaCents !== 0 ? (
          <span className={`text-[10px] ${isPriceUp ? 'text-success' : 'text-destructive'}`}>
            {isPriceUp ? '+' : ''}
            {(item.deltaCents / 100).toFixed(2)}
          </span>
        ) : null}
      </div>
      <span className="text-right font-mono text-[11px] tabular-nums text-foreground">{item.stock}</span>
      <div className="flex justify-end">
        <Badge size="sm" variant={getStockBadgeVariant(item.stockStatus)} className="font-mono">
          {stockLabels[item.stockStatus]}
        </Badge>
      </div>
    </div>
  )
}

interface SubscribedVirtualRowProps {
  readonly skuId: number
  readonly store: StorefrontCatalogStore
  readonly stockLabels: Readonly<Record<SkuStockStatus, string>>
}

function SubscribedVirtualRow({ skuId, store, stockLabels }: SubscribedVirtualRowProps) {
  const snapshot = useSyncExternalStore(
    (onStoreChange) => store.subscribeRow(skuId, onStoreChange),
    () => store.getRowSnapshot(skuId),
    () => store.getRowSnapshot(skuId),
  )

  if (!snapshot) return null
  return <SkuRowView item={snapshot.item} isFresh={snapshot.isFresh} stockLabels={stockLabels} />
}

export function StorefrontVirtualTable({
  filteredIds,
  catalogStore,
  naiveSlice,
  naiveFilteredCount,
  naiveTick,
  totalCount,
  renderMode,
  isComputing,
  rowHeightPx,
  naiveDomCap,
  scrollContainerRef,
  virtualRows,
  virtualTotalSize,
  stockLabels,
}: StorefrontVirtualTableProps) {
  const t = useTranslations('EngineeringLab.storefront')
  const visibleCount = renderMode === 'optimized' ? filteredIds.length : naiveFilteredCount

  return (
    <div className="overflow-hidden border-y border-border/60 bg-background">
      <div className="flex items-center justify-between border-b border-border/70 bg-surface-subtle/40 px-3 py-2 font-mono text-[11px] tabular-nums text-muted-foreground">
        <span>
          {t('showingCount', {
            filtered: visibleCount.toLocaleString(),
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

      <div className="overflow-x-auto">
        <div className="min-w-[40rem]">
          <div className="grid grid-cols-[6.5rem_minmax(0,1.4fr)_6.5rem_7rem_6.5rem_6.5rem] gap-2 border-b border-border/80 bg-surface-subtle/40 px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>SKU</span>
            <span>{t('colProduct')}</span>
            <span>{t('colCategory')}</span>
            <span className="text-right">{t('colPrice')}</span>
            <span className="text-right">{t('colStock')}</span>
            <span className="text-right">{t('colStatus')}</span>
          </div>

          {visibleCount === 0 ? (
            <div className="flex h-48 items-center justify-center text-xs text-muted-foreground">
              {t('emptyFiltered')}
            </div>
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
                  const skuId = filteredIds[virtualRow.index]
                  if (skuId === undefined) return null
                  return (
                    <div
                      key={skuId}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                    >
                      <SubscribedVirtualRow skuId={skuId} store={catalogStore} stockLabels={stockLabels} />
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="h-[28rem] overflow-y-auto">
              {naiveSlice.map((item) => (
                <div key={item.id} style={{ height: `${rowHeightPx}px` }}>
                  <SkuRowView
                    item={item}
                    isFresh={naiveTick > 0 && naiveTick - item.updatedTick <= 3 && item.deltaCents !== 0}
                    stockLabels={stockLabels}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
