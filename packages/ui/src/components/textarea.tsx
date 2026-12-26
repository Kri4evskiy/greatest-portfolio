import { cva, type VariantProps } from 'class-variance-authority'
import * as React from 'react'
import { cn } from '../lib/utils'

export const textareaVariants = cva(
  'flex w-full rounded-md text-base text-foreground transition-colors placeholder:text-muted-foreground focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm',
  {
    variants: {
      variant: {
        default:
          'min-h-[72px] border border-border bg-background px-3 py-2 shadow-xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-destructive aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-destructive/25 data-[valid=true]:border-success data-[valid=true]:focus-visible:border-success data-[valid=true]:focus-visible:ring-success/30',
        subtle:
          'min-h-[72px] border border-border/60 bg-surface-subtle px-3 py-2 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 aria-invalid:border-destructive aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-destructive/25 data-[valid=true]:border-success data-[valid=true]:focus-visible:border-success data-[valid=true]:focus-visible:ring-success/30',
        composer:
          'min-h-[44px] border-0 bg-transparent px-0 py-0 shadow-none focus-visible:border-transparent focus-visible:ring-0 aria-invalid:border-transparent aria-invalid:focus-visible:border-transparent aria-invalid:focus-visible:ring-0',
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
