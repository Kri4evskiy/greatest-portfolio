import { COMMERCIAL_EXPERIENCE, pickLocalized } from '@repo/shared-schemas'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  buildCareerTimelineLayout,
  type CareerTimelineItem,
  type CareerTimelineLabels,
  computeDurationMonths,
  formatDurationLabel,
} from '../lib/career-timeline'
import { CareerTimelineChart } from '../ui/experience/career-timeline-chart'

const LABELS: CareerTimelineLabels = {
  eyebrow: 'Career Timeline · 2020 — 2026',
  summary: '6 companies · 4 domains',
  hint: 'Hover or select a bar to inspect',
  ariaLabel: 'Interactive commercial career timeline from 2020 to 2026 across 4 domains',
  durationYearsUnit: 'y',
  durationMonthsUnit: 'm',
  domains: {
    'saas-automation': 'Automation SaaS',
    'crypto-rwa': 'Crypto & RWA',
    ecommerce: 'E-Commerce',
    'b2b-product': 'B2B Platform',
  },
}

const TIMELINE_ITEMS: CareerTimelineItem[] = COMMERCIAL_EXPERIENCE.map((role) => ({
  id: role.id,
  company: role.company,
  domainGroup: role.domainGroup,
  domainLabel: pickLocalized(role.domain, 'en'),
  engagement: pickLocalized(role.engagement, 'en'),
  periodLabel: pickLocalized(role.period, 'en'),
  startMonth: role.startMonth,
  endMonth: role.endMonth,
  featured: role.featured,
  summary: role.impactOutcome ? pickLocalized(role.impactOutcome, 'en') : (role.highlights.en[0] ?? ''),
  projects: role.projects,
  topTechnologies: role.technologies.slice(0, 5),
}))

describe('CareerTimeline (D3 scaleTime layout & interaction)', () => {
  it('computes inclusive month durations and formats localized labels cleanly', () => {
    expect(computeDurationMonths('2024-03', '2026-07')).toBe(29)
    expect(formatDurationLabel(29, 'y', 'm')).toBe('2y 5m')
    expect(computeDurationMonths('2023-12', '2024-03')).toBe(4)
    expect(formatDurationLabel(4, 'y', 'm')).toBe('4m')
    expect(formatDurationLabel(12, 'y', 'm')).toBe('1y')
  })

  it('produces 4 swimlanes, 6 ordered semantic bars, 2020..2026 ticks, and zero intra-lane overlaps', () => {
    const layout = buildCareerTimelineLayout(TIMELINE_ITEMS, LABELS.domains)

    expect(layout.lanes).toHaveLength(4)
    expect(layout.bars).toHaveLength(6)
    expect(layout.yearTicks.map((tick) => tick.year)).toEqual([2020, 2021, 2022, 2023, 2024, 2025, 2026])

    const byLane = new Map<string, Array<{ start: number; end: number }>>()
    let prevStartMonth = ''
    for (const bar of layout.bars) {
      expect(bar.item.startMonth >= prevStartMonth).toBe(true)
      prevStartMonth = bar.item.startMonth
      expect(bar.width).toBeGreaterThan(0)
      expect(bar.x).toBeGreaterThanOrEqual(layout.plotLeft)
      expect(bar.x + bar.width).toBeLessThanOrEqual(layout.width - layout.plotRight + 0.01)
      expect(bar.colorVar).toMatch(/^hsl\(var\(--chart-[1-4]\)\)$/)

      const laneEntries = byLane.get(bar.item.domainGroup) ?? []
      for (const existing of laneEntries) {
        const overlaps = bar.x < existing.end && bar.x + bar.width > existing.start
        expect(overlaps, `Overlap detected in lane "${bar.item.domainGroup}" for ${bar.item.company}`).toBe(false)
      }
      laneEntries.push({ start: bar.x, end: bar.x + bar.width })
      byLane.set(bar.item.domainGroup, laneEntries)
    }
  })

  it('defaults detail inspector to Superscript Systems and switches on click and Enter key', () => {
    render(<CareerTimelineChart items={TIMELINE_ITEMS} labels={LABELS} />)

    expect(screen.getAllByRole('button')).toHaveLength(6)
    expect(screen.getByText(/Cut LCP\/TTI by 15–40%/)).toBeTruthy()

    const branderBar = screen.getByRole('button', { name: 'Brander (Dec 2022 – Oct 2023)' })
    fireEvent.click(branderBar)
    expect(branderBar.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(/Scaled storefront flows for 50,000\+ DAU/)).toBeTruthy()

    const risesoftBar = screen.getByRole('button', { name: 'Risesoft (Dec 2023 – Mar 2024)' })
    fireEvent.keyDown(risesoftBar, { key: 'Enter' })
    expect(risesoftBar.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(/Accelerated contract-to-UI delivery by ~15%/)).toBeTruthy()
  })
})
