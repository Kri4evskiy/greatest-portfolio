import fs from 'node:fs'
import path from 'node:path'
import { cache } from 'react'

export type CvDocumentVariant = 'ats' | 'visual'

export interface CvFileMetadata {
  exists: boolean
  fileName: string
  publicUrl: string
  downloadFileName: string
  sizeKb: number
  updatedAt: string
}

export interface CvDocumentOption extends CvFileMetadata {
  variant: CvDocumentVariant
}

export interface CvDocumentsCollection {
  defaultVariant: CvDocumentVariant
  primary: CvDocumentOption
  variants: readonly CvDocumentOption[]
}

const DOWNLOAD_FILE_NAMES: Record<CvDocumentVariant, string> = {
  ats: 'Stanislav_Krychevskyi_CV_ATS.pdf',
  visual: 'Stanislav_Krychevskyi_CV_Visual.pdf',
}

const COLORED_PDF_PATTERN = /colou?red/i

function resolveCvDirectory(): string {
  const candidates = [path.join(process.cwd(), 'public', 'cv'), path.join(process.cwd(), 'apps', 'web', 'public', 'cv')]

  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      return dir
    }
  }

  return candidates[0] ?? path.join(process.cwd(), 'public', 'cv')
}

function classifyCvVariant(fileName: string): CvDocumentVariant {
  return COLORED_PDF_PATTERN.test(fileName) ? 'visual' : 'ats'
}

function buildMissingFallbackOption(): CvDocumentOption {
  const fallbackName = DOWNLOAD_FILE_NAMES.ats
  return {
    variant: 'ats',
    exists: false,
    fileName: fallbackName,
    publicUrl: `/cv/${fallbackName}`,
    downloadFileName: fallbackName,
    sizeKb: 0,
    updatedAt: '',
  }
}

/**
 * Deterministically loads available CV PDFs inside `apps/web/public/cv/` by filename
 * (never `mtimeMs`, which becomes identical after git clones / CI builds).
 * Always places the monochrome ATS PDF first as the default variant when present.
 */
export const getCvDocumentsCollection = cache(function getCvDocumentsCollection(): CvDocumentsCollection {
  const cvDir = resolveCvDirectory()
  const fallback = buildMissingFallbackOption()

  if (!fs.existsSync(cvDir)) {
    return {
      defaultVariant: fallback.variant,
      primary: fallback,
      variants: [fallback],
    }
  }

  const pdfEntries = fs
    .readdirSync(cvDir)
    .filter((name) => name.toLowerCase().endsWith('.pdf'))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => {
      const fullPath = path.join(cvDir, name)
      const stat = fs.statSync(fullPath)
      const variant = classifyCvVariant(name)
      const versionToken = Math.floor(stat.mtimeMs)
      return {
        variant,
        exists: true,
        fileName: name,
        publicUrl: `/cv/${encodeURIComponent(name)}?v=${versionToken}`,
        downloadFileName: DOWNLOAD_FILE_NAMES[variant],
        sizeKb: Math.max(1, Math.round(stat.size / 1024)),
        updatedAt: stat.mtime.toISOString().slice(0, 10),
      } satisfies CvDocumentOption
    })

  const atsOption = pdfEntries.find((entry) => entry.variant === 'ats')
  const visualOption = pdfEntries.find((entry) => entry.variant === 'visual')

  const variants: CvDocumentOption[] = []
  if (atsOption) {
    variants.push(atsOption)
  }
  if (visualOption) {
    variants.push(visualOption)
  }

  const primary = variants[0] ?? fallback
  if (variants.length === 0) {
    variants.push(fallback)
  }

  return {
    defaultVariant: primary.variant,
    primary,
    variants,
  }
})

/**
 * Returns the primary (default ATS monochrome) CV PDF metadata.
 */
export const getLatestCvFileMetadata = cache(function getLatestCvFileMetadata(): CvFileMetadata {
  return getCvDocumentsCollection().primary
})
