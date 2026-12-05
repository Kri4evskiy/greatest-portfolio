'use client'

import { EXPLORATION_STEPS, type TechCategory, type TechRadarItem } from '@repo/shared-schemas'
import {
  Badge,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EditorialSectionHeader,
  HairlineList,
  HairlineRow,
  Input,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@repo/ui'
import { ArrowUpRight, Search } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useMemo } from 'react'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useExplorationActions } from '@/shared/store/use-exploration-store'
import {
  useSelectedAdrItem,
  useTechRadarCategoryFilter,
  useTechRadarSearch,
  useUIActions,
} from '@/shared/store/use-ui-store'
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
  const { markExplored } = useExplorationActions()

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
          item.category.toLowerCase().includes(normalizedQuery)
        )
      }),
    [categoryFilter, localizedItems, normalizedQuery],
  )

  const handleInspectAdr = useCallback(
    (item: TechRadarItem) => {
      openAdrInspector(item)
      markExplored(EXPLORATION_STEPS.TECH_RADAR_ADR)
      trackEvent(CLIENT_ANALYTICS_EVENTS.adrPopoverInspected, {
        adrNumber: item.adrNumber,
        name: item.name,
      })
    },
    [markExplored, openAdrInspector],
  )

  const columns = useMemo(
    () =>
      createTechRadarColumns({
        onInspectAdr: handleInspectAdr,
        labels: {
          colTech: t('colTech'),
          colDomain: t('colDomain'),
          colStatus: t('colStatus'),
          colExp: t('colExp'),
          inspectBtn: t('inspectBtn'),
          formatYears: (years) => t('yearsSuffix', { years }),
        },
      }),
    [handleInspectAdr, t],
  )

  return (
    <section id="tech-radar" className="scroll-mt-20 space-y-6">
      <EditorialSectionHeader
        indexLabel={t('indexLabel')}
        title={t('title')}
        description={t('subtitle')}
        action={
          <span className="font-mono text-xs text-muted-foreground">
            {t('shownCount', { filtered: filteredData.length, total: localizedItems.length })}
          </span>
        }
      />

      {/* Editorial Underline Filter Tabs + Compact Search */}
      <div className="flex flex-col gap-4 border-b border-border/70 pb-3 lg:flex-row lg:items-end lg:justify-between lg:pb-0">
        <Tabs
          value={categoryFilter}
          onValueChange={(nextValue) => {
            const matched = CATEGORIES.find((cat) => cat === nextValue)
            if (matched) {
              setCategoryFilter(matched)
            }
          }}
          className="min-w-0 overflow-x-auto"
        >
          <TabsList variant="underline" className="w-max border-b-0">
            {CATEGORIES.map((category) => (
              <TabsTrigger key={category} value={category} variant="underline" className="font-mono">
                {category === 'ALL' ? t('allDomains') : category}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="relative w-full lg:mb-2 lg:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="h-8 bg-surface-subtle/50 pl-8 text-base sm:text-xs"
          />
        </div>
      </div>

      {/* Mobile Hairline View (< md) — Zero horizontal scroll */}
      <div className="md:hidden">
        {filteredData.length > 0 ? (
          <HairlineList>
            {filteredData.map((item) => (
              <HairlineRow key={item.id} interactive asChild>
                <button
                  type="button"
                  onClick={() => handleInspectAdr(item)}
                  className="group flex w-full flex-col gap-1.5 text-left"
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
                    <span>
                      #{String(item.adrNumber).padStart(2, '0')} · {item.category}
                    </span>
                    <span>
                      {item.level} · {t('yearsSuffix', { years: item.experienceYears })}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-foreground group-hover:text-brand-accent">
                      {item.name}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
                  </div>

                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.summary}</p>
                </button>
              </HairlineRow>
            ))}
          </HairlineList>
        ) : (
          <div className="border-y border-border/60 py-8 text-center text-sm text-muted-foreground">
            {t('emptyResult')}
          </div>
        )}
      </div>

      {/* Desktop Data Table View (>= md) */}
      <DesktopTechRadarDataTable data={filteredData} columns={columns} emptyResultLabel={t('emptyResult')} />

      <Dialog
        open={activeDialogItem !== null}
        onOpenChange={(open) => {
          if (!open) closeAdrInspector()
        }}
      >
        <DialogContent className="max-h-[88dvh] w-[calc(100vw-1.5rem)] overflow-y-auto p-5 sm:max-w-xl sm:p-6">
          {activeDialogItem ? (
            <>
              <DialogHeader className="border-b border-border/60 pb-4">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                  <span className="font-medium text-brand-accent">
                    ADR-{String(activeDialogItem.adrNumber).padStart(2, '0')}
                  </span>
                  <span>/</span>
                  <span>{activeDialogItem.category}</span>
                  <span>/</span>
                  <Badge variant="secondary" className="px-1.5 py-0 font-mono text-[10px]">
                    {t('dialogExpBadge', {
                      years: activeDialogItem.experienceYears,
                      level: activeDialogItem.level,
                    })}
                  </Badge>
                </div>
                <DialogTitle className="mt-2 text-xl tracking-tight">{activeDialogItem.name}</DialogTitle>
                <DialogDescription>{activeDialogItem.summary}</DialogDescription>
              </DialogHeader>

              <div className="divide-y divide-border/60 text-sm">
                <div className="space-y-1.5 py-4">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-brand-accent">
                    {t('whyHeading')}
                  </p>
                  <p className="leading-relaxed text-foreground/85">{activeDialogItem.adrWhy}</p>
                </div>

                <div className="space-y-1.5 py-4">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                    {t('whereHeading')}
                  </p>
                  <p className="leading-relaxed text-foreground/85">{activeDialogItem.adrWhere}</p>
                </div>

                <div className="space-y-1.5 pt-4">
                  <p className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                    {t('howHeading')}
                  </p>
                  <p className="leading-relaxed text-foreground/85">{activeDialogItem.adrHow}</p>
                </div>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  )
}
