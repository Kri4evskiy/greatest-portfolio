'use client'

import { Eye, EyeOff } from 'lucide-react'
import * as React from 'react'
import { cn } from '../lib/utils'
import { Button } from './button'
import { Input, type InputProps } from './input'

export interface PasswordInputProps extends Omit<InputProps, 'type'> {
  /** Accessible label for the visibility toggle when password is hidden. */
  showPasswordLabel?: string | undefined
  /** Accessible label for the visibility toggle when password is visible. */
  hidePasswordLabel?: string | undefined
  /** Highlights the input border with semantic success tokens (e.g., matching confirmation password). */
  isValid?: boolean | undefined
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  (
    {
      showPasswordLabel = 'Show password',
      hidePasswordLabel = 'Hide password',
      isValid = false,
      className,
      disabled,
      ...inputProps
    },
    ref,
  ) => {
    const [visible, setVisible] = React.useState(false)

    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          disabled={disabled}
          isValid={isValid}
          className={cn(
            'pr-9',
            isValid && 'border-success focus-visible:border-success focus-visible:ring-success/30',
            className,
          )}
          {...inputProps}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          disabled={disabled}
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? hidePasswordLabel : showPasswordLabel}
          aria-pressed={visible}
          className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:bg-transparent hover:text-foreground"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </Button>
      </div>
    )
  },
)
PasswordInput.displayName = 'PasswordInput'
