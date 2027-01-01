'use client'

import type { RwaDataPoint } from '@repo/shared-schemas'
import { ToggleGroup, ToggleGroupItem } from '@repo/ui'
import {
  area,
  axisBottom,
  axisLeft,
  bisector,
  brushX,
  curveMonotoneX,
  type D3BrushEvent,
  line,
  max,
  min,
  pointer,
  scaleLinear,
  scaleTime,
  select,
} from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { computeSmaSeries, formatUsdCompact, formatUsdPrice, type SmaPoint, type SmaWindow } from '../lib/rwa-format'

interface RwaD3ChartProps {
  readonly chartKey: string
  readonly title: string
  readonly hint: string
  readonly brushLabel: string
  readonly points: readonly RwaDataPoint[]
  readonly brushDomain: [number, number] | null
  readonly onBrushDomainChange: (domain: [number, number] | null) => void
}

const SMA_OPTIONS: readonly { readonly value: SmaWindow; readonly label: string }[] = [
  { value: 0, label: 'SMA Off' },
  { value: 7, label: 'SMA-7' },
  { value: 20, label: 'SMA-20' },
]

export function RwaD3Chart({
  chartKey,
  title,
  hint,
  brushLabel,
  points,
  brushDomain,
  onBrushDomainChange,
}: RwaD3ChartProps) {
  const [smaWindow, setSmaWindow] = useState<SmaWindow>(7)
  const [hoveredPoint, setHoveredPoint] = useState<RwaDataPoint | null>(null)
  const [hoveredSma, setHoveredSma] = useState<number | null>(null)
  const [chartWidth, setChartWidth] = useState<number>(760)

  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const focusSvgRef = useRef<SVGSVGElement | null>(null)
  const brushSvgRef = useRef<SVGSVGElement | null>(null)

  const smaSeries = useMemo(() => computeSmaSeries(points, smaWindow), [points, smaWindow])
  const smaByTimestamp = useMemo(() => {
    const map = new Map<number, number>()
    for (const entry of smaSeries) {
      map.set(entry.timestamp, entry.value)
    }
    return map
  }, [smaSeries])

  useEffect(() => {
    const element = wrapperRef.current
    if (!element || typeof ResizeObserver === 'undefined') return

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width
      if (width && width > 200) {
        setChartWidth(Math.floor(width))
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // Focus Chart: Price Area + Line + Volume Bar Histogram + SMA Overlay + Crosshair
  useEffect(() => {
    const svgNode = focusSvgRef.current
    if (!svgNode || points.length < 2) return

    const width = chartWidth
    const height = 310
    const margin = { top: 16, right: 18, bottom: 28, left: 72 }
    const innerWidth = Math.max(120, width - margin.left - margin.right)
    const innerHeight = height - margin.top - margin.bottom

    const firstTs = points[0]?.timestamp ?? 0
    const lastTs = points[points.length - 1]?.timestamp ?? firstTs + 1
    const activeDomain: [Date, Date] = brushDomain
      ? [new Date(brushDomain[0]), new Date(brushDomain[1])]
      : [new Date(firstTs), new Date(lastTs)]

    const visiblePoints = points.filter(
      (pt) => pt.timestamp >= activeDomain[0].getTime() && pt.timestamp <= activeDomain[1].getTime(),
    )
    const seriesForScale = visiblePoints.length >= 2 ? visiblePoints : points

    const xScale = scaleTime().domain(activeDomain).range([0, innerWidth])
    const minPrice = min(seriesForScale, (d) => d.priceUsd) ?? 0
    const maxPrice = max(seriesForScale, (d) => d.priceUsd) ?? 1
    const yPadding = Math.max(minPrice * 0.015, (maxPrice - minPrice) * 0.14)
    const yScale = scaleLinear()
      .domain([Math.max(0, minPrice - yPadding), maxPrice + yPadding])
      .nice()
      .range([innerHeight * 0.82, 0])

    const maxVolume = max(seriesForScale, (d) => d.volumeUsd) ?? 1
    const yVolumeScale = scaleLinear()
      .domain([0, maxVolume])
      .range([innerHeight, innerHeight * 0.72])

    const svg = select(svgNode)
    svg.selectAll('*').remove()

    const defs = svg.append('defs')
    const clipId = `rwa-focus-clip-${chartKey}`
    defs.append('clipPath').attr('id', clipId).append('rect').attr('width', innerWidth).attr('height', innerHeight)

    const gradientId = `rwa-area-grad-${chartKey}`
    const gradient = defs
      .append('linearGradient')
      .attr('id', gradientId)
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%')
    gradient
      .append('stop')
      .attr('offset', '0%')
      .attr('stop-color', 'hsl(var(--brand-accent))')
      .attr('stop-opacity', 0.28)
    gradient
      .append('stop')
      .attr('offset', '100%')
      .attr('stop-color', 'hsl(var(--brand-accent))')
      .attr('stop-opacity', 0.01)

    const root = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`)

    // Gridlines
    root
      .append('g')
      .call(
        axisLeft(yScale)
          .ticks(5)
          .tickSize(-innerWidth)
          .tickFormat(() => ''),
      )
      .call((g) => g.select('.domain').remove())
      .call((g) =>
        g
          .selectAll('line')
          .attr('stroke', 'hsl(var(--border))')
          .attr('stroke-opacity', 0.55)
          .attr('stroke-dasharray', '2 3'),
      )

    const chartBody = root.append('g').attr('clip-path', `url(#${clipId})`)

    // 1. Volume Bar Histogram (bottom 28% band)
    const barWidth = Math.max(2, Math.min(12, Math.floor((innerWidth / Math.max(10, seriesForScale.length)) * 0.65)))
    chartBody
      .selectAll('rect.vol-bar')
      .data(points)
      .join('rect')
      .attr('class', 'vol-bar')
      .attr('x', (d) => xScale(new Date(d.timestamp)) - barWidth / 2)
      .attr('y', (d) => yVolumeScale(d.volumeUsd))
      .attr('width', barWidth)
      .attr('height', (d) => Math.max(0, innerHeight - yVolumeScale(d.volumeUsd)))
      .attr('rx', 1)
      .attr('fill', 'hsl(var(--muted-foreground))')
      .attr('fill-opacity', 0.2)

    // 2. Price Area + Line
    const areaGenerator = area<RwaDataPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y0(innerHeight * 0.82)
      .y1((d) => yScale(d.priceUsd))
      .curve(curveMonotoneX)

    const lineGenerator = line<RwaDataPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y((d) => yScale(d.priceUsd))
      .curve(curveMonotoneX)

    chartBody.append('path').datum(points).attr('fill', `url(#${gradientId})`).attr('d', areaGenerator)
    chartBody
      .append('path')
      .datum(points)
      .attr('fill', 'none')
      .attr('stroke', 'hsl(var(--brand-accent))')
      .attr('stroke-width', 2)
      .attr('d', lineGenerator)

    // 3. Optional SMA Overlay Line
    if (smaSeries.length >= 2) {
      const smaLine = line<SmaPoint>()
        .x((d) => xScale(new Date(d.timestamp)))
        .y((d) => yScale(d.value))
        .curve(curveMonotoneX)

      chartBody
        .append('path')
        .datum(smaSeries)
        .attr('fill', 'none')
        .attr('stroke', 'hsl(var(--info))')
        .attr('stroke-width', 1.6)
        .attr('stroke-dasharray', '5,3')
        .attr('d', smaLine)
    }

    // Axes
    root
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(axisBottom(xScale).ticks(Math.min(7, Math.floor(innerWidth / 95))))
      .call((g) => g.select('.domain').attr('stroke', 'hsl(var(--border))'))
      .call((g) => g.selectAll('text').attr('fill', 'hsl(var(--muted-foreground))').style('font-size', '10px'))

    root
      .append('g')
      .call(
        axisLeft(yScale)
          .ticks(5)
          .tickFormat((d) => formatUsdPrice(Number(d))),
      )
      .call((g) => g.select('.domain').remove())
      .call((g) => g.selectAll('text').attr('fill', 'hsl(var(--muted-foreground))').style('font-size', '10px'))

    // Interactive Crosshair
    const crosshairGroup = root.append('g').style('display', 'none')
    const vLine = crosshairGroup
      .append('line')
      .attr('y1', 0)
      .attr('y2', innerHeight)
      .attr('stroke', 'hsl(var(--muted-foreground))')
      .attr('stroke-dasharray', '3,3')
    const dot = crosshairGroup
      .append('circle')
      .attr('r', 4.5)
      .attr('fill', 'hsl(var(--brand-accent))')
      .attr('stroke', 'hsl(var(--background))')
      .attr('stroke-width', 2)

    const bisectTimestamp = bisector<RwaDataPoint, number>((d) => d.timestamp).left

    root
      .append('rect')
      .attr('width', innerWidth)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .on('mouseenter', () => crosshairGroup.style('display', null))
      .on('mouseleave', () => {
        crosshairGroup.style('display', 'none')
        setHoveredPoint(null)
        setHoveredSma(null)
      })
      .on('mousemove', (event: MouseEvent) => {
        const [mouseX] = pointer(event)
        const targetTs = xScale.invert(mouseX).getTime()
        const idx = Math.min(points.length - 1, Math.max(0, bisectTimestamp(points, targetTs)))
        const prev = points[Math.max(0, idx - 1)]
        const curr = points[idx]
        const closest =
          prev && curr && Math.abs(targetTs - prev.timestamp) < Math.abs(curr.timestamp - targetTs) ? prev : curr
        if (!closest) return

        const cx = xScale(new Date(closest.timestamp))
        const cy = yScale(closest.priceUsd)
        vLine.attr('x1', cx).attr('x2', cx)
        dot.attr('cx', cx).attr('cy', cy)
        setHoveredPoint(closest)
        setHoveredSma(smaByTimestamp.get(closest.timestamp) ?? null)
      })
  }, [points, smaSeries, smaByTimestamp, brushDomain, chartWidth, chartKey])

  // Brush Context Mini-Chart
  useEffect(() => {
    const svgNode = brushSvgRef.current
    if (!svgNode || points.length < 2) return

    const width = chartWidth
    const height = 62
    const margin = { top: 6, right: 18, bottom: 20, left: 72 }
    const innerWidth = Math.max(120, width - margin.left - margin.right)
    const innerHeight = height - margin.top - margin.bottom

    const firstTs = points[0]?.timestamp ?? 0
    const lastTs = points[points.length - 1]?.timestamp ?? firstTs + 1

    const xScale = scaleTime()
      .domain([new Date(firstTs), new Date(lastTs)])
      .range([0, innerWidth])
    const maxPrice = max(points, (d) => d.priceUsd) ?? 1
    const yScale = scaleLinear().domain([0, maxPrice]).range([innerHeight, 0])

    const svg = select(svgNode)
    svg.selectAll('*').remove()

    const root = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`)

    const miniArea = area<RwaDataPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y0(innerHeight)
      .y1((d) => yScale(d.priceUsd))
      .curve(curveMonotoneX)

    root
      .append('path')
      .datum(points)
      .attr('fill', 'hsl(var(--muted-foreground))')
      .attr('fill-opacity', 0.22)
      .attr('d', miniArea)

    root
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(axisBottom(xScale).ticks(Math.min(7, Math.floor(innerWidth / 110))))
      .call((g) => g.select('.domain').attr('stroke', 'hsl(var(--border))'))
      .call((g) => g.selectAll('text').attr('fill', 'hsl(var(--muted-foreground))').style('font-size', '9px'))

    const brush = brushX()
      .extent([
        [0, 0],
        [innerWidth, innerHeight],
      ])
      .on('end', (event: D3BrushEvent<unknown>) => {
        if (!event.sourceEvent) return
        if (!event.selection) {
          onBrushDomainChange(null)
          return
        }
        const [x0, x1] = event.selection as [number, number]
        if (Math.abs(x1 - x0) < 6) {
          onBrushDomainChange(null)
          return
        }
        onBrushDomainChange([xScale.invert(x0).getTime(), xScale.invert(x1).getTime()])
      })

    const brushGroup = root.append('g').call(brush)
    if (brushDomain) {
      brushGroup.call(brush.move, [xScale(new Date(brushDomain[0])), xScale(new Date(brushDomain[1]))])
    }
  }, [points, chartWidth, brushDomain, onBrushDomainChange])

  return (
    <div className="rounded-xl border border-border/75 bg-surface-subtle/45 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Chart Legend */}
          <div className="hidden items-center gap-3 font-mono text-[10px] text-muted-foreground sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-brand-accent" />
              Price
            </span>
            {smaWindow > 0 ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 border-t-2 border-dashed border-info" />
                SMA-{smaWindow}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-muted-foreground/35" />
              Volume
            </span>
          </div>

          <ToggleGroup
            type="single"
            size="xs"
            value={String(smaWindow)}
            onValueChange={(nextValue) => {
              if (nextValue === '0' || nextValue === '7' || nextValue === '20') {
                setSmaWindow(Number(nextValue) as SmaWindow)
              }
            }}
            aria-label="Moving average overlay"
          >
            {SMA_OPTIONS.map((opt) => (
              <ToggleGroupItem
                key={opt.value}
                value={String(opt.value)}
                className="font-mono data-[state=on]:text-brand-accent"
              >
                {opt.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      </div>

      {/* Live Hover Strip */}
      <div className="mb-2 flex min-h-6 flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
        {hoveredPoint ? (
          <>
            <span className="text-muted-foreground">{hoveredPoint.date}</span>
            <span className="font-semibold text-foreground">{formatUsdPrice(hoveredPoint.priceUsd)}</span>
            {hoveredSma !== null && smaWindow > 0 ? (
              <span className="text-info">
                SMA-{smaWindow}: {formatUsdPrice(hoveredSma)}
              </span>
            ) : null}
            <span className="text-muted-foreground">Vol: {formatUsdCompact(hoveredPoint.volumeUsd)}</span>
          </>
        ) : (
          <span className="text-muted-foreground/70">{hint}</span>
        )}
      </div>

      <div ref={wrapperRef} className="w-full space-y-2">
        <svg ref={focusSvgRef} width={chartWidth} height={310} className="block w-full overflow-visible" />
        <div className="border-t border-border/50 pt-1">
          <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{brushLabel}</p>
          <svg ref={brushSvgRef} width={chartWidth} height={62} className="block w-full overflow-visible" />
        </div>
      </div>
    </div>
  )
}
