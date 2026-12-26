import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'
import { cn } from '../lib/utils'

export const textareaVariants = cva(
  'flex min-h-[72px] w-full rounded-md border px-3 py-2 text-base text-foreground transition-colors placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:border-ring aria-invalid:border-destructive aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-destructive/25 data-[valid=true]:border-success data-[valid=true]:focus-visible:border-success data-[valid=true]:focus-visible:ring-success/30 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm',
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

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    VariantProps<typeof textareaVariants> {
  /** Highlights the textarea border with semantic success tokens (`data-valid="true"`). */
  isValid?: boolean | undefined
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, variant, isValid = false, ...props }, ref) => {
    return (
      <textarea
        data-valid={isValid ? 'true' : undefined}
        className={cn(textareaVariants({ variant }), className)}
        ref={ref}
        {...props}
      />
    )
  },
)
Textarea.displayName = 'Textarea'
