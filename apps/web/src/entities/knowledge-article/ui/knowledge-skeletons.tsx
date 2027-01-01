import { Skeleton } from '@repo/ui'

export function KnowledgeDirectorySkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pb-1">
        <Skeleton className="h-6 w-40 rounded-sm" />
        <Skeleton className="h-4 w-32 rounded-sm" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, idx) => (
          <Skeleton key={`kb-dir-skeleton-${String(idx)}`} className="h-36 w-full rounded-xl" />
        ))}
      </div>
    </div>
  )
}

export function ArticleBodySkeleton() {
  return (
    <div className="space-y-4 py-4">
      <Skeleton className="h-7 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-48 w-full rounded-xl" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
    </div>
  )
}
