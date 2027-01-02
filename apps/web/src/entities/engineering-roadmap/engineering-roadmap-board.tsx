'use client'

import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  EditorialSectionHeader,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@repo/ui'
import { ChevronDown } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'
import { ScrollReveal } from '@/shared/ui/scroll-reveal'
import type { LocalizedRoadmapItem, RoadmapItemKind, RoadmapItemStatus } from './engineering-roadmap'

type FilterTab = 'all' | RoadmapItemStatus

export function EngineeringRoadmapBoard({ items }: { items: readonly LocalizedRoadmapItem[] }) {
  const t = useTranslations('Roadmap')

  const counts = useMemo(() => {
    const result: Record<FilterTab, number> = {
      all: items.length,
      planned: 0,
      evaluating: 0,
      deferred: 0,
      shipped: 0,
    }
    for (const item of items) {
      result[item.status] += 1
    }
    return result
  }, [items])

  const defaultTab: FilterTab = counts.planned > 0 ? 'planned' : 'all'
  const [activeFilter, setActiveFilter] = useState<FilterTab>(defaultTab)
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})

  const filteredItems = useMemo(() => {
    if (activeFilter === 'all') {
      return items
    }
    return items.filter((item) => item.status === activeFilter)
  }, [activeFilter, items])

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }))
  }

  const filterTabs: ReadonlyArray<{ id: FilterTab; label: string }> = [
    { id: 'all', label: t('filterAll') },
    { id: 'planned', label: t('statusPlanned') },
    { id: 'evaluating', label: t('statusEvaluating') },
    { id: 'deferred', label: t('statusDeferred') },
    { id: 'shipped', label: t('statusShipped') },
  ].filter(
    (tab): tab is { id: FilterTab; label: string } => tab.id === 'all' || counts[tab.id as RoadmapItemStatus] > 0,
  )

  const getKindLabel = (kind: RoadmapItemKind): string => {
    switch (kind) {
      case 'ui-ux':
        return t('kindUiUx')
      case 'tech-debt':
        return t('kindTechDebt')
      case 'architecture':
        return t('kindArchitecture')
      case 'idea':
        return t('kindIdea')
      case 'devops':
        return t('kindDevops')
    }
  }

  const getStatusMeta = (status: RoadmapItemStatus): { label: string; dotClass: string } => {
    switch (status) {
      case 'planned':
        return { label: t('statusPlanned'), dotClass: 'bg-brand-accent' }
      case 'evaluating':
        return { label: t('statusEvaluating'), dotClass: 'bg-warning' }
      case 'deferred':
        return { label: t('statusDeferred'), dotClass: 'bg-muted-foreground' }
      case 'shipped':
        return { label: t('statusShipped'), dotClass: 'bg-success' }
    }
  }

  return (
    <section id="roadmap" className="scroll-mt-20 space-y-6">
      <EditorialSectionHeader indexLabel={t('indexLabel')} title={t('title')} description={t('subtitle')} />

      {/* Editorial Underline Filter Tabs */}
      <Tabs
        value={activeFilter}
        onValueChange={(nextValue) => {
          const matched = filterTabs.find((tab) => tab.id === nextValue)
          if (matched) {
            setActiveFilter(matched.id)
          }
        }}
        className="space-y-6"
      >
        <div className="overflow-x-auto overflow-y-hidden border-b border-border/70">
          <TabsList variant="underline" className="w-max border-b-0">
            {filterTabs.map((tab) => (
              <TabsTrigger key={tab.id} value={tab.id} variant="underline" className="gap-1.5">
                <span>{tab.label}</span>
                <span className="font-mono text-[10px] text-muted-foreground">{counts[tab.id]}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        {/* Border-Diet Collapsible Hairline List */}
        <TabsContent value={activeFilter} className="mt-0">
          <div>
            {filteredItems.map((item) => {
              const isExpanded = Boolean(expandedIds[item.id])
              const statusMeta = getStatusMeta(item.status)

              return (
                <ScrollReveal key={item.id} className="border-t border-border/60 last:border-b">
                  <Collapsible open={isExpanded} onOpenChange={() => toggleExpanded(item.id)}>
                    <div className="py-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-muted-foreground">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-foreground">
                            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                            <span>{statusMeta.label}</span>
                          </span>
                          <span className="text-border">/</span>
                          <span>{getKindLabel(item.kind)}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className={item.priority === 'P1' ? 'font-semibold text-brand-accent' : ''}>
                            {item.priority}
                          </span>
                          <span className="text-border">·</span>
                          <span>
                            {t('effortLabel')}: {item.effort}
                          </span>
                        </div>
                      </div>

                      <h3 className="mt-2 text-base font-medium tracking-tight text-foreground">{item.title}</h3>
                      <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
                        {item.summary}
                      </p>

                      <CollapsibleTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="inline"
                          className="mt-3 gap-1.5 font-mono text-[11px] text-muted-foreground hover:bg-transparent hover:text-brand-accent focus-visible:ring-brand-accent/40"
                        >
                          <span>{isExpanded ? t('hideArgumentsBtn') : t('showArgumentsBtn')}</span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-brand-accent' : ''}`}
                          />
                        </Button>
                      </CollapsibleTrigger>

                      <CollapsibleContent className="pt-4">
                        <div className="space-y-4 rounded-xl border border-border/60 bg-surface-subtle/50 p-4 text-xs sm:p-5">
                          <div className="space-y-1">
                            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-brand-accent">
                              {t('rationaleHeading')}
                            </p>
                            <p className="leading-relaxed text-foreground/90">{item.rationale}</p>
                          </div>

                          <div className="grid gap-4 border-t border-border/50 pt-4 md:grid-cols-2">
                            <div className="space-y-1.5">
                              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-success">
                                {t('prosHeading')}
                              </p>
                              <ul className="space-y-1.5 text-muted-foreground">
                                {item.pros.map((pro) => (
                                  <li key={pro} className="flex items-start gap-2">
                                    <span aria-hidden="true" className="text-success">
                                      +
                                    </span>
                                    <span className="text-foreground/85">{pro}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            <div className="space-y-1.5">
                              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-warning">
                                {t('constraintsHeading')}
                              </p>
                              <ul className="space-y-1.5 text-muted-foreground">
                                {item.constraints.map((con) => (
                                  <li key={con} className="flex items-start gap-2">
                                    <span aria-hidden="true" className="text-warning">
                                      —
                                    </span>
                                    <span className="text-foreground/85">{con}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      </CollapsibleContent>
                    </div>
                  </Collapsible>
                </ScrollReveal>
              )
            })}
          </div>
        </TabsContent>
      </Tabs>

      {/* Quiet Source Colophon Note */}
      <p className="font-mono text-[11px] text-muted-foreground">
        {t('sourceNote')}{' '}
        <code className="text-foreground">apps/web/src/entities/engineering-roadmap/engineering-roadmap.ts</code>
      </p>
    </section>
  )
}
