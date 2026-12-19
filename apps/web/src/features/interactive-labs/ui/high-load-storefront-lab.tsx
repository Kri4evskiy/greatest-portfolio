'use client'

import { Button } from '@repo/ui'
import { ArrowRight, Database } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { buildLabPath } from '@/shared/i18n/app-routes'
import { Link } from '@/shared/i18n/navigation'
import type { SkuStockStatus } from '../lib/sku-catalog-engine'
import { StorefrontControlsBar } from './storefront/storefront-controls-bar'
import { StorefrontPerformanceHud } from './storefront/storefront-performance-hud'
import { StorefrontStampedeSection } from './storefront/storefront-stampede-section'
import { StorefrontVirtualTable } from './storefront/storefront-virtual-table'
import { NAIVE_DOM_CAP, ROW_HEIGHT_PX, useStorefrontEngine } from './storefront/use-storefront-engine'

export function HighLoadStorefrontLab() {
  const t = useTranslations('EngineeringLab.storefront')
  const engine = useStorefrontEngine()

  const stockLabels: Readonly<Record<SkuStockStatus, string>> = {
    in_stock: t('stockInStock'),
    low_stock: t('stockLowStock'),
    out_of_stock: t('stockOutOfStock'),
  }

  return (
    <div data-testid="high-load-storefront-lab" className="space-y-5">
      <StorefrontPerformanceHud
        liveFps={engine.hudMetrics.liveFps}
        frameTimeP95Ms={engine.hudMetrics.frameTimeP95Ms}
        renderedDomCount={engine.renderedDomCount}
        filteredCount={engine.filteredCount}
        generateMs={engine.computeMetrics.generateMs}
        filterMs={engine.computeMetrics.filterMs}
        roundTripMs={engine.computeMetrics.roundTripMs}
        longTaskCount={engine.hudMetrics.longTaskCount}
        workerActive={engine.computeMetrics.workerActive}
        isStreaming={engine.isStreaming}
        renderMode={engine.renderMode}
        eventsPerSecActual={engine.hudMetrics.eventsPerSecActual}
        coalescedPerSec={engine.hudMetrics.coalescedPerSec}
        bufferDrops={engine.hudMetrics.bufferDrops}
      />

      <StorefrontControlsBar
        renderMode={engine.renderMode}
        onModeChange={engine.handleModeChange}
        streamRate={engine.streamRate}
        onStreamRateChange={engine.setStreamRate}
        isStreaming={engine.isStreaming}
        onToggleStream={engine.toggleStream}
        catalogSize={engine.catalogSize}
        onCatalogSizeChange={engine.setCatalogSize}
        filters={engine.filters}
        onUpdateFilters={engine.updateFilters}
        stockLabels={stockLabels}
        naiveDomCap={NAIVE_DOM_CAP}
      />

      <StorefrontVirtualTable
        filteredIds={engine.filteredIds}
        catalogStore={engine.catalogStore}
        naiveSlice={engine.naiveSlice}
        naiveFilteredCount={engine.naiveFilteredCount}
        naiveTick={engine.naiveTick}
        totalCount={engine.computeMetrics.totalCount}
        renderMode={engine.renderMode}
        isComputing={engine.computeMetrics.isComputing}
        rowHeightPx={ROW_HEIGHT_PX}
        naiveDomCap={NAIVE_DOM_CAP}
        scrollContainerRef={engine.scrollContainerRef}
        virtualRows={engine.virtualRows}
        virtualTotalSize={engine.virtualTotalSize}
        stockLabels={stockLabels}
      />

      <StorefrontStampedeSection />

      {/* Mutual Cross-Link to Backend High-Load Companion Lab */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface-subtle/50 px-4 py-3.5">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-foreground">
            <Database aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
            <span>{t('companionTitle')}</span>
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">{t('companionBody')}</p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href={buildLabPath('redis-playground')}>
            <span>{t('companionCta')}</span>
            <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  )
}
