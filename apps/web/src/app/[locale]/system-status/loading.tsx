import { Skeleton } from '@repo/ui'

export default function SystemStatusLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-10">
      {/* Page Header Skeleton */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="space-y-2.5">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-10 w-full max-w-xl" />
          <Skeleton className="h-5 w-full max-w-2xl" />
        </div>
      </div>

      {/* Underline Tabs Skeleton */}
      <div className="space-y-6">
        <div className="flex items-center gap-5 overflow-hidden border-b border-border/70 pb-2.5">
          <Skeleton className="h-4 w-24 shrink-0" />
          <Skeleton className="h-4 w-36 shrink-0" />
          <Skeleton className="h-4 w-40 shrink-0" />
          <Skeleton className="h-4 w-36 shrink-0" />
        </div>

        <div className="space-y-12 pt-2 sm:space-y-14">
          {/* Module 1: Capabilities Matrix (Variant A) */}
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-60" />
                <Skeleton className="h-8 w-80 max-w-full" />
                <Skeleton className="h-4 w-full max-w-xl" />
              </div>
              <Skeleton className="h-8 w-24 shrink-0" />
            </div>
            <Skeleton className="h-11 w-full rounded-lg" />
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {Array.from({ length: 8 }, (_, idx) => (
                <div
                  key={`status-node-skeleton-${String(idx)}`}
                  className="space-y-2.5 rounded-lg border border-border/60 p-4"
                >
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3.5 w-full" />
                  <Skeleton className="h-3.5 w-2/3" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-3 lg:grid-cols-5">
              {Array.from({ length: 5 }, (_, idx) => (
                <div
                  key={`status-param-skeleton-${String(idx)}`}
                  className={`space-y-1.5 bg-surface-subtle/35 px-3.5 py-2.5 ${idx === 4 ? 'col-span-2 sm:col-span-1' : ''}`}
                >
                  <Skeleton className="h-3 w-16" />
                  <Skeleton className="h-4 w-24" />
                </div>
              ))}
            </div>
          </div>

          {/* Restricted Admin Zone Skeleton */}
          <div className="rounded-xl border border-border/60 border-l-4 border-l-border bg-surface-subtle/40 p-4 sm:p-5">
            <div className="space-y-3">
              <Skeleton className="h-3.5 w-52" />
              <Skeleton className="h-7 w-72 max-w-full" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          </div>

          {/* Module 2: Live Event Log Skeleton */}
          <div className="space-y-4">
            <div className="space-y-2">
              <Skeleton className="h-3.5 w-56" />
              <Skeleton className="h-8 w-72 max-w-full" />
            </div>
            <Skeleton className="h-11 w-full rounded-lg" />
            <div className="divide-y divide-border/60 border-y border-border/60">
              {Array.from({ length: 5 }, (_, idx) => (
                <div key={`status-row-skeleton-${String(idx)}`} className="px-3 py-3">
                  <Skeleton className="h-5 w-full" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
