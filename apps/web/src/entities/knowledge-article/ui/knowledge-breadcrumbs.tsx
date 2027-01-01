import { ChevronRight } from 'lucide-react'
import type { KnowledgeBreadcrumbItem } from '@/entities/knowledge-content'
import { Link } from '@/shared/i18n/navigation'

export interface BreadcrumbsNavProps {
  rootLabel: string
  items: readonly KnowledgeBreadcrumbItem[]
}

export function BreadcrumbsNav({ rootLabel, items }: BreadcrumbsNavProps) {
  return (
    <nav
      aria-label="Breadcrumb"
      className="mb-4 flex flex-wrap items-center gap-1 font-mono text-xs text-muted-foreground"
    >
      <Link href="/knowledge-base" className="transition-colors hover:text-foreground">
        {rootLabel}
      </Link>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1
        return (
          <span key={item.href} className="inline-flex items-center gap-1">
            <ChevronRight className="h-3 w-3 opacity-60" />
            {isLast ? (
              <span className="font-semibold text-foreground">{item.label}</span>
            ) : (
              <Link href={item.href} className="transition-colors hover:text-foreground">
                {item.label}
              </Link>
            )}
          </span>
        )
      })}
    </nav>
  )
}
