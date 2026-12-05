'use client'

import { Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import type { WorkfolioPalette } from '@/shared/lib/palette'
import { useHasHydratedPalette, usePalette, useUIActions } from '@/shared/store/use-ui-store'

interface PaletteSwatchItem {
  id: WorkfolioPalette
  label: string
  paperColor: string
  accentColor: string
}

const COLOPHON_SWATCHES: readonly PaletteSwatchItem[] = [
  {
    id: 'default',
    label: 'Warm Paper',
    paperColor: 'hsl(40 30% 96%)',
    accentColor: 'hsl(14 68% 41%)',
  },
  {
    id: 'graphite',
    label: 'Graphite',
    paperColor: 'hsl(220 22% 96%)',
    accentColor: 'hsl(224 76% 46%)',
  },
  {
    id: 'sepia',
    label: 'Sepia',
    paperColor: 'hsl(38 44% 93%)',
    accentColor: 'hsl(348 58% 38%)',
  },
]

interface PaletteSwatchesProps {
  label: string
}

export function PaletteSwatches({ label }: PaletteSwatchesProps) {
  const palette = usePalette()
  const hasHydrated = useHasHydratedPalette()
  const { setPalette } = useUIActions()
  const activePalette = hasHydrated ? palette : 'default'

  const handleSelect = (nextPalette: WorkfolioPalette) => {
    setPalette(nextPalette)
    trackEvent(CLIENT_ANALYTICS_EVENTS.paletteChanged, { palette: nextPalette, source: 'footer_colophon' })
  }

  return (
    <div className="inline-flex items-center gap-2">
      <span className="font-mono text-[11px] text-muted-foreground">{label}</span>
      <fieldset className="inline-flex items-center gap-1.5 border-0 p-0" aria-label={label}>
        {COLOPHON_SWATCHES.map((swatch) => {
          const isActive = activePalette === swatch.id
          return (
            <Tooltip key={swatch.id}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={swatch.label}
                  aria-pressed={isActive}
                  onClick={() => handleSelect(swatch.id)}
                  className={`h-4 w-4 rounded-full border transition-transform hover:scale-110 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-accent/60 ${
                    isActive
                      ? 'scale-110 border-foreground ring-2 ring-brand-accent/40 ring-offset-1 ring-offset-surface-subtle'
                      : 'border-border'
                  }`}
                  style={{
                    background: `linear-gradient(135deg, ${swatch.paperColor} 48%, ${swatch.accentColor} 52%)`,
                  }}
                />
              </TooltipTrigger>
              <TooltipContent side="top">{swatch.label}</TooltipContent>
            </Tooltip>
          )
        })}
      </fieldset>
    </div>
  )
}
