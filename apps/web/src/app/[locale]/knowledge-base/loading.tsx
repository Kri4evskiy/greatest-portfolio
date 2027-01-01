import { Skeleton } from '@repo/ui'
import { KnowledgeDirectorySkeleton } from '@/entities/knowledge-article/ui/knowledge-skeletons'

export default function KnowledgeBaseLoading() {
  return (
    <div className="space-y-8">
      <div className="space-y-2.5 border-b border-border/60 pb-6">
        <Skeleton className="h-3.5 w-56 rounded-sm" />
        <Skeleton className="h-9 w-2/3 sm:h-10" />
        <Skeleton className="h-4 w-full max-w-3xl" />
        <Skeleton className="h-4 w-4/5 max-w-2xl" />
      </div>

      <Skeleton className="h-28 w-full rounded-xl" />

      <KnowledgeDirectorySkeleton />
    </div>
  )
}
