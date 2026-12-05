export const WORKFOLIO_PALETTES = ['default', 'graphite', 'sepia'] as const
export type WorkfolioPalette = (typeof WORKFOLIO_PALETTES)[number]

export interface PaletteSwatchDescriptor {
  id: WorkfolioPalette
  displayName: string
  labelKey: 'paletteDefault' | 'paletteGraphite' | 'paletteSepia'
  hintKey: 'paletteDefaultHint' | 'paletteGraphiteHint' | 'paletteSepiaHint'
  paperColor: string
  accentColor: string
}

/** Single Source of Truth for palette swatches shared between ThemeToggle and Footer Colophon. */
export const PALETTE_SWATCH_META: readonly PaletteSwatchDescriptor[] = [
  {
    id: 'default',
    displayName: 'Warm Paper',
    labelKey: 'paletteDefault',
    hintKey: 'paletteDefaultHint',
    paperColor: 'hsl(40 30% 96%)',
    accentColor: 'hsl(14 68% 41%)',
  },
  {
    id: 'graphite',
    displayName: 'Graphite',
    labelKey: 'paletteGraphite',
    hintKey: 'paletteGraphiteHint',
    paperColor: 'hsl(220 22% 96%)',
    accentColor: 'hsl(224 76% 46%)',
  },
  {
    id: 'sepia',
    displayName: 'Sepia',
    labelKey: 'paletteSepia',
    hintKey: 'paletteSepiaHint',
    paperColor: 'hsl(38 44% 93%)',
    accentColor: 'hsl(348 58% 38%)',
  },
] as const

export const PALETTE_STORAGE_KEY = 'workfolio-palette'

export function isWorkfolioPalette(value: unknown): value is WorkfolioPalette {
  return value === 'default' || value === 'graphite' || value === 'sepia'
}

export function readPaletteFromStorage(): WorkfolioPalette {
  if (typeof window === 'undefined') {
    return 'default'
  }

  try {
    const raw = window.localStorage.getItem(PALETTE_STORAGE_KEY)
    return isWorkfolioPalette(raw) ? raw : 'default'
  } catch {
    return 'default'
  }
}

export function persistPaletteToStorage(palette: WorkfolioPalette): void {
  if (typeof window === 'undefined') {
    return
  }

  try {
    if (palette === 'default') {
      window.localStorage.removeItem(PALETTE_STORAGE_KEY)
    } else {
      window.localStorage.setItem(PALETTE_STORAGE_KEY, palette)
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function applyPaletteToDocument(palette: WorkfolioPalette): void {
  if (typeof document === 'undefined') {
    return
  }

  if (palette === 'default') {
    delete document.documentElement.dataset.palette
  } else {
    document.documentElement.dataset.palette = palette
  }
}

export const PALETTE_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem('${PALETTE_STORAGE_KEY}');if(p==='graphite'||p==='sepia'){document.documentElement.dataset.palette=p;}}catch(e){}})();`
