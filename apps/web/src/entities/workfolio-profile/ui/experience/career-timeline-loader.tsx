'use client'

import dynamic from 'next/dynamic'
import type { CareerTimelineItem, CareerTimelineLabels } from '../../lib/career-timeline'

const LazyCareerTimelineChart = dynamic(
  () => import('./career-timeline-chart').then((module) => module.CareerTimelineChart),
  {
    ssr: false,
    loading: () => (
      <div aria-hidden="true" className="min-h-67 rounded-xl border border-border/75 bg-surface-subtle/45 p-4 sm:p-5" />
    ),
  },
)

interface CareerTimelineLoaderProps {
  items: readonly CareerTimelineItem[]
  labels: CareerTimelineLabels
}

/** Lazy client boundary keeping D3 (`scaleTime`) out of the initial SSR/LCP bundle with zero CLS. */
export function CareerTimelineLoader({ items, labels }: CareerTimelineLoaderProps) {
  return <LazyCareerTimelineChart items={items} labels={labels} />
}
