import * as React from 'react'
import { cn } from '../lib/utils'

export interface EditorialSectionHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Monospace section index label, e.g. `01 / CAPABILITIES` */
  indexLabel: string
  /** Main section title (`h2`) */
  title: string
  /** Optional concise lead subtitle */
  description?: string | undefined
  /** Optional right-aligned action or metadata slot */
  action?: React.ReactNode | undefined
  /** Optional id for the heading element (`aria-labelledby` support) */
  headingId?: string | undefined
}

export const EditorialSectionHeader = React.forwardRef<HTMLDivElement, EditorialSectionHeaderProps>(
  ({ className, indexLabel, title, description, action, headingId, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between', className)}
      {...props}
    >
      <div className="space-y-2">
        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {indexLabel}
        </p>
        <h2
          id={headingId}
          className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl sm:leading-[1.15]"
        >
          {title}
        </h2>
        {description ? (
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  ),
)
EditorialSectionHeader.displayName = 'EditorialSectionHeader'
