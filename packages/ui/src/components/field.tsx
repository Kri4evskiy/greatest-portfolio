import * as React from 'react'
import { cn } from '../lib/utils'

export interface FieldGroupProps extends React.HTMLAttributes<HTMLDivElement> {}

export const FieldGroup = React.forwardRef<HTMLDivElement, FieldGroupProps>(({ className, ...props }, ref) => (
  <div ref={ref} data-slot="field-group" className={cn('space-y-3.5', className)} {...props} />
))
FieldGroup.displayName = 'FieldGroup'

export interface FieldProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Marks the field container invalid via `data-invalid="true"` so labels and slots style automatically. */
  invalid?: boolean | undefined
}

export const Field = React.forwardRef<HTMLDivElement, FieldProps>(({ className, invalid, ...props }, ref) => (
  <div
    ref={ref}
    data-slot="field"
    data-invalid={invalid ? 'true' : undefined}
    className={cn('group/field space-y-1.5', className)}
    {...props}
  />
))
Field.displayName = 'Field'

export interface FieldLabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
  /** Renders a decorative required asterisk (`aria-hidden`) alongside the label text. */
  required?: boolean | undefined
}

export const FieldLabel = React.forwardRef<HTMLLabelElement, FieldLabelProps>(
  ({ className, htmlFor, required, children, ...props }, ref) => (
    <label
      ref={ref}
      htmlFor={htmlFor}
      data-slot="field-label"
      className={cn(
        'block select-none text-xs font-medium leading-none text-foreground transition-colors group-data-[invalid=true]/field:text-destructive',
        className,
      )}
      {...props}
    >
      {children}
      {required ? (
        <span aria-hidden="true" className="ml-0.5 text-destructive">
          *
        </span>
      ) : null}
    </label>
  ),
)
FieldLabel.displayName = 'FieldLabel'

export interface FieldDescriptionProps extends React.HTMLAttributes<HTMLParagraphElement> {}

export const FieldDescription = React.forwardRef<HTMLParagraphElement, FieldDescriptionProps>(
  ({ className, ...props }, ref) => (
    <p
      ref={ref}
      data-slot="field-description"
      className={cn('text-xs leading-relaxed text-muted-foreground', className)}
      {...props}
    />
  ),
)
FieldDescription.displayName = 'FieldDescription'

export interface FieldErrorItem {
  message?: string | undefined
}

export interface FieldErrorProps extends React.HTMLAttributes<HTMLParagraphElement> {
  /** Optional array of validation errors (compatible with React Hook Form `fieldState.error`). */
  errors?: ReadonlyArray<FieldErrorItem | undefined> | undefined
}

export const FieldError = React.forwardRef<HTMLParagraphElement, FieldErrorProps>(
  ({ className, children, errors, ...props }, ref) => {
    const resolvedMessage = React.useMemo(() => {
      if (children) {
        return children
      }
      if (!errors?.length) {
        return null
      }
      const uniqueMessages = Array.from(
        new Set(errors.map((entry) => entry?.message?.trim()).filter((msg): msg is string => Boolean(msg))),
      )
      return uniqueMessages[0] ?? null
    }, [children, errors])

    if (!resolvedMessage) {
      return null
    }

    return (
      <p
        ref={ref}
        role="alert"
        aria-live="polite"
        data-slot="field-error"
        className={cn('text-xs leading-snug text-destructive', className)}
        {...props}
      >
        {resolvedMessage}
      </p>
    )
  },
)
FieldError.displayName = 'FieldError'
