import { Skeleton } from '@repo/ui'

const SKELETON_BAR_HEIGHTS = [
  '28%',
  '46%',
  '34%',
  '62%',
  '40%',
  '72%',
  '54%',
  '38%',
  '66%',
  '48%',
  '82%',
  '58%',
  '44%',
  '70%',
  '52%',
  '76%',
] as const

export function RwaChartSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading market chart"
      className="rounded-xl border border-border/75 bg-surface-subtle/45 p-4 sm:p-5"
    >
      {/* Header Row */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>
        <Skeleton className="h-7 w-44 shrink-0" />
      </div>

      {/* Live Hover Strip */}
      <div className="mb-2 flex min-h-6 items-center">
        <Skeleton className="h-3.5 w-60" />
      </div>

      {/* Focus Chart Area (310px exact match) */}
      <div className="w-full space-y-2">
        <div className="relative flex h-77.5 w-full flex-col justify-between overflow-hidden rounded-md px-2 py-4">
          <div className="pointer-events-none flex flex-1 flex-col justify-between">
            <div className="border-b border-dashed border-border/45" />
            <div className="border-b border-dashed border-border/45" />
            <div className="border-b border-dashed border-border/45" />
            <div className="border-b border-dashed border-border/45" />
          </div>
          <div className="flex h-24 items-end gap-1.5 pt-2">
            {SKELETON_BAR_HEIGHTS.map((height, idx) => (
              <Skeleton key={`rwa-bar-${String(idx)}`} className="flex-1 rounded-xs" style={{ height }} />
            ))}
          </div>
        </div>

        {/* Brush Mini-Chart Footer (62px exact match) */}
        <div className="border-t border-border/50 pt-1">
          <Skeleton className="mb-1 h-3 w-48" />
          <Skeleton className="h-15.5 w-full rounded-md" />
        </div>
      </div>
    </div>
  )
}
