'use client'

export type PasswordStrengthLevel = 'empty' | 'weak' | 'medium' | 'strong'
export type PasswordStrengthScore = 0 | 1 | 2 | 3 | 4

export interface PasswordStrengthResult {
  readonly score: PasswordStrengthScore
  readonly level: PasswordStrengthLevel
}

export interface PasswordStrengthLabels {
  readonly weak: string
  readonly medium: string
  readonly strong: string
}

const STRENGTH_SEGMENTS = [1, 2, 3, 4] as const

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) {
    return { score: 0, level: 'empty' }
  }

  let characterClasses = 0
  if (/[a-z]/.test(password)) characterClasses += 1
  if (/[A-Z]/.test(password)) characterClasses += 1
  if (/\d/.test(password)) characterClasses += 1
  if (/[^A-Za-z0-9]/.test(password)) characterClasses += 1

  if ((password.length >= 10 && characterClasses >= 3) || (password.length >= 12 && characterClasses >= 2)) {
    return { score: 4, level: 'strong' }
  }

  if ((password.length >= 8 && characterClasses >= 2) || (password.length >= 6 && characterClasses >= 3)) {
    return { score: 3, level: 'medium' }
  }

  if (password.length >= 8 || (password.length >= 5 && characterClasses >= 2)) {
    return { score: 2, level: 'weak' }
  }

  return { score: 1, level: 'weak' }
}

interface PasswordStrengthMeterProps {
  readonly password: string
  readonly labels: PasswordStrengthLabels
}

export function PasswordStrengthMeter({ password, labels }: PasswordStrengthMeterProps) {
  const { score, level } = evaluatePasswordStrength(password)

  const barColor =
    level === 'strong'
      ? 'bg-success'
      : level === 'medium'
        ? 'bg-warning'
        : level === 'weak'
          ? 'bg-destructive'
          : 'bg-muted'

  const textColor = level === 'strong' ? 'text-success' : level === 'medium' ? 'text-warning' : 'text-destructive'

  const labelText =
    level === 'strong' ? labels.strong : level === 'medium' ? labels.medium : level === 'weak' ? labels.weak : ''

  return (
    <div
      data-testid="password-strength-meter"
      data-strength={level}
      data-score={String(score)}
      className="space-y-1 pt-0.5"
    >
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {STRENGTH_SEGMENTS.map((segment) => (
          <span
            key={segment}
            className={`h-1 rounded-full transition-colors duration-200 ${segment <= score ? barColor : 'bg-muted'}`}
          />
        ))}
      </div>
      <p aria-live="polite" className={`h-4 text-[11px] font-medium leading-4 ${labelText ? textColor : ''}`}>
        {labelText}
      </p>
    </div>
  )
}
