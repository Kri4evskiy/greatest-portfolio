import type { SupportedLocale } from '@repo/shared-schemas'

export type LabTier = 'client-island' | 'live-backend'
export type LabWave = 1 | 2
export type LabStatus = 'preview' | 'live'
export type LabBackendCapability = 'redisCache' | 'rateLimiter'

export type LocalizedLabCopy = Readonly<Record<SupportedLocale, string>>

export interface LabGuideContent {
  readonly howItWorks: LocalizedLabCopy
  readonly whatToTry: LocalizedLabCopy
  readonly scopeBoundaries: LocalizedLabCopy
  readonly keyTakeaway: LocalizedLabCopy
}

export interface LabDefinition {
  readonly slug: string
  readonly tier: LabTier
  readonly wave: LabWave
  readonly status: LabStatus
  readonly title: LocalizedLabCopy
  readonly summary: LocalizedLabCopy
  readonly techStack: readonly string[]
  readonly relatedArticlePaths: readonly string[]
  readonly backendCapabilities?: readonly LabBackendCapability[]
  readonly guide: LabGuideContent
}
