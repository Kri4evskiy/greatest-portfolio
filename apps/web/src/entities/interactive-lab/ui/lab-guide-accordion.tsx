import type { SupportedLocale } from '@repo/shared-schemas'
import { ChevronDown, FlaskConical, Lightbulb, ShieldCheck, Wrench } from 'lucide-react'
import { type LabGuideContent, pickLabCopy } from '../lab-registry'

export interface LabGuideLabels {
  readonly accordionTitle: string
  readonly accordionSubtitle: string
  readonly howItWorksTitle: string
  readonly whatToTryTitle: string
  readonly scopeBoundariesTitle: string
  readonly keyTakeawayTitle: string
}

interface LabGuideAccordionProps {
  readonly guide: LabGuideContent
  readonly locale: SupportedLocale
  readonly labels: LabGuideLabels
}

/**
 * Zero-JS Server Component accordion (`<details>`/`<summary>`) explaining what happens
 * under the hood, what to test, simulation/live boundaries, and the production takeaway.
 */
export function LabGuideAccordion({ guide, locale, labels }: LabGuideAccordionProps) {
  return (
    <details
      data-testid="lab-guide-accordion"
      className="group border-y border-border/70 transition-colors open:border-brand-accent/40"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3.5 select-none [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-foreground">
            {labels.accordionTitle}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">{labels.accordionSubtitle}</p>
        </div>
        <ChevronDown
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 group-open:text-brand-accent"
        />
      </summary>

      <div className="grid gap-px overflow-hidden border-t border-border/60 bg-border/60 sm:grid-cols-2">
        <div className="space-y-1.5 bg-background p-4">
          <h3 className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-foreground">
            <Wrench aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
            <span>{labels.howItWorksTitle}</span>
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">{pickLabCopy(guide.howItWorks, locale)}</p>
        </div>

        <div className="space-y-1.5 bg-background p-4">
          <h3 className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-foreground">
            <FlaskConical aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
            <span>{labels.whatToTryTitle}</span>
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">{pickLabCopy(guide.whatToTry, locale)}</p>
        </div>

        <div className="space-y-1.5 bg-background p-4">
          <h3 className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-foreground">
            <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
            <span>{labels.scopeBoundariesTitle}</span>
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">{pickLabCopy(guide.scopeBoundaries, locale)}</p>
        </div>

        <div className="space-y-1.5 border-l-2 border-l-brand-accent bg-surface-subtle/50 p-4">
          <h3 className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-foreground">
            <Lightbulb aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
            <span>{labels.keyTakeawayTitle}</span>
          </h3>
          <p className="text-xs leading-relaxed text-foreground/90">{pickLabCopy(guide.keyTakeaway, locale)}</p>
        </div>
      </div>
    </details>
  )
}
