import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'
import { cn } from '../lib/utils'

export const badgeVariants = cva('inline-flex items-center gap-1.5 border font-medium transition-colors', {
  variants: {
    variant: {
      default: 'border-transparent bg-primary text-primary-foreground',
      secondary: 'border-border bg-muted text-foreground',
      muted: 'border-transparent bg-muted text-muted-foreground',
      outline: 'border-border bg-transparent text-muted-foreground',
      core: 'border-success/30 bg-success/10 text-success',
      success: 'border-success/30 bg-success/10 text-success',
      production: 'border-info/30 bg-info/10 text-info',
      info: 'border-info/30 bg-info/10 text-info',
      experimental: 'border-chart-4/30 bg-chart-4/10 text-chart-4',
      warning: 'border-warning/30 bg-warning/10 text-warning',
      destructive: 'border-destructive/30 bg-destructive/10 text-destructive',
    },
    size: {
      default: 'rounded-md px-2 py-0.5 text-xs',
      sm: 'rounded-sm px-1.5 py-0.5 text-[10px]',
    },
  },
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
})

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, size, ...props }: BadgeProps): React.JSX.Element {
  return <span className={cn(badgeVariants({ variant, size }), className)} {...props} />
}
