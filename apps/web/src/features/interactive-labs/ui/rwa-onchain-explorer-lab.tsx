'use client'

import {
  API_ENDPOINTS,
  type RwaDataPoint,
  type RwaMetricsResponse,
  RwaMetricsResponseSchema,
  type RwaProtocol,
  type RwaRange,
  type SiweVerifyResponse,
  SiweVerifyResponseSchema,
} from '@repo/shared-schemas'
import {
  Badge,
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ToggleGroup,
  ToggleGroupItem,
} from '@repo/ui'
import * as d3 from 'd3'
import { Activity, CheckCircle2, RefreshCw, RotateCcw, ShieldCheck, TrendingUp, XCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiClientError, apiClient } from '@/shared/lib/api-client'

const RWA_PROTOCOLS: readonly { readonly value: RwaProtocol; readonly label: string }[] = [
  { value: 'ondo-finance', label: 'Ondo Finance (OUSG / USDY)' },
  { value: 'blackrock-buidl', label: 'BlackRock BUIDL' },
  { value: 'centrifuge', label: 'Centrifuge Pools' },
]

const RWA_RANGES: readonly RwaRange[] = ['30d', '90d', '180d']

function formatUsdCompact(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`
  return `$${value.toFixed(0)}`
}

function buildSampleSiweMessage(expired = false): string {
  const now = Date.now()
  const issuedAt = new Date(now - 60_000).toISOString()
  const expiration = new Date(expired ? now - 30_000 : now + 3_600_000).toISOString()
  const host = typeof window !== 'undefined' ? window.location.host : 'greatest-workfolio.vercel.app'
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://greatest-workfolio.vercel.app'

  return [
    `${host} wants you to sign in with your Ethereum account:`,
    '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    '',
    'Read-only RWA Analytics Lab EIP-4361 inspection (0 transactions, 0 gas).',
    '',
    `URI: ${origin}/lab/rwa-onchain-explorer`,
    'Version: 1',
    'Chain ID: 11155111',
    'Nonce: 9f4c2a7e1b8d3056',
    `Issued At: ${issuedAt}`,
    `Expiration Time: ${expiration}`,
  ].join('\n')
}

export function RwaOnchainExplorerLab() {
  const t = useTranslations('EngineeringLab.rwa')

  const [protocol, setProtocol] = useState<RwaProtocol>('ondo-finance')
  const [range, setRange] = useState<RwaRange>('90d')
  const [metrics, setMetrics] = useState<RwaMetricsResponse | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [brushDomain, setBrushDomain] = useState<[number, number] | null>(null)
  const [hoveredPoint, setHoveredPoint] = useState<RwaDataPoint | null>(null)
  const [chartWidth, setChartWidth] = useState<number>(720)

  const [siweMessage, setSiweMessage] = useState<string>(() => buildSampleSiweMessage(false))
  const [siweResult, setSiweResult] = useState<SiweVerifyResponse | null>(null)
  const [siweLoading, setSiweLoading] = useState<boolean>(false)

  const chartWrapperRef = useRef<HTMLDivElement | null>(null)
  const focusSvgRef = useRef<SVGSVGElement | null>(null)
  const brushSvgRef = useRef<SVGSVGElement | null>(null)

  const fetchMetrics = useCallback(
    async (targetProtocol: RwaProtocol, targetRange: RwaRange) => {
      setIsLoading(true)
      setErrorMessage(null)
      try {
        const data = await apiClient.get(API_ENDPOINTS.labRwaMetrics, RwaMetricsResponseSchema, {
          params: { protocol: targetProtocol, range: targetRange },
        })
        setMetrics(data)
        setBrushDomain(null)
        setHoveredPoint(null)
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 429) {
          setErrorMessage(t('rateLimited'))
        } else {
          setErrorMessage(t('fetchError'))
        }
      } finally {
        setIsLoading(false)
      }
    },
    [t],
  )

  useEffect(() => {
    void fetchMetrics(protocol, range)
  }, [protocol, range, fetchMetrics])

  // Observe container width for responsive D3 SVG layout
  useEffect(() => {
    const element = chartWrapperRef.current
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

  // Render D3.js Focus Chart (Area + Line + Crosshair)
  useEffect(() => {
    const svgNode = focusSvgRef.current
    if (!svgNode || !metrics || metrics.points.length < 2) return

    const points = metrics.points
    const width = chartWidth
    const height = 280
    const margin = { top: 16, right: 18, bottom: 28, left: 60 }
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

    const xScale = d3.scaleTime().domain(activeDomain).range([0, innerWidth])
    const minTvl = d3.min(seriesForY, (d) => d.tvlUsd) ?? 0
    const maxTvl = d3.max(seriesForY, (d) => d.tvlUsd) ?? 1
    const yPadding = Math.max(1, (maxTvl - minTvl) * 0.12)
    const yScale = d3
      .scaleLinear()
      .domain([Math.max(0, minTvl - yPadding), maxTvl + yPadding])
      .nice()
      .range([innerHeight, 0])

    const svg = d3.select(svgNode)
    svg.selectAll('*').remove()

    const defs = svg.append('defs')
    const clipId = `rwa-focus-clip-${protocol}`
    defs.append('clipPath').attr('id', clipId).append('rect').attr('width', innerWidth).attr('height', innerHeight)

    const gradientId = `rwa-area-grad-${protocol}`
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
      .attr('stop-opacity', 0.32)
    gradient
      .append('stop')
      .attr('offset', '100%')
      .attr('stop-color', 'hsl(var(--brand-accent))')
      .attr('stop-opacity', 0.02)

    const root = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`)

    // Subtle horizontal gridlines
    root
      .append('g')
      .call(
        d3
          .axisLeft(yScale)
          .ticks(5)
          .tickSize(-innerWidth)
          .tickFormat(() => ''),
      )
      .call((g) => g.select('.domain').remove())
      .call((g) => g.selectAll('line').attr('stroke', 'hsl(var(--border))').attr('stroke-opacity', 0.45))

    const areaGenerator = d3
      .area<RwaDataPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y0(innerHeight)
      .y1((d) => yScale(d.tvlUsd))
      .curve(d3.curveMonotoneX)

    const lineGenerator = d3
      .line<RwaDataPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y((d) => yScale(d.tvlUsd))
      .curve(d3.curveMonotoneX)

    const chartBody = root.append('g').attr('clip-path', `url(#${clipId})`)
    chartBody.append('path').datum(points).attr('fill', `url(#${gradientId})`).attr('d', areaGenerator)
    chartBody
      .append('path')
      .datum(points)
      .attr('fill', 'none')
      .attr('stroke', 'hsl(var(--brand-accent))')
      .attr('stroke-width', 2)
      .attr('d', lineGenerator)

    // Axes
    root
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(xScale).ticks(Math.min(6, Math.floor(innerWidth / 95))))
      .call((g) => g.select('.domain').attr('stroke', 'hsl(var(--border))'))
      .call((g) => g.selectAll('text').attr('fill', 'hsl(var(--muted-foreground))').style('font-size', '10px'))

    root
      .append('g')
      .call(
        d3
          .axisLeft(yScale)
          .ticks(5)
          .tickFormat((d) => formatUsdCompact(Number(d))),
      )
      .call((g) => g.select('.domain').remove())
      .call((g) => g.selectAll('text').attr('fill', 'hsl(var(--muted-foreground))').style('font-size', '10px'))

    // Interactive Crosshair overlay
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

    const bisectTimestamp = d3.bisector<RwaDataPoint, number>((d) => d.timestamp).left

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
        const [mouseX] = d3.pointer(event)
        const targetTs = xScale.invert(mouseX).getTime()
        const idx = Math.min(points.length - 1, Math.max(0, bisectTimestamp(points, targetTs)))
        const prev = points[Math.max(0, idx - 1)]
        const curr = points[idx]
        const closest =
          prev && curr && Math.abs(targetTs - prev.timestamp) < Math.abs(curr.timestamp - targetTs) ? prev : curr
        if (!closest) return

        const cx = xScale(new Date(closest.timestamp))
        const cy = yScale(closest.tvlUsd)
        vLine.attr('x1', cx).attr('x2', cx)
        dot.attr('cx', cx).attr('cy', cy)
        setHoveredPoint(closest)
      })
  }, [metrics, brushDomain, chartWidth, protocol])

  // Render D3.js Context Brush Mini-Chart (drag to zoom time range)
  useEffect(() => {
    const svgNode = brushSvgRef.current
    if (!svgNode || !metrics || metrics.points.length < 2) return

    const points = metrics.points
    const width = chartWidth
    const height = 62
    const margin = { top: 6, right: 18, bottom: 20, left: 60 }
    const innerWidth = Math.max(120, width - margin.left - margin.right)
    const innerHeight = height - margin.top - margin.bottom

    const firstTs = points[0]?.timestamp ?? 0
    const lastTs = points[points.length - 1]?.timestamp ?? firstTs + 1

    const xScale = d3
      .scaleTime()
      .domain([new Date(firstTs), new Date(lastTs)])
      .range([0, innerWidth])
    const maxTvl = d3.max(points, (d) => d.tvlUsd) ?? 1
    const yScale = d3.scaleLinear().domain([0, maxTvl]).range([innerHeight, 0])

    const svg = d3.select(svgNode)
    svg.selectAll('*').remove()

    const root = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`)

    const miniArea = d3
      .area<RwaDataPoint>()
      .x((d) => xScale(new Date(d.timestamp)))
      .y0(innerHeight)
      .y1((d) => yScale(d.tvlUsd))
      .curve(d3.curveMonotoneX)

    root
      .append('path')
      .datum(points)
      .attr('fill', 'hsl(var(--muted-foreground))')
      .attr('fill-opacity', 0.22)
      .attr('d', miniArea)

    root
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(d3.axisBottom(xScale).ticks(Math.min(6, Math.floor(innerWidth / 110))))
      .call((g) => g.select('.domain').attr('stroke', 'hsl(var(--border))'))
      .call((g) => g.selectAll('text').attr('fill', 'hsl(var(--muted-foreground))').style('font-size', '9px'))

    const brush = d3
      .brushX()
      .extent([
        [0, 0],
        [innerWidth, innerHeight],
      ])
      .on('end', (event: d3.D3BrushEvent<unknown>) => {
        if (!event.sourceEvent) return
        if (!event.selection) {
          setBrushDomain(null)
          return
        }
        const [x0, x1] = event.selection as [number, number]
        if (Math.abs(x1 - x0) < 6) {
          setBrushDomain(null)
          return
        }
        setBrushDomain([xScale.invert(x0).getTime(), xScale.invert(x1).getTime()])
      })

    const brushGroup = root.append('g').call(brush)
    if (brushDomain) {
      brushGroup.call(brush.move, [xScale(new Date(brushDomain[0])), xScale(new Date(brushDomain[1]))])
    }
  }, [metrics, chartWidth, brushDomain])

  const handleVerifySiwe = async () => {
    setSiweLoading(true)
    try {
      const expectedDomain = typeof window !== 'undefined' ? window.location.host : 'greatest-workfolio.vercel.app'
      const result = await apiClient.post(API_ENDPOINTS.labRwaVerifySiwe, SiweVerifyResponseSchema, {
        message: siweMessage,
        expectedDomain,
      })
      setSiweResult(result)
    } catch {
      setSiweResult(null)
    } finally {
      setSiweLoading(false)
    }
  }

  return (
    <div data-testid="rwa-onchain-explorer-lab" className="space-y-5">
      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-56">
            <Select value={protocol} onValueChange={(nextValue) => setProtocol(nextValue as RwaProtocol)}>
              <SelectTrigger size="sm" aria-label={t('protocolLabel')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RWA_PROTOCOLS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <ToggleGroup
            type="single"
            size="xs"
            value={range}
            onValueChange={(nextValue) => {
              if (nextValue === '30d' || nextValue === '90d' || nextValue === '180d') {
                setRange(nextValue)
              }
            }}
            aria-label={t('rangeLabel')}
          >
            {RWA_RANGES.map((r) => (
              <ToggleGroupItem key={r} value={r} className="font-mono">
                {r}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isLoading}
            onClick={() => void fetchMetrics(protocol, range)}
          >
            <RefreshCw aria-hidden="true" className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            {t('refresh')}
          </Button>

          {brushDomain ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => setBrushDomain(null)}>
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              {t('resetZoom')}
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {metrics ? (
            <>
              <Badge variant="outline" className="font-mono text-[10px]">
                {metrics.source}
              </Badge>
              <Badge
                variant={metrics.circuitState === 'CLOSED' ? 'secondary' : 'outline'}
                className="font-mono text-[10px]"
              >
                CB: {metrics.circuitState}
              </Badge>
              <span className="font-mono text-[11px] text-muted-foreground">{metrics.durationMs}ms</span>
            </>
          ) : null}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border/80 bg-card p-3.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{t('kpiTvl')}</p>
          <p className="mt-1.5 font-mono text-xl font-bold text-foreground">
            {metrics ? formatUsdCompact(metrics.latestTvlUsd) : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{metrics?.assetClass ?? '...'}</p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card p-3.5">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>{t('kpiChange', { range })}</span>
            <TrendingUp aria-hidden="true" className="h-3.5 w-3.5" />
          </div>
          <p
            className={`mt-1.5 font-mono text-xl font-bold ${
              metrics && metrics.changePct >= 0 ? 'text-success' : 'text-destructive'
            }`}
          >
            {metrics ? `${metrics.changePct >= 0 ? '+' : ''}${metrics.changePct}%` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{metrics?.chain ?? '...'}</p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card p-3.5">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>{t('kpiApy')}</span>
            <Activity aria-hidden="true" className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1.5 font-mono text-xl font-bold text-foreground">
            {metrics ? `${metrics.currentApyPct.toFixed(2)}%` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{t('kpiApyHint')}</p>
        </div>

        <div className="rounded-xl border border-border/80 bg-card p-3.5">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>{t('kpiSafety')}</span>
            <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
          </div>
          <p className="mt-1.5 font-mono text-sm font-semibold text-foreground">{t('kpiSafetyValue')}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {t('kpiCacheTtl', { ttl: metrics?.cacheTtlSeconds ?? 60 })}
          </p>
        </div>
      </div>

      {/* Main D3.js Interactive Chart + Brush */}
      <div className="rounded-xl border border-border/80 bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">{metrics?.protocolName ?? t('chartTitle')}</h2>
            <p className="text-xs text-muted-foreground">{t('chartHint')}</p>
          </div>
          {hoveredPoint ? (
            <div className="flex items-center gap-3 rounded-md border border-border/70 bg-surface-subtle/60 px-2.5 py-1 font-mono text-[11px]">
              <span className="text-muted-foreground">{hoveredPoint.date}</span>
              <span className="font-semibold text-foreground">{formatUsdCompact(hoveredPoint.tvlUsd)}</span>
              <span className="text-brand-accent">{hoveredPoint.apyPct.toFixed(2)}% APY</span>
            </div>
          ) : null}
        </div>

        {errorMessage ? (
          <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-border text-xs text-destructive">
            {errorMessage}
          </div>
        ) : (
          <div ref={chartWrapperRef} className="w-full space-y-2">
            <svg ref={focusSvgRef} width={chartWidth} height={280} className="block w-full overflow-visible" />
            <div className="border-t border-border/50 pt-1">
              <p className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                {t('brushLabel')}
              </p>
              <svg ref={brushSvgRef} width={chartWidth} height={62} className="block w-full overflow-visible" />
            </div>
          </div>
        )}
      </div>

      {/* Read-Only EIP-4361 (SIWE) Spec Inspector */}
      <div className="space-y-3 rounded-xl border border-border/80 bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">{t('siweTitle')}</h2>
            <p className="text-xs text-muted-foreground">{t('siweDescription')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSiweMessage(buildSampleSiweMessage(false))}
            >
              {t('siweLoadValid')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSiweMessage(buildSampleSiweMessage(true))}
            >
              {t('siweLoadExpired')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="accent"
              disabled={siweLoading}
              onClick={() => void handleVerifySiwe()}
            >
              {siweLoading ? t('verifying') : t('siweVerifyCta')}
            </Button>
          </div>
        </div>

        <textarea
          aria-label={t('siweTitle')}
          value={siweMessage}
          onChange={(event) => setSiweMessage(event.target.value)}
          rows={7}
          className="w-full rounded-lg border border-input bg-background p-3 font-mono text-xs leading-relaxed text-foreground focus:outline-hidden focus:ring-2 focus:ring-ring/40"
        />

        {siweResult ? (
          <div className="space-y-2 rounded-lg border border-border/70 bg-surface-subtle/40 p-3">
            <div className="flex items-center gap-2 font-mono text-xs font-semibold">
              {siweResult.valid ? (
                <>
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4 text-success" />
                  <span className="text-success">{t('siweStatusValid')}</span>
                </>
              ) : (
                <>
                  <XCircle aria-hidden="true" className="h-4 w-4 text-destructive" />
                  <span className="text-destructive">{siweResult.errorReason ?? t('siweStatusInvalid')}</span>
                </>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
              {(
                [
                  ['formatValid', 'EIP-4361 Format'],
                  ['addressValid', 'ETH Address'],
                  ['domainMatches', 'Domain Match'],
                  ['versionValid', 'Version 1'],
                  ['notExpired', 'Not Expired'],
                ] as const
              ).map(([key, label]) => (
                <Badge key={key} variant={siweResult.checks[key] ? 'secondary' : 'outline'}>
                  {siweResult.checks[key] ? '✓' : '✗'} {label}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
