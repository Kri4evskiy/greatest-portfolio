import type { SupportedLocale } from '@repo/shared-schemas'
import { type CommercialExperienceItem, pickLocalized } from '../../author-profile'
import { ExperienceImpactOutcome } from './experience-impact-outcome'

interface ExperienceTimelineRowProps {
  item: CommercialExperienceItem
  locale: SupportedLocale
  impactLabel: string
  projectsLabel?: string | undefined
  variant?: 'home' | 'cv' | undefined
}

/**
 * Shared Server Component rendering a commercial role entry across `/` (`variant="home"`)
 * and `/cv` (`variant="cv"`) while preserving each route's exact editorial rhythm.
 */
export function ExperienceTimelineRow({
  item,
  locale,
  impactLabel,
  projectsLabel,
  variant = 'home',
}: ExperienceTimelineRowProps) {
  const highlights = item.highlights[locale] ?? item.highlights.en
  const isHome = variant === 'home'

  return (
    <div
      className={
        isHome
          ? 'grid gap-4 py-7 print:break-inside-avoid md:grid-cols-[12rem_1fr] md:gap-8'
          : 'grid gap-4 py-6 print:break-inside-avoid md:grid-cols-[11rem_1fr] md:gap-8'
      }
    >
      {/* Left Column: Monospace Period & Domain */}
      <div className="space-y-1">
        <div className="font-mono text-xs font-medium text-foreground">{pickLocalized(item.period, locale)}</div>
        <div className="font-mono text-[11px] text-muted-foreground">{pickLocalized(item.domain, locale)}</div>
      </div>

      {/* Right Column: Company, Role, Em-Dash Highlights, Impact Outcome & Stack Line */}
      <div className="space-y-3">
        <div>
          <h3
            className={
              isHome
                ? 'text-base font-semibold tracking-tight text-foreground sm:text-lg'
                : 'text-base font-semibold tracking-tight text-foreground'
            }
          >
            {item.company}
          </h3>
          <p
            className={
              isHome ? 'text-xs font-medium text-brand-accent sm:text-[13px]' : 'text-xs font-medium text-brand-accent'
            }
          >
            {pickLocalized(item.engagement, locale)}
          </p>
          {item.projects.length > 0 ? (
            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              {isHome
                ? `${projectsLabel ? `${projectsLabel}: ` : ''}${item.projects.join(' · ')}`
                : item.projects.join(' / ')}
            </p>
          ) : null}
        </div>

        <ul
          className={
            isHome
              ? 'space-y-2 text-xs leading-relaxed text-muted-foreground sm:text-sm'
              : 'space-y-1.5 text-xs leading-relaxed text-muted-foreground sm:text-sm'
          }
        >
          {highlights.map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className={isHome ? 'select-none text-muted-foreground/55' : 'select-none text-muted-foreground/60'}
              >
                —
              </span>
              <span className="text-foreground/85">{point}</span>
            </li>
          ))}
        </ul>

        {item.impactOutcome ? (
          <ExperienceImpactOutcome label={impactLabel} outcome={pickLocalized(item.impactOutcome, locale)} />
        ) : null}

        <p className="pt-1 font-mono text-[11px] text-muted-foreground">{item.technologies.join(' · ')}</p>
      </div>
    </div>
  )
}
