'use client'

import { Search, X } from 'lucide-react'
import * as React from 'react'
import { cn } from '../lib/utils'
import { Button } from './button'
import { Input, type InputProps } from './input'

export interface SearchInputProps extends Omit<InputProps, 'type' | 'value' | 'onChange'> {
  /** Controlled search query value. */
  value: string
  /** Callback fired immediately when the input value changes or is cleared. */
  onValueChange: (value: string) => void
  /** Accessible label for the clear button shown when value is non-empty. */
  clearLabel?: string | undefined
  /** Optional className for the outer wrapper. */
  containerClassName?: string | undefined
}

export const SearchInput = React.forwardRef<HTMLInputElement, SearchInputProps>(
  (
    { value, onValueChange, clearLabel = 'Clear search', className, containerClassName, disabled, ...inputProps },
    ref,
  ) => (
    <div className={cn('relative flex items-center', containerClassName)}>
      <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
      <Input
        ref={ref}
        type="search"
        value={value}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value)}
        className={cn(
          'pl-8 pr-8 [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden',
          className,
        )}
        {...inputProps}
      />
      {value.length > 0 && !disabled ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => onValueChange('')}
          aria-label={clearLabel}
          className="absolute right-1 top-1/2 -translate-y-1/2 text-muted-foreground hover:bg-transparent hover:text-foreground"
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" />
        </Button>
      ) : null}
    </div>
  ),
)
SearchInput.displayName = 'SearchInput'
