import {
  AI_PROVIDERS,
  AUTHOR_PROFILE,
  AUTHOR_SKILL_GROUPS,
  COMMERCIAL_EXPERIENCE,
  getTechRadarItems,
  pickLocalized,
  type SupportedLocale,
  TECH_RADAR_COUNT,
  THIS_PROJECT_PUBLIC_GUIDES,
} from '@repo/shared-schemas'
import {
  AI_PUBLIC_ROUTES,
  AI_RETRIEVAL_LIMITS,
  AI_STREAM_CHUNK_BATCH_SIZE,
  LOCAL_FALLBACK_MODEL_ID,
} from '../ai.constants.js'
import { chunkTextForSse, scoreKeywordOverlap, tokenizeForRetrieval } from '../ai-text.util.js'
import type { AiProviderAdapter, AiStreamChunk, AiStreamRequest } from './ai-provider.interface.js'

interface LocalFallbackCopy {
  heading: string
  intro: (name: string, role: string, years: string, location: string) => string
  coreCapabilities: string
  exploreFooter: string
  experienceHeading: string
  adrsHeading: string
  guidesHeading: string
}

const LOCAL_FALLBACK_COPY: Record<SupportedLocale, LocalFallbackCopy> = {
  en: {
    heading: '**Local Offline Answer (Wave 0 Fallback)**',
    intro: (name, role, years, location) => `**${name}** — ${role} (${years} years, ${location}).`,
    coreCapabilities: 'Core capabilities:',
    exploreFooter: `Explore [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADRs), [CV](${AI_PUBLIC_ROUTES.cv}), and [Privacy](${AI_PUBLIC_ROUTES.privacy}) for full details.`,
    experienceHeading: 'Relevant commercial experience:',
    adrsHeading: 'Related architecture decisions (ADRs):',
    guidesHeading: 'Public `this-project` guides:',
  },
  uk: {
    heading: '**Локальна офлайн-відповідь (Wave 0 Fallback)**',
    intro: (name, role, years, location) => `**${name}** — ${role} (${years} років досвіду, ${location}).`,
    coreCapabilities: 'Основні напрямки:',
    exploreFooter: `Деталі доступні у [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADR), [CV](${AI_PUBLIC_ROUTES.cv}) та [Privacy](${AI_PUBLIC_ROUTES.privacy}).`,
    experienceHeading: 'Релевантний комерційний досвід:',
    adrsHeading: 'Пов’язані архітектурні рішення (ADR):',
    guidesHeading: 'Публічні модулі (`this-project`):',
  },
  ru: {
    heading: '**Локальный оффлайн-ответ (Wave 0 Fallback)**',
    intro: (name, role, years, location) => `**${name}** — ${role} (${years} лет опыта, ${location}).`,
    coreCapabilities: 'Основные направления:',
    exploreFooter: `Подробности доступны в [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADR), [CV](${AI_PUBLIC_ROUTES.cv}) и [Privacy](${AI_PUBLIC_ROUTES.privacy}).`,
    experienceHeading: 'Релевантный коммерческий опыт:',
    adrsHeading: 'Связанные архитектурные решения (ADR):',
    guidesHeading: 'Публичные модули (`this-project`):',
  },
}

/**
 * Wave 0 deterministic grounded adapter (`$0`, `0ms`, always configured).
 * Used in local dev without API keys, demo mode, or whenever the global/provider circuit breaker opens.
 */
export class LocalFallbackAdapter implements AiProviderAdapter {
  readonly id = AI_PROVIDERS['local-fallback']
  readonly model = LOCAL_FALLBACK_MODEL_ID

  isConfigured(): boolean {
    return true
  }

  private buildDeterministicText(userQuery: string, locale: SupportedLocale): string {
    const copy = LOCAL_FALLBACK_COPY[locale]
    const tokens = tokenizeForRetrieval(userQuery)
    const adrs = getTechRadarItems(locale)

    const topAdrs = adrs
      .map((item) => ({
        item,
        score: scoreKeywordOverlap(
          tokens,
          `${item.name} ${item.category} ${item.summary} ${item.adrWhy} ${item.adrHow}`,
        ),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, AI_RETRIEVAL_LIMITS.fallbackMaxAdrs)

    const topExperience = COMMERCIAL_EXPERIENCE.map((exp) => ({
      exp,
      score: scoreKeywordOverlap(
        tokens,
        `${exp.company} ${pickLocalized(exp.domain, locale)} ${exp.technologies.join(' ')} ${exp.projects.join(' ')} ${exp.highlights[locale].join(' ')}`,
      ),
    }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, AI_RETRIEVAL_LIMITS.fallbackMaxExperience)

    const topGuides = THIS_PROJECT_PUBLIC_GUIDES.map((guide) => ({
      guide,
      score: scoreKeywordOverlap(tokens, `${guide.title} ${guide.topic} ${guide.summary} ${guide.tags.join(' ')}`),
    }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, AI_RETRIEVAL_LIMITS.fallbackMaxGuides)

    const lines: string[] = [copy.heading, '']

    if (topAdrs.length === 0 && topExperience.length === 0 && topGuides.length === 0) {
      lines.push(
        copy.intro(
          pickLocalized(AUTHOR_PROFILE.fullName, locale),
          pickLocalized(AUTHOR_PROFILE.roleTitle, locale),
          AUTHOR_PROFILE.yearsOfExperience,
          pickLocalized(AUTHOR_PROFILE.location, locale),
        ),
        '',
        copy.coreCapabilities,
        ...AUTHOR_SKILL_GROUPS.map(
          (group) => `- **${pickLocalized(group.label, locale)}:** ${group.skills.join(', ')}`,
        ),
        '',
        copy.exploreFooter,
      )
      return lines.join('\n')
    }

    if (topExperience.length > 0) {
      lines.push(copy.experienceHeading)
      for (const { exp } of topExperience) {
        const highlights = exp.highlights[locale].join(' ')
        const stackSuffix = exp.technologies.length > 0 ? ` (${exp.technologies.slice(0, 6).join(', ')})` : ''
        lines.push(`- **${exp.company}** (${pickLocalized(exp.period, locale)}): ${highlights}${stackSuffix}`)
      }
      lines.push('')
    }

    if (topAdrs.length > 0) {
      lines.push(copy.adrsHeading)
      for (const { item } of topAdrs) {
        lines.push(`- **ADR #${item.adrNumber} · ${item.name}:** ${item.summary}`)
      }
      lines.push('')
    }

    if (topGuides.length > 0) {
      lines.push(copy.guidesHeading)
      for (const { guide } of topGuides) {
        lines.push(`- **${guide.title}:** ${guide.summary}`)
      }
      lines.push('')
    }

    lines.push(copy.exploreFooter)
    return lines.join('\n').trim()
  }

  /** Emits keyword-matched public portfolio facts as incremental word-preserving SSE chunks. */
  async *stream(request: AiStreamRequest): AsyncIterable<AiStreamChunk> {
    if (request.signal.aborted) {
      return
    }
    const text = this.buildDeterministicText(request.userQuery, request.locale)
    for (const chunk of chunkTextForSse(text, AI_STREAM_CHUNK_BATCH_SIZE.localFallback)) {
      if (request.signal.aborted) {
        return
      }
      yield { text: chunk }
    }
  }
}
