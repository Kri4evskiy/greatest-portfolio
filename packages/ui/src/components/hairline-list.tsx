import { Slot } from '@radix-ui/react-slot'
import * as React from 'react'
import { cn } from '../lib/utils'

export interface HairlineListProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Use semantic `<ul>` or `<div>` wrapper */
  asList?: boolean | undefined
}

export const HairlineList = React.forwardRef<HTMLDivElement, HairlineListProps>(
  ({ className, asList = false, ...props }, ref) => {
    if (asList) {
      return (
        <ul
          ref={ref as React.ForwardedRef<HTMLUListElement>}
          className={cn('divide-y divide-border/60 border-y border-border/60', className)}
          {...(props as React.HTMLAttributes<HTMLUListElement>)}
        />
      )
    }

    return <div ref={ref} className={cn('divide-y divide-border/60 border-y border-border/60', className)} {...props} />
  },
)
HairlineList.displayName = 'HairlineList'

export interface HairlineRowProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Adds subtle tonal hover highlight for clickable/interactive rows */
  interactive?: boolean | undefined
  /** Renders child element directly via Radix Slot (useful for `<Link>` or `<button>`) */
  asChild?: boolean | undefined
}

export const HairlineRow = React.forwardRef<HTMLDivElement, HairlineRowProps>(
  ({ className, interactive = false, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'div'
    return (
      <Comp
        ref={ref}
        className={cn(
          'py-3.5 transition-colors',
          interactive && '-mx-3 rounded-lg px-3 hover:bg-surface-subtle/80',
          className,
        )}
        {...props}
      />
    )
  },
)
HairlineRow.displayName = 'HairlineRow'
