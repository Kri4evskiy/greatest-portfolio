'use client'

import { EXPLORATION_STEPS, type TechCategory, type TechRadarItem } from '@repo/shared-schemas'
import {
  EditorialSectionHeader,
  HairlineRowButton,
  SearchInput,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@repo/ui'
import { ArrowUpRight } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useMemo } from 'react'
import { useTrackExploration } from '@/shared/hooks/use-track-exploration'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import {
  useSelectedAdrItem,
  useTechRadarCategoryFilter,
  useTechRadarSearch,
  useUIActions,
} from '@/shared/store/use-ui-store'
import { ScrollReveal } from '@/shared/ui/scroll-reveal'
import { AdrInspectorDialog } from './adr-inspector-dialog'
import { createTechRadarColumns } from './table/tech-radar-columns'
import { DesktopTechRadarDataTable } from './table/tech-radar-data-table'

const CATEGORIES: ReadonlyArray<TechCategory | 'ALL'> = [
  'ALL',
  'Frontend',
  'Backend',
  'Database & Storage',
  'DevOps & DX',
  'Architecture',
]

export function TechRadarTable({ items: localizedItems }: { items: readonly TechRadarItem[] }) {
  const t = useTranslations('TechRadar')

  const categoryFilter = useTechRadarCategoryFilter()
  const searchQuery = useTechRadarSearch()
  const selectedAdrItem = useSelectedAdrItem()
  const {
    setTechRadarCategoryFilter: setCategoryFilter,
    setTechRadarSearch: setSearchQuery,
    openAdrInspector,
    closeAdrInspector,
  } = useUIActions()
  useTrackExploration(EXPLORATION_STEPS.TECH_RADAR_ADR)

  const activeDialogItem = selectedAdrItem
    ? (localizedItems.find((item) => item.id === selectedAdrItem.id) ?? selectedAdrItem)
    : null

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredData = useMemo(
    () =>
      localizedItems.filter((item) => {
        const matchesCategory = categoryFilter === 'ALL' || item.category === categoryFilter
        if (!matchesCategory) return false
        if (!normalizedQuery) return true
        return (
          item.name.toLowerCase().includes(normalizedQuery) ||
          item.summary.toLowerCase().includes(normalizedQuery) ||
          item.category.toLowerCase().includes(normalizedQuery) ||
          item.scope.toLowerCase().includes(normalizedQuery)
        )
      }),
    [categoryFilter, localizedItems, normalizedQuery],
  )

  const handleInspectAdr = useCallback(
    (item: TechRadarItem) => {
      openAdrInspector(item)
      trackEvent(CLIENT_ANALYTICS_EVENTS.adrPopoverInspected, {
        adrNumber: item.adrNumber,
        name: item.name,
      })
    },
    [openAdrInspector],
  )

  const columns = useMemo(
    () =>
      createTechRadarColumns({
        onInspectAdr: handleInspectAdr,
        labels: {
          colTech: t('colTech'),
          colDomain: t('colDomain'),
          colStatus: t('colStatus'),
          colScope: t('colScope'),
          inspectBtn: t('inspectBtn'),
        },
      }),
    [handleInspectAdr, t],
  )

  return (
    <section id="tech-radar" className="scroll-mt-20 space-y-6">
      <EditorialSectionHeader
        indexLabel={t('indexLabel')}
        title={t('title', { count: localizedItems.length })}
        description={t('subtitle')}
        action={
          <span className="font-mono text-xs text-muted-foreground">
            {t('shownCount', { filtered: filteredData.length, total: localizedItems.length })}
          </span>
        }
      />

      {/* Editorial Underline Filter Tabs + Compact Search */}
      <Tabs
        value={categoryFilter}
        onValueChange={(nextValue) => {
          const matched = CATEGORIES.find((cat) => cat === nextValue)
          if (matched) {
            setCategoryFilter(matched)
          }
        }}
        className="space-y-6"
      >
        <div className="flex flex-col gap-4 border-b border-border/70 pb-3 lg:flex-row lg:items-end lg:justify-between lg:pb-0">
          <div className="min-w-0 overflow-x-auto overflow-y-hidden border-b border-border/70 lg:border-b-0">
            <TabsList variant="underline" className="w-max border-b-0">
              {CATEGORIES.map((category) => (
                <TabsTrigger key={category} value={category} variant="underline" className="font-mono">
                  {category === 'ALL' ? t('allDomains', { count: localizedItems.length }) : category}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <SearchInput
            value={searchQuery}
            onValueChange={setSearchQuery}
            placeholder={t('searchPlaceholder')}
            containerClassName="w-full lg:mb-2 lg:w-64"
            className="h-8 bg-surface-subtle/50 text-base sm:text-xs"
          />
        </div>

        <TabsContent value={categoryFilter} className="mt-0">
          {/* Mobile Compact 2-Line Swiss Index (< md) with per-row ScrollReveal owning its hairline borders */}
          <div className="md:hidden">
            {filteredData.length > 0 ? (
              <div>
                {filteredData.map((item) => (
                  <ScrollReveal
                    key={item.id}
                    rootMargin="0px 0px -6% 0px"
                    className="border-t border-border/60 last:border-b"
                  >
                    <HairlineRowButton
                      inset
                      onClick={() => handleInspectAdr(item)}
                      className="group flex items-start justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-baseline gap-2">
                          <span className="shrink-0 font-mono text-[11px] font-medium text-brand-accent">
                            #{String(item.adrNumber).padStart(2, '0')}
                          </span>
                          <span className="text-sm font-medium leading-snug text-foreground transition-colors group-hover:text-brand-accent">
                            {item.name}
                          </span>
                        </div>
                        <p className="pl-7 font-mono text-[11px] text-muted-foreground">
                          <span>{item.category}</span>
                          <span aria-hidden="true" className="mx-1.5 text-border">
                            ·
                          </span>
                          <span>{item.level}</span>
                          <span aria-hidden="true" className="mx-1.5 text-border">
                            ·
                          </span>
                          <span>{item.scope}</span>
                        </p>
                      </div>
                      <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
                    </HairlineRowButton>
                  </ScrollReveal>
                ))}
              </div>
            ) : (
              <div className="border-y border-border/60 py-8 text-center text-sm text-muted-foreground">
                {t('emptyResult')}
              </div>
            )}
          </div>

          {/* Desktop Data Table View (>= md) — per-row ScrollRevealTableRow (<tr>) inside border-separate table */}
          <DesktopTechRadarDataTable data={filteredData} columns={columns} emptyResultLabel={t('emptyResult')} />
        </TabsContent>
      </Tabs>

      <AdrInspectorDialog item={activeDialogItem} onClose={closeAdrInspector} />
    </section>
  )
}
