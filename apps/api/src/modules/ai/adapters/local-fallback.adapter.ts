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
import {
  chunkTextForSse,
  classifyProjectQueryIntent,
  scoreKeywordOverlap,
  tokenizeForRetrieval,
} from '../ai-text.util.js'
import type { AiProviderAdapter, AiStreamChunk, AiStreamRequest } from './ai-provider.interface.js'

interface LocalFallbackCopy {
  heading: string
  intro: (name: string, role: string, years: string, location: string) => string
  projectOverview: string[]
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
    projectOverview: [
      `**Workfolio** is a production-grade Full-Stack Engineering Portfolio & Knowledge Base built by **${AUTHOR_PROFILE.fullName.en}** (${AUTHOR_PROFILE.roleTitle.en}, ${AUTHOR_PROFILE.yearsOfExperience} years) as a strict \`pnpm 12 + Turborepo 2\` monorepo on a **$0/mo EU free-tier cloud stack**:`,
      '',
      '- **This Project Own Stack:** Next.js 16 (App Router, RSC, Edge `proxy.ts`), React 19 Compiler, Tailwind CSS v4, `@repo/ui` + Storybook, TanStack Query v5, Zustand (UI state only), NestJS 12 Native ESM (REST/SSE + TCP `telemetry-ms`), `@repo/shared-schemas` (`Zod v4`), Prisma 7 (Neon PostgreSQL), Upstash Redis (`ioredis` Lua), TypeScript 7, Biome.',
      `- **Public Sections:** [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADRs & Engineering Backlog), [CV](${AI_PUBLIC_ROUTES.cv}) (full career timeline & downloadable ATS PDF), and [Privacy](${AI_PUBLIC_ROUTES.privacy}) (data minimization & \`HttpOnly\` cookies).`,
      '- **Signed-in Workspace (free account):** 3-tier multilingual MDX Knowledge Base (`/knowledge-base`), **5 interactive Engineering Labs** (`/lab`: XYFlow Architecture DAG, Redis Playground, High-Load Storefront Web Worker, RWA On-Chain D3.js Explorer, React 19 Compiler), and `/system-status` (Live SSE & API Inspector).',
    ],
    coreCapabilities: 'Core capabilities:',
    exploreFooter: `Explore [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADRs), [CV](${AI_PUBLIC_ROUTES.cv}), and [Privacy](${AI_PUBLIC_ROUTES.privacy}) for full details.`,
    experienceHeading: 'Relevant commercial experience:',
    adrsHeading: 'Related architecture decisions (ADRs):',
    guidesHeading: 'Public `this-project` guides:',
  },
  uk: {
    heading: '**Локальна офлайн-відповідь (Wave 0 Fallback)**',
    intro: (name, role, years, location) => `**${name}** — ${role} (${years} років досвіду, ${location}).`,
    projectOverview: [
      `**Workfolio** — публічне інженерне портфоліо та база знань **${AUTHOR_PROFILE.fullName.uk}** (${AUTHOR_PROFILE.roleTitle.uk}, ${AUTHOR_PROFILE.yearsOfExperience} років досвіду), побудовані як монорепозиторій \`pnpm 12 + Turborepo 2\` у межах хмарного бюджету **$0/міс (EU)**:`,
      '',
      '- **Власний стек проєкту:** Next.js 16 (App Router, RSC, Edge `proxy.ts`), React 19 Compiler, Tailwind CSS v4, `@repo/ui` + Storybook, TanStack Query v5, Zustand (лише UI), NestJS 12 Native ESM (REST/SSE + TCP `telemetry-ms`), `@repo/shared-schemas` (`Zod v4`), Prisma 7 (Neon PostgreSQL), Upstash Redis (`ioredis` Lua), TypeScript 7, Biome.',
      `- **Публічні розділи:** [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADR та інженерний беклог), [CV](${AI_PUBLIC_ROUTES.cv}) (повний таймлайн та ATS PDF) і [Privacy](${AI_PUBLIC_ROUTES.privacy}) (мінімізація даних та \`HttpOnly\` cookies).`,
      '- **Інтерактивний Workspace (безкоштовний вхід):** 3-рівнева база знань MDX (`/knowledge-base`, EN/UK/RU), **5 пісочниць Engineering Lab** (`/lab`: XYFlow Architecture DAG, Redis Playground, High-Load Storefront Web Worker, RWA On-Chain D3.js Explorer, React 19 Compiler) і `/system-status` (живий SSE та інспектор API).',
    ],
    coreCapabilities: 'Основні напрямки:',
    exploreFooter: `Деталі доступні у [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADR), [CV](${AI_PUBLIC_ROUTES.cv}) та [Privacy](${AI_PUBLIC_ROUTES.privacy}).`,
    experienceHeading: 'Релевантний комерційний досвід:',
    adrsHeading: 'Пов’язані архітектурні рішення (ADR):',
    guidesHeading: 'Публічні модулі (`this-project`):',
  },
  ru: {
    heading: '**Локальный оффлайн-ответ (Wave 0 Fallback)**',
    intro: (name, role, years, location) => `**${name}** — ${role} (${years} лет опыта, ${location}).`,
    projectOverview: [
      `**Workfolio** — публичное инженерное портфолио и база знаний **${AUTHOR_PROFILE.fullName.ru}** (${AUTHOR_PROFILE.roleTitle.ru}, ${AUTHOR_PROFILE.yearsOfExperience} лет опыта), построенные как монорепозиторий \`pnpm 12 + Turborepo 2\` в рамках облачного бюджета **$0/мес (EU)**:`,
      '',
      '- **Собственный стек проекта:** Next.js 16 (App Router, RSC, Edge `proxy.ts`), React 19 Compiler, Tailwind CSS v4, `@repo/ui` + Storybook, TanStack Query v5, Zustand (только UI), NestJS 12 Native ESM (REST/SSE + TCP `telemetry-ms`), `@repo/shared-schemas` (`Zod v4`), Prisma 7 (Neon PostgreSQL), Upstash Redis (`ioredis` Lua), TypeScript 7, Biome.',
      `- **Публичные разделы:** [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADR и инженерный бэклог), [CV](${AI_PUBLIC_ROUTES.cv}) (полный таймлайн и ATS PDF) и [Privacy](${AI_PUBLIC_ROUTES.privacy}) (минимизация данных и \`HttpOnly\` cookies).`,
      '- **Интерактивный Workspace (бесплатный вход):** 3-уровневая база знаний MDX (`/knowledge-base`, EN/UK/RU), **5 песочниц Engineering Lab** (`/lab`: XYFlow Architecture DAG, Redis Playground, High-Load Storefront Web Worker, RWA On-Chain D3.js Explorer, React 19 Compiler) и `/system-status` (живой SSE и инспектор API).',
    ],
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
    const projectIntent = classifyProjectQueryIntent(tokens)

    if (projectIntent.isGeneralProjectOverview) {
      return [copy.heading, '', ...copy.projectOverview, '', copy.exploreFooter].join('\n').trim()
    }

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

    const topExperience = projectIntent.suppressEmployerFallback
      ? []
      : COMMERCIAL_EXPERIENCE.map((exp) => ({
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
