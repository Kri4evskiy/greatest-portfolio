'use client'

import {
  Button,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ToggleGroup,
  ToggleGroupItem,
} from '@repo/ui'
import { AlertTriangle, Pause, Play, Zap } from 'lucide-react'
import { useTranslations } from 'next-intl'
import {
  SKU_CATEGORIES,
  SKU_STOCK_STATUSES,
  type SkuCategory,
  type SkuFilterCriteria,
  type SkuSortBy,
  type SkuStockStatus,
} from '../lib/sku-catalog-engine'
import {
  CATALOG_SIZE_OPTIONS,
  type CatalogSizeOption,
  type RenderMode,
  STREAM_RATE_OPTIONS,
  type StreamRateOption,
} from './use-storefront-engine'

interface StorefrontControlsBarProps {
  readonly renderMode: RenderMode
  readonly onModeChange: (mode: RenderMode) => void
  readonly streamRate: StreamRateOption
  readonly onStreamRateChange: (rate: StreamRateOption) => void
  readonly isStreaming: boolean
  readonly onToggleStream: () => void
  readonly catalogSize: CatalogSizeOption
  readonly onCatalogSizeChange: (size: CatalogSizeOption) => void
  readonly filters: SkuFilterCriteria
  readonly onUpdateFilters: (patch: Partial<SkuFilterCriteria>) => void
  readonly stockLabels: Readonly<Record<SkuStockStatus, string>>
  readonly naiveDomCap: number
}

export function StorefrontControlsBar({
  renderMode,
  onModeChange,
  streamRate,
  onStreamRateChange,
  isStreaming,
  onToggleStream,
  catalogSize,
  onCatalogSizeChange,
  filters,
  onUpdateFilters,
  stockLabels,
  naiveDomCap,
}: StorefrontControlsBarProps) {
  const t = useTranslations('EngineeringLab.storefront')

  return (
    <div className="space-y-3 rounded-lg border border-border/60 bg-surface-subtle/40 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            {t('modeLabel')}:
          </span>
          <Button
            type="button"
            size="sm"
            variant={renderMode === 'optimized' ? 'accent' : 'outline'}
            onClick={() => onModeChange('optimized')}
          >
            <Zap aria-hidden="true" className="h-3.5 w-3.5" />
            {t('modeOptimized')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={renderMode === 'naive' ? 'secondary' : 'outline'}
            onClick={() => onModeChange('naive')}
          >
            <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5" />
            {t('modeNaive')}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            size="xs"
            value={String(streamRate)}
            onValueChange={(nextValue) => {
              if (!nextValue) return
              const parsed = Number(nextValue) as StreamRateOption
              if (STREAM_RATE_OPTIONS.includes(parsed)) {
                onStreamRateChange(parsed)
              }
            }}
            aria-label={t('hudStream')}
          >
            {STREAM_RATE_OPTIONS.map((rate) => (
              <ToggleGroupItem key={rate} value={String(rate)} className="font-mono data-[state=on]:text-brand-accent">
                {(rate / 1000).toFixed(0)}k/s
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button
            type="button"
            size="sm"
            variant={isStreaming ? 'outline' : 'accent'}
            onClick={onToggleStream}
            className="min-w-[8.25rem] whitespace-nowrap"
          >
            {isStreaming ? (
              <>
                <Pause aria-hidden="true" className="h-3.5 w-3.5" />
                {t('pauseStream')}
              </>
            ) : (
              <>
                <Play aria-hidden="true" className="h-3.5 w-3.5" />
                {t('startStream')}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Catalog Size + Faceted Filters */}
      <div className="grid gap-2.5 border-t border-border/60 pt-3 sm:grid-cols-2 lg:grid-cols-[auto_minmax(0,1.4fr)_10.5rem_10.5rem_11rem] lg:items-center">
        <ToggleGroup
          type="single"
          size="xs"
          value={String(catalogSize)}
          onValueChange={(nextValue) => {
            if (!nextValue) return
            const parsed = Number(nextValue) as CatalogSizeOption
            if (CATALOG_SIZE_OPTIONS.includes(parsed)) {
              onCatalogSizeChange(parsed)
            }
          }}
          aria-label="Catalog size"
        >
          {CATALOG_SIZE_OPTIONS.map((size) => (
            <ToggleGroupItem key={size} value={String(size)} className="font-mono data-[state=on]:text-brand-accent">
              {(size / 1000).toFixed(0)}k SKU
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <SearchInput
          value={filters.query}
          onValueChange={(nextQuery) => onUpdateFilters({ query: nextQuery })}
          placeholder={t('searchPlaceholder')}
          className="h-8 text-xs"
        />

        <Select
          value={filters.category}
          onValueChange={(nextValue) => onUpdateFilters({ category: nextValue as SkuCategory | 'all' })}
        >
          <SelectTrigger size="sm" aria-label={t('categoryLabel')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allCategories')}</SelectItem>
            {SKU_CATEGORIES.map((cat) => (
              <SelectItem key={cat} value={cat} className="capitalize">
                {cat}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.stockStatus}
          onValueChange={(nextValue) => onUpdateFilters({ stockStatus: nextValue as SkuStockStatus | 'all' })}
        >
          <SelectTrigger size="sm" aria-label={t('stockLabel')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('allStock')}</SelectItem>
            {SKU_STOCK_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {stockLabels[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.sortBy}
          onValueChange={(nextValue) => onUpdateFilters({ sortBy: nextValue as SkuSortBy })}
        >
          <SelectTrigger size="sm" aria-label={t('sortLabel')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="id">{t('sortById')}</SelectItem>
            <SelectItem value="price_asc">{t('sortPriceAsc')}</SelectItem>
            <SelectItem value="price_desc">{t('sortPriceDesc')}</SelectItem>
            <SelectItem value="stock_asc">{t('sortStockAsc')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {renderMode === 'naive' ? (
        <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
          <AlertTriangle aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{t('naiveWarning', { cap: naiveDomCap.toLocaleString() })}</span>
        </div>
      ) : null}
    </div>
  )
}
