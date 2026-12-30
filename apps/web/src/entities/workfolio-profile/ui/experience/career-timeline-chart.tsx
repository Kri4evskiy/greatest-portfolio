'use client'

import { type KeyboardEvent, useMemo, useState } from 'react'
import {
  buildCareerTimelineLayout,
  type CareerTimelineItem,
  type CareerTimelineLabels,
  formatDurationLabel,
} from '../../lib/career-timeline'

interface CareerTimelineChartProps {
  items: readonly CareerTimelineItem[]
  labels: CareerTimelineLabels
}

export function CareerTimelineChart({ items, labels }: CareerTimelineChartProps) {
  const defaultId = items.find((item) => item.featured)?.id ?? items[0]?.id ?? ''
  const [activeId, setActiveId] = useState<string>(defaultId)

  const layout = useMemo(() => buildCareerTimelineLayout(items, labels.domains), [items, labels.domains])
  const activeBar = layout.bars.find((bar) => bar.item.id === activeId) ?? layout.bars[0]

  const handleBarKeyDown = (event: KeyboardEvent<SVGGElement>, id: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setActiveId(id)
    }
  }

  return (
    <div className="space-y-4 rounded-xl border border-border/75 bg-surface-subtle/45 p-4 sm:p-5">
      {/* Header row */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 font-mono text-[11px]">
          <span className="font-medium uppercase tracking-[0.12em] text-foreground/90">{labels.eyebrow}</span>
          <span className="text-muted-foreground">{labels.summary}</span>
        </div>
        <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">{labels.hint}</span>
      </div>

      {/* Scrollable SVG wrapper preserving readability down to 360px */}
      <div className="overflow-x-auto pb-1">
        <div className="min-w-140">
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            role="img"
            aria-label={labels.ariaLabel}
            className="block h-auto w-full select-none"
          >
            {/* Vertical year gridlines & bottom year labels */}
            {layout.yearTicks.map((tick) => (
              <g key={tick.year}>
                <line
                  x1={tick.x}
                  x2={tick.x}
                  y1={8}
                  y2={layout.axisY}
                  stroke="hsl(var(--border))"
                  strokeOpacity={0.65}
                  strokeDasharray="2 3"
                />
                <text
                  x={tick.x}
                  y={layout.axisY + 16}
                  textAnchor={tick.x <= layout.plotLeft + 2 ? 'start' : 'middle'}
                  fill="hsl(var(--muted-foreground))"
                  fontSize={10}
                  className="font-mono"
                >
                  {tick.year}
                </text>
              </g>
            ))}

            {/* Horizontal swimlanes & left-aligned domain labels */}
            {layout.lanes.map((lane) => (
              <g key={lane.group}>
                <line
                  x1={layout.plotLeft}
                  x2={layout.width - layout.plotRight}
                  y1={lane.y}
                  y2={lane.y}
                  stroke="hsl(var(--border))"
                  strokeOpacity={0.35}
                />
                <text
                  x={layout.plotLeft - 12}
                  y={lane.y + 3.5}
                  textAnchor="end"
                  fill="hsl(var(--muted-foreground))"
                  fontSize={10.5}
                  className="font-mono"
                >
                  {lane.label}
                </text>
              </g>
            ))}

            {/* Baseline axis hairline */}
            <line
              x1={layout.plotLeft}
              x2={layout.width - layout.plotRight}
              y1={layout.axisY}
              y2={layout.axisY}
              stroke="hsl(var(--border))"
              strokeOpacity={0.85}
            />

            {/* Interactive role bars */}
            {layout.bars.map((bar) => {
              const isActive = activeBar?.item.id === bar.item.id
              return (
                // biome-ignore lint/a11y/useSemanticElements: SVG <g> represents interactive chart bar inside SVG where native HTML buttons are invalid
                <g
                  key={bar.item.id}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isActive}
                  aria-label={`${bar.item.company} (${bar.item.periodLabel})`}
                  onMouseEnter={() => setActiveId(bar.item.id)}
                  onFocus={() => setActiveId(bar.item.id)}
                  onClick={() => setActiveId(bar.item.id)}
                  onKeyDown={(event) => handleBarKeyDown(event, bar.item.id)}
                  className="cursor-pointer outline-none focus-visible:opacity-100"
                >
                  <rect
                    x={bar.x}
                    y={bar.y}
                    width={bar.width}
                    height={bar.height}
                    rx={5}
                    fill={bar.colorVar}
                    fillOpacity={isActive ? 0.95 : 0.62}
                    stroke={isActive ? 'hsl(var(--foreground))' : 'none'}
                    strokeOpacity={0.65}
                    strokeWidth={1.5}
                    className="transition-opacity duration-150"
                  />
                  {bar.showInlineLabel ? (
                    <text
                      x={bar.x + 8}
                      y={bar.y + bar.height / 2 + 3.5}
                      fill="hsl(var(--success-foreground))"
                      fontSize={9.5}
                      fontWeight={600}
                      className="pointer-events-none font-mono"
                    >
                      {bar.item.company}
                    </text>
                  ) : null}
                </g>
              )
            })}
          </svg>
        </div>
      </div>

      {/* Accessible bottom detail inspector (never clipped on 360px viewports) */}
      {activeBar ? (
        <div className="space-y-1.5 border-t border-border/60 pt-3.5" aria-live="polite">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                aria-hidden="true"
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: activeBar.colorVar }}
              />
              <span className="text-sm font-semibold tracking-tight text-foreground">{activeBar.item.company}</span>
              <span className="text-xs font-medium text-brand-accent">{activeBar.item.engagement}</span>
            </div>

            <span className="font-mono text-[11px] text-muted-foreground">
              {activeBar.item.periodLabel} ·{' '}
              {formatDurationLabel(activeBar.durationMonths, labels.durationYearsUnit, labels.durationMonthsUnit)}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-foreground/85">{activeBar.item.summary}</p>

          <p className="font-mono text-[11px] text-muted-foreground">
            {activeBar.item.projects.length > 0 ? `${activeBar.item.projects.join(' · ')} · ` : ''}
            {activeBar.item.topTechnologies.join(' · ')}
          </p>
        </div>
      ) : null}
    </div>
  )
}
