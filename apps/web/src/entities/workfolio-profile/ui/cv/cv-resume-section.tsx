import type { ReactNode } from 'react'

interface CvResumeSectionProps {
  id?: string | undefined
  heading: string
  action?: ReactNode | undefined
  layout?: 'split' | 'stack' | undefined
  first?: boolean | undefined
  children: ReactNode
}

/**
 * Semantic section wrapper for `/cv` structured resume blocks eliminating repeated
 * hairline divider and monospace heading boilerplate without introducing a generic Box primitive.
 */
export function CvResumeSection({
  id,
  heading,
  action,
  layout = 'split',
  first = false,
  children,
}: CvResumeSectionProps) {
  const borderClass = first ? '' : 'border-t border-border/60 pt-8'
  const scrollClass = id ? 'scroll-mt-20' : ''

  if (layout === 'split') {
    const splitClasses = ['grid gap-3 md:grid-cols-[11rem_1fr] md:gap-8', borderClass, scrollClass]
      .filter(Boolean)
      .join(' ')

    return (
      <section id={id} className={splitClasses}>
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {heading}
        </h2>
        {children}
      </section>
    )
  }

  const stackClasses = [action ? 'space-y-5' : 'space-y-6', borderClass, scrollClass].filter(Boolean).join(' ')

  return (
    <section id={id} className={stackClasses}>
      {action ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {heading}
          </h2>
          <div className="print:hidden">{action}</div>
        </div>
      ) : (
        <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {heading}
        </h2>
      )}
      {children}
    </section>
  )
}
