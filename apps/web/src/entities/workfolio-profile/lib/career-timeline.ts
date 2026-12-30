import type { ExperienceDomainGroup } from '@repo/shared-schemas'
import { scaleTime } from 'd3'

export interface CareerTimelineItem {
  id: string
  company: string
  domainGroup: ExperienceDomainGroup
  domainLabel: string
  engagement: string
  periodLabel: string
  startMonth: string
  endMonth: string
  featured: boolean
  summary: string
  projects: readonly string[]
  topTechnologies: readonly string[]
}

export interface CareerTimelineLabels {
  eyebrow: string
  hint: string
  summary: string
  ariaLabel: string
  durationYearsUnit: string
  durationMonthsUnit: string
  domains: Record<ExperienceDomainGroup, string>
}

export interface TimelineLane {
  group: ExperienceDomainGroup
  label: string
  colorVar: string
  y: number
}

export interface TimelineBarLayout {
  item: CareerTimelineItem
  x: number
  y: number
  width: number
  height: number
  durationMonths: number
  colorVar: string
  showInlineLabel: boolean
}

export interface TimelineYearTick {
  year: number
  x: number
}

export interface CareerTimelineLayout {
  width: number
  height: number
  plotLeft: number
  plotRight: number
  axisY: number
  lanes: readonly TimelineLane[]
  bars: readonly TimelineBarLayout[]
  yearTicks: readonly TimelineYearTick[]
}

export const DOMAIN_LANE_ORDER: readonly ExperienceDomainGroup[] = [
  'saas-automation',
  'crypto-rwa',
  'ecommerce',
  'b2b-product',
]

export const DOMAIN_COLOR_VAR: Record<ExperienceDomainGroup, string> = {
  'saas-automation': 'hsl(var(--chart-1))',
  'crypto-rwa': 'hsl(var(--chart-2))',
  ecommerce: 'hsl(var(--chart-3))',
  'b2b-product': 'hsl(var(--chart-4))',
}

const DEFAULT_WIDTH = 760
const DEFAULT_PLOT_LEFT = 142
const DEFAULT_PLOT_RIGHT = 18
const LANE_HEIGHT = 30
const BAR_HEIGHT = 18
const TOP_PAD = 12
const AXIS_HEIGHT = 24
const MIN_BAR_WIDTH = 14
const INLINE_LABEL_MIN_WIDTH = 86

function parseYearMonthParts(ym: string): { year: number; month: number } {
  const [rawYear = '2020', rawMonth = '01'] = ym.split('-')
  const year = Number.parseInt(rawYear, 10)
  const month = Number.parseInt(rawMonth, 10)
  return {
    year: Number.isFinite(year) ? year : 2020,
    month: Number.isFinite(month) ? Math.min(12, Math.max(1, month)) : 1,
  }
}

export function parseYearMonthStartUtc(ym: string): Date {
  const { year, month } = parseYearMonthParts(ym)
  return new Date(Date.UTC(year, month - 1, 1))
}

export function parseYearMonthEndUtc(ym: string): Date {
  const { year, month } = parseYearMonthParts(ym)
  return new Date(Date.UTC(year, month, 1))
}

export function computeDurationMonths(startMonth: string, endMonth: string): number {
  const start = parseYearMonthParts(startMonth)
  const end = parseYearMonthParts(endMonth)
  return Math.max(1, (end.year - start.year) * 12 + (end.month - start.month) + 1)
}

export function formatDurationLabel(months: number, yearsUnit: string, monthsUnit: string): string {
  const safeMonths = Math.max(1, Math.round(months))
  const years = Math.floor(safeMonths / 12)
  const remMonths = safeMonths % 12
  if (years > 0 && remMonths > 0) {
    return `${years}${yearsUnit} ${remMonths}${monthsUnit}`
  }
  if (years > 0) {
    return `${years}${yearsUnit}`
  }
  return `${remMonths}${monthsUnit}`
}

export function buildCareerTimelineLayout(
  items: readonly CareerTimelineItem[],
  domainLabels: Record<ExperienceDomainGroup, string>,
  dimensions?: {
    width?: number | undefined
    plotLeft?: number | undefined
    plotRight?: number | undefined
  },
): CareerTimelineLayout {
  const width = dimensions?.width ?? DEFAULT_WIDTH
  const plotLeft = dimensions?.plotLeft ?? DEFAULT_PLOT_LEFT
  const plotRight = dimensions?.plotRight ?? DEFAULT_PLOT_RIGHT
  const plotRightX = width - plotRight
  const axisY = TOP_PAD + DOMAIN_LANE_ORDER.length * LANE_HEIGHT
  const height = axisY + AXIS_HEIGHT

  const lanes: TimelineLane[] = DOMAIN_LANE_ORDER.map((group, index) => ({
    group,
    label: domainLabels[group],
    colorVar: DOMAIN_COLOR_VAR[group],
    y: TOP_PAD + index * LANE_HEIGHT + LANE_HEIGHT / 2,
  }))

  const laneByGroup = new Map<ExperienceDomainGroup, TimelineLane>(lanes.map((lane) => [lane.group, lane]))

  if (items.length === 0) {
    return {
      width,
      height,
      plotLeft,
      plotRight,
      axisY,
      lanes,
      bars: [],
      yearTicks: [],
    }
  }

  const sorted = [...items].sort((a, b) => a.startMonth.localeCompare(b.startMonth))
  let minDate = parseYearMonthStartUtc(sorted[0]?.startMonth ?? '2020-01')
  let maxDate = parseYearMonthEndUtc(sorted[0]?.endMonth ?? '2026-01')

  for (const item of sorted) {
    const start = parseYearMonthStartUtc(item.startMonth)
    const end = parseYearMonthEndUtc(item.endMonth)
    if (start.getTime() < minDate.getTime()) {
      minDate = start
    }
    if (end.getTime() > maxDate.getTime()) {
      maxDate = end
    }
  }

  const xScale = scaleTime().domain([minDate, maxDate]).range([plotLeft, plotRightX])

  const yearTicks: TimelineYearTick[] = []
  const startYear = minDate.getUTCFullYear()
  const endYear = maxDate.getUTCFullYear()
  for (let year = startYear; year <= endYear; year += 1) {
    const rawX = xScale(new Date(Date.UTC(year, 0, 1)))
    yearTicks.push({
      year,
      x: Math.min(plotRightX, Math.max(plotLeft, rawX)),
    })
  }

  const bars: TimelineBarLayout[] = sorted.map((item) => {
    const lane = laneByGroup.get(item.domainGroup) ?? lanes[0]
    const xStart = xScale(parseYearMonthStartUtc(item.startMonth))
    const xEnd = xScale(parseYearMonthEndUtc(item.endMonth))
    const clampedStart = Math.min(plotRightX - MIN_BAR_WIDTH, Math.max(plotLeft, xStart))
    const rawWidth = Math.max(MIN_BAR_WIDTH, xEnd - xStart)
    const clampedWidth = Math.min(rawWidth, plotRightX - clampedStart)
    const centerY = lane?.y ?? TOP_PAD + LANE_HEIGHT / 2

    return {
      item,
      x: clampedStart,
      y: centerY - BAR_HEIGHT / 2,
      width: clampedWidth,
      height: BAR_HEIGHT,
      durationMonths: computeDurationMonths(item.startMonth, item.endMonth),
      colorVar: lane?.colorVar ?? DOMAIN_COLOR_VAR['saas-automation'],
      showInlineLabel: clampedWidth >= INLINE_LABEL_MIN_WIDTH,
    }
  })

  return {
    width,
    height,
    plotLeft,
    plotRight,
    axisY,
    lanes,
    bars,
    yearTicks,
  }
}
