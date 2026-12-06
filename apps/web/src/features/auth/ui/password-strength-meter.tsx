'use client'

export type PasswordStrengthLevel = 'empty' | 'weak' | 'medium' | 'strong'
export type PasswordStrengthScore = 0 | 1 | 2 | 3 | 4 | 5
export type PasswordStrengthFilledBars = 0 | 1 | 2 | 3 | 4

export interface PasswordStrengthResult {
  readonly score: PasswordStrengthScore
  readonly filledBars: PasswordStrengthFilledBars
  readonly level: PasswordStrengthLevel
}

export interface PasswordStrengthLabels {
  readonly weak: string
  readonly medium: string
  readonly strong: string
}

const STRENGTH_SEGMENTS = [1, 2, 3, 4] as const
const TRIPLE_REPEAT_REGEX = /(.)\1{2,}/
const REPEATED_PAIR_REGEX = /(.{2})\1{2,}/

/**
 * Evaluates password strength against the 5 industry-standard criteria
 * (Lightswind / Mantine / OWASP) plus lightweight anti-repetition penalties:
 *  1. Length >= 8
 *  2. Lowercase letter (`a-z`)
 *  3. Uppercase letter (`A-Z`)
 *  4. Digit (`0-9`)
 *  5. Special character (`[^A-Za-z0-9]`)
 *
 * Visual progression across 4 bars (matching Mantine / Lightswind UX):
 *  - score 0 (empty):   0/4 muted bars, empty label (reserved height, 0 CLS)
 *  - score 1 (weak):    1/4 red bar   ("Weak")
 *  - score 2 (weak):    2/4 red bars  ("Weak")
 *  - score 3 (medium):  2/4 orange bars ("Medium")
 *  - score 4 (medium):  3/4 orange bars ("Medium")
 *  - score 5 (strong):  4/4 green bars  ("Strong")
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) {
    return { score: 0, filledBars: 0, level: 'empty' }
  }

  let rawScore = 0
  if (password.length >= 8) rawScore += 1
  if (/[a-z]/.test(password)) rawScore += 1
  if (/[A-Z]/.test(password)) rawScore += 1
  if (/\d/.test(password)) rawScore += 1
  if (/[^A-Za-z0-9]/.test(password)) rawScore += 1

  const uniqueChars = new Set(password).size
  const hasRepetitivePattern = TRIPLE_REPEAT_REGEX.test(password) || REPEATED_PAIR_REGEX.test(password)
  const hasLowEntropy = password.length >= 6 && uniqueChars <= 3

  // Penalize trivial repetition (e.g. `1AaAaAaAaAaA`, `aaaa1111`, `abababab`)
  if (hasLowEntropy) {
    rawScore = Math.min(rawScore, 2)
  } else if (hasRepetitivePattern) {
    rawScore = Math.max(1, rawScore - 1)
  }

  // Cap very short passwords (< 5 chars) at Weak even if all 4 character classes are typed (e.g. `1aA!`)
  if (password.length < 5) {
    rawScore = Math.min(rawScore, 2)
  }

  // Strong requires all 5 criteria and sufficient character diversity
  if (rawScore >= 5 && uniqueChars < 6) {
    rawScore = 4
  }

  const score = Math.max(1, Math.min(5, rawScore)) as PasswordStrengthScore

  if (score === 5) {
    return { score: 5, filledBars: 4, level: 'strong' }
  }
  if (score === 4) {
    return { score: 4, filledBars: 3, level: 'medium' }
  }
  if (score === 3) {
    return { score: 3, filledBars: 2, level: 'medium' }
  }
  if (score === 2) {
    return { score: 2, filledBars: 2, level: 'weak' }
  }
  return { score: 1, filledBars: 1, level: 'weak' }
}

interface PasswordStrengthMeterProps {
  readonly password: string
  readonly labels: PasswordStrengthLabels
}

export function PasswordStrengthMeter({ password, labels }: PasswordStrengthMeterProps) {
  const { score, filledBars, level } = evaluatePasswordStrength(password)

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
      data-filled-bars={String(filledBars)}
      className="space-y-1 pt-0.5"
    >
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {STRENGTH_SEGMENTS.map((segment) => (
          <span
            key={segment}
            className={`h-1 rounded-full transition-colors duration-200 ${
              segment <= filledBars ? barColor : 'bg-muted'
            }`}
          />
        ))}
      </div>
      <p aria-live="polite" className={`h-4 text-[11px] font-medium leading-4 ${labelText ? textColor : ''}`}>
        {labelText}
      </p>
    </div>
  )
}
