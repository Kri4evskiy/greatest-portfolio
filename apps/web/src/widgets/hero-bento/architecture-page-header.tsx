import { ArrowDown, ArrowLeft } from 'lucide-react'
import { Link } from '@/shared/i18n/navigation'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { LiveSystemBentoCard } from './live-system-bento-card'

interface ArchitecturePageTocItem {
  number: string
  href: string
  title: string
  meta: string
}

interface ArchitecturePageHeaderProps {
  backToOverview: string
  eyebrow: string
  title: string
  subtitle: string
  onThisPageLabel: string
  tocItems: readonly ArchitecturePageTocItem[]
  architectureNotesCount: number
  labCount: number
}

/**
 * Server Component rendering the two-column `/[locale]/architecture` editorial header:
 * left column holds the heading + open page TOC (`↓`), right column mounts the
 * interactive `LiveSystemBentoCard` client leaf (`↗`).
 */
export function ArchitecturePageHeader({
  backToOverview,
  eyebrow,
  title,
  subtitle,
  onThisPageLabel,
  tocItems,
  architectureNotesCount,
  labCount,
}: ArchitecturePageHeaderProps) {
  return (
    <header className="space-y-6">
      <Link
        href={APP_ROUTES.home}
        className="flex w-fit items-center gap-1.5 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>{backToOverview}</span>
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.95fr] lg:items-stretch lg:gap-10">
        <div className="flex flex-col justify-between gap-6">
          <div className="space-y-2.5">
            <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-brand-accent">{eyebrow}</p>
            <h1 className="max-w-2xl text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl">{title}</h1>
            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{subtitle}</p>
          </div>

          <nav aria-label={onThisPageLabel} className="space-y-2">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {onThisPageLabel}
            </p>
            <div className="divide-y divide-border/50 border-y border-border/60">
              {tocItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="group flex items-center justify-between gap-3 py-2.5 transition-colors hover:text-brand-accent"
                >
                  <span className="flex min-w-0 items-baseline gap-2.5">
                    <span className="font-mono text-[11px] font-medium text-brand-accent">{item.number}</span>
                    <span className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-brand-accent">
                      {item.title}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-muted-foreground">
                    <span>{item.meta}</span>
                    <ArrowDown
                      aria-hidden="true"
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-y-0.5 group-hover:text-brand-accent"
                    />
                  </span>
                </a>
              ))}
            </div>
          </nav>
        </div>

        <LiveSystemBentoCard architectureNotesCount={architectureNotesCount} labCount={labCount} />
      </div>
    </header>
  )
}
