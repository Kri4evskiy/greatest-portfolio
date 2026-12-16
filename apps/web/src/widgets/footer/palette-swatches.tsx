'use client'

import { Button, Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { PALETTE_SWATCH_META, type WorkfolioPalette } from '@/shared/lib/palette'
import { useHasHydratedPalette, usePalette, useUIActions } from '@/shared/store/use-ui-store'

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
    <div className="inline-flex items-center gap-1">
      <span className="font-mono text-[11px] text-muted-foreground">{label}</span>
      <fieldset className="inline-flex items-center border-0 p-0" aria-label={label}>
        {PALETTE_SWATCH_META.map((swatch) => {
          const isActive = activePalette === swatch.id
          return (
            <Tooltip key={swatch.id}>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={swatch.displayName}
                  aria-pressed={isActive}
                  onClick={() => handleSelect(swatch.id)}
                  className="group cursor-pointer rounded-full hover:bg-transparent focus-visible:ring-brand-accent/60"
                >
                  <span
                    aria-hidden="true"
                    className={`h-4 w-4 rounded-full border transition-transform group-hover:scale-110 ${
                      isActive
                        ? 'scale-110 border-foreground ring-2 ring-brand-accent/40 ring-offset-1 ring-offset-surface-subtle'
                        : 'border-border'
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${swatch.paperColor} 48%, ${swatch.accentColor} 52%)`,
                    }}
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top">{swatch.displayName}</TooltipContent>
            </Tooltip>
          )
        })}
      </fieldset>
    </div>
  )
}
