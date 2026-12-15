'use client'

import type { RwaDataPoint } from '@repo/shared-schemas'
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
import { useEffect, useRef, useState } from 'react'
import { formatUsdCompact, formatUsdPrice } from '../../lib/rwa-format'

interface RwaD3ChartProps {
  readonly chartKey: string
  readonly title: string
  readonly hint: string
  readonly brushLabel: string
  readonly points: readonly RwaDataPoint[]
  readonly brushDomain: [number, number] | null
  readonly onBrushDomainChange: (domain: [number, number] | null) => void
}

export function RwaD3Chart({
  chartKey,
  title,
  hint,
  brushLabel,
  points,
  brushDomain,
  onBrushDomainChange,
}: RwaD3ChartProps) {
  const [hoveredPoint, setHoveredPoint] = useState<RwaDataPoint | null>(null)
  const [chartWidth, setChartWidth] = useState<number>(720)

  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const focusSvgRef = useRef<SVGSVGElement | null>(null)
  const brushSvgRef = useRef<SVGSVGElement | null>(null)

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

  // Focus Chart (Area + Line + Crosshair)
  useEffect(() => {
    const svgNode = focusSvgRef.current
    if (!svgNode || points.length < 2) return

    const width = chartWidth
    const height = 276
    const margin = { top: 16, right: 18, bottom: 28, left: 68 }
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
    const seriesForY = visiblePoints.length >= 2 ? visiblePoints : points

    const xScale = scaleTime().domain(activeDomain).range([0, innerWidth])
    const minPrice = min(seriesForY, (d) => d.priceUsd) ?? 0
    const maxPrice = max(seriesForY, (d) => d.priceUsd) ?? 1
    const yPadding = Math.max(minPrice * 0.01, (maxPrice - minPrice) * 0.12)
    const yScale = scaleLinear()
      .domain([Math.max(0, minPrice - yPadding), maxPrice + yPadding])
      .nice()
      .range([innerHeight, 0])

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
      .attr('stop-opacity', 0.3)
    gradient
      .append('stop')
      .attr('offset', '100%')
      .attr('stop-color', 'hsl(var(--brand-accent))')
      .attr('stop-opacity', 0.02)

    const root = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`)

    root
      .append('g')
      .call(
        axisLeft(yScale)
          .ticks(5)
          .tickSize(-innerWidth)
          .tickFormat(() => ''),
      )
      .call((g) => g.select('.domain').remove())
      .call((g) => g.selectAll('line').attr('stroke', 'hsl(var(--border))').attr('stroke-opacity', 0.45))

    const areaGenerator = area<RwaDataPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y0(innerHeight)
      .y1((d) => yScale(d.priceUsd))
      .curve(curveMonotoneX)

    const lineGenerator = line<RwaDataPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y((d) => yScale(d.priceUsd))
      .curve(curveMonotoneX)

    const chartBody = root.append('g').attr('clip-path', `url(#${clipId})`)
    chartBody.append('path').datum(points).attr('fill', `url(#${gradientId})`).attr('d', areaGenerator)
    chartBody
      .append('path')
      .datum(points)
      .attr('fill', 'none')
      .attr('stroke', 'hsl(var(--brand-accent))')
      .attr('stroke-width', 2)
      .attr('d', lineGenerator)

    root
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(axisBottom(xScale).ticks(Math.min(6, Math.floor(innerWidth / 95))))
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
      .attr('stroke', 'hsl(var(--card))')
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
      })
  }, [points, brushDomain, chartWidth, chartKey])

  // Brush Context Mini-Chart
  useEffect(() => {
    const svgNode = brushSvgRef.current
    if (!svgNode || points.length < 2) return

    const width = chartWidth
    const height = 62
    const margin = { top: 6, right: 18, bottom: 20, left: 68 }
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
      .call(axisBottom(xScale).ticks(Math.min(6, Math.floor(innerWidth / 110))))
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
    <div className="rounded-xl border border-border/80 bg-card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        {hoveredPoint ? (
          <div className="flex items-center gap-3 rounded-md border border-border/70 bg-surface-subtle/60 px-2.5 py-1 font-mono text-[11px]">
            <span className="text-muted-foreground">{hoveredPoint.date}</span>
            <span className="font-semibold text-foreground">{formatUsdPrice(hoveredPoint.priceUsd)}</span>
            <span className="text-brand-accent">Vol {formatUsdCompact(hoveredPoint.volumeUsd)}</span>
          </div>
        ) : null}
      </div>

      <div ref={wrapperRef} className="w-full space-y-2">
        <svg ref={focusSvgRef} width={chartWidth} height={276} className="block w-full overflow-visible" />
        <div className="border-t border-border/50 pt-1">
          <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{brushLabel}</p>
          <svg ref={brushSvgRef} width={chartWidth} height={62} className="block w-full overflow-visible" />
        </div>
      </div>
    </div>
  )
}
