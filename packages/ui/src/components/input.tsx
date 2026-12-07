import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'
import { cn } from '../lib/utils'

export const inputVariants = cva(
  'flex h-9 w-full rounded-md border px-3 py-1 text-base text-foreground transition-colors placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:border-ring aria-invalid:border-destructive aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-destructive/25 data-[valid=true]:border-success data-[valid=true]:focus-visible:border-success data-[valid=true]:focus-visible:ring-success/30 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm',
  {
    variants: {
      variant: {
        default: 'border-border bg-background shadow-xs',
        subtle: 'border-border/60 bg-surface-subtle',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement>, VariantProps<typeof inputVariants> {
  /** Highlights the input border with semantic success tokens (`data-valid="true"`). */
  isValid?: boolean | undefined
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, variant, isValid = false, type = 'text', ...props }, ref) => {
    return (
      <input
        type={type}
        data-valid={isValid ? 'true' : undefined}
        className={cn(inputVariants({ variant }), className)}
        ref={ref}
        {...props}
      />
    )
  },
)
Input.displayName = 'Input'
