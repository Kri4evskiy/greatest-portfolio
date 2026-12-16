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

export interface HairlineRowButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Adds subtle inset tonal hover surface extending past the list container */
  inset?: boolean | undefined
}

export const HairlineRowButton = React.forwardRef<HTMLButtonElement, HairlineRowButtonProps>(
  ({ className, inset = false, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(
        'w-full cursor-pointer py-3.5 text-left transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-accent/40 disabled:pointer-events-none disabled:opacity-50',
        inset && '-mx-3 w-[calc(100%+1.5rem)] rounded-lg px-3 hover:bg-surface-subtle/80',
        className,
      )}
      {...props}
    />
  ),
)
HairlineRowButton.displayName = 'HairlineRowButton'
