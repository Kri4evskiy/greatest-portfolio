'use client'

export type PasswordStrengthLevel = 'empty' | 'weak' | 'medium' | 'strong'

export interface PasswordStrengthLabels {
  readonly weak: string
  readonly medium: string
  readonly strong: string
  readonly minLengthHint: string
}

export function evaluatePasswordStrength(password: string): PasswordStrengthLevel {
  if (!password) {
    return 'empty'
  }

  let characterClasses = 0
  if (/[a-z]/.test(password)) characterClasses += 1
  if (/[A-Z]/.test(password)) characterClasses += 1
  if (/\d/.test(password)) characterClasses += 1
  if (/[^A-Za-z0-9]/.test(password)) characterClasses += 1

  if ((password.length >= 10 && characterClasses >= 3) || (password.length >= 12 && characterClasses >= 2)) {
    return 'strong'
  }

  if (password.length >= 8 && characterClasses >= 2) {
    return 'medium'
  }

  return 'weak'
}

interface PasswordStrengthMeterProps {
  readonly password: string
  readonly labels: PasswordStrengthLabels
}

export function PasswordStrengthMeter({ password, labels }: PasswordStrengthMeterProps) {
  const level = evaluatePasswordStrength(password)

  if (level === 'empty') {
    return <p className="text-[11px] text-muted-foreground">{labels.minLengthHint}</p>
  }

  const activeSegments = level === 'strong' ? 3 : level === 'medium' ? 2 : 1
  const barColor = level === 'strong' ? 'bg-success' : level === 'medium' ? 'bg-warning' : 'bg-destructive'
  const textColor = level === 'strong' ? 'text-success' : level === 'medium' ? 'text-warning' : 'text-destructive'
  const labelText = level === 'strong' ? labels.strong : level === 'medium' ? labels.medium : labels.weak

  return (
    <div data-testid="password-strength-meter" data-strength={level} className="space-y-1 pt-0.5">
      <div className="grid grid-cols-3 gap-1" aria-hidden="true">
        {[1, 2, 3].map((segment) => (
          <span
            key={segment}
            className={`h-1 rounded-full transition-colors duration-200 ${
              segment <= activeSegments ? barColor : 'bg-muted'
            }`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-muted-foreground">{labels.minLengthHint}</span>
        <span className={`font-medium ${textColor}`}>{labelText}</span>
      </div>
    </div>
  )
}
