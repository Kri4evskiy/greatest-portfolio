import type { SupportedLocale } from '@repo/shared-schemas'
import { AUTHOR_IMPACT_METRICS, pickLocalized } from '../../author-profile'

interface ImpactMetricsStripProps {
  locale: SupportedLocale
  variant?: 'hero' | 'cv' | undefined
}

/**
 * Shared Server Component rendering the 4-column border-diet impact KPI strip on `/` and `/cv`.
 * Uses spec-valid `<dl><div><dt/> <dd/> <dd/></div></dl>` markup with CSS `order` so the numeric
 * value leads visually while screen readers encounter the label (`<dt>`) before its values (`<dd>`).
 */
export function ImpactMetricsStrip({ locale, variant = 'hero' }: ImpactMetricsStripProps) {
  const isHero = variant === 'hero'

  return (
    <dl
      className={
        isHero
          ? 'grid grid-cols-2 gap-x-5 gap-y-4 border-t border-border/50 pt-5 sm:grid-cols-4 sm:gap-x-4'
          : 'grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4'
      }
    >
      {AUTHOR_IMPACT_METRICS.map((metric) => (
        <div key={metric.id} className="flex flex-col space-y-0.5">
          <dt
            className={
              isHero
                ? 'order-2 text-[11px] font-medium leading-snug text-brand-accent'
                : 'order-2 text-xs font-medium leading-snug text-brand-accent'
            }
          >
            {pickLocalized(metric.label, locale)}
          </dt>
          <dd
            className={
              isHero
                ? 'order-1 font-mono text-xl font-semibold tracking-tight text-foreground sm:text-2xl'
                : 'order-1 font-mono text-xl font-semibold tracking-tight text-foreground'
            }
          >
            {metric.value}
          </dd>
          <dd
            className={
              isHero
                ? 'order-3 text-[10px] leading-snug text-muted-foreground'
                : 'order-3 text-[11px] leading-snug text-muted-foreground'
            }
          >
            {pickLocalized(metric.context, locale)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
