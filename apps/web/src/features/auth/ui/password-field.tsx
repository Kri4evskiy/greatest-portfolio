'use client'

import { Input } from '@repo/ui'
import { Eye, EyeOff } from 'lucide-react'
import { type ComponentProps, useState } from 'react'

export interface PasswordFieldProps extends Omit<ComponentProps<typeof Input>, 'type'> {
  readonly showPasswordLabel: string
  readonly hidePasswordLabel: string
  readonly isMatchedValid?: boolean
}

const MATCHED_PASSWORD_RING_CLASS = 'border-success focus-visible:border-success focus-visible:ring-success/30'

export function PasswordField({
  showPasswordLabel,
  hidePasswordLabel,
  isMatchedValid = false,
  className = '',
  ...inputProps
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false)

  const inputClassName = ['pr-9 transition-colors', isMatchedValid ? MATCHED_PASSWORD_RING_CLASS : '', className]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="relative">
      <Input type={visible ? 'text' : 'password'} className={inputClassName} {...inputProps} />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? hidePasswordLabel : showPasswordLabel}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}
