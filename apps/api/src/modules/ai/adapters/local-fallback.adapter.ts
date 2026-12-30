import {
  AI_PROVIDERS,
  AUTHOR_PROFILE,
  AUTHOR_SKILL_GROUPS,
  COMMERCIAL_EXPERIENCE,
  pickLocalized,
  type SupportedLocale,
  TECH_RADAR_COUNT,
} from '@repo/shared-schemas'
import {
  AI_PUBLIC_ROUTES,
  AI_RETRIEVAL_LIMITS,
  AI_STREAM_CHUNK_BATCH_SIZE,
  LOCAL_FALLBACK_MODEL_ID,
} from '../ai.constants.js'
import { type GroundingSearchResult, searchPublicGrounding } from '../utils/ai-grounding-search.util.js'
import { chunkTextForSse } from '../utils/ai-text.util.js'
import type { AiProviderAdapter, AiStreamChunk, AiStreamRequest } from './ai-provider.interface.js'

interface LocalFallbackCopy {
  heading: string
  intro: (name: string, role: string, years: string, location: string) => string
  projectOverview: string[]
  offTopicNotice: string[]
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
    offTopicNotice: [
      `This question appears to be outside the scope of **Workfolio** and **${AUTHOR_PROFILE.fullName.en}'s** public engineering profile.`,
      `I can only answer questions about this project's architecture, tech stack, ${TECH_RADAR_COUNT} ADRs, 5 Engineering Labs, or commercial experience. Try asking about Redis, Next.js 16, security, or explore [Architecture](${AI_PUBLIC_ROUTES.architecture}) and [CV](${AI_PUBLIC_ROUTES.cv}).`,
    ],
    coreCapabilities: 'Core capabilities:',
    exploreFooter: `Explore [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADRs), [CV](${AI_PUBLIC_ROUTES.cv}), and [Privacy](${AI_PUBLIC_ROUTES.privacy}) for full details.`,
    experienceHeading: 'Relevant commercial experience:',
    adrsHeading: 'Related architecture decisions (ADRs):',
    guidesHeading: 'Related Knowledge Base guides (summaries — full articles available after free sign-in):',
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
    offTopicNotice: [
      `Це питання виходить за межі публічного контексту **Workfolio** та інженерного профілю **${AUTHOR_PROFILE.fullName.uk}**.`,
      `Я відповідаю лише на питання про архітектуру й стек цього проєкту, ${TECH_RADAR_COUNT} ADR, 5 лабораторій або комерційний досвід. Спробуйте запитати про Redis, Next.js 16, безпеку або відкрийте [Architecture](${AI_PUBLIC_ROUTES.architecture}) та [CV](${AI_PUBLIC_ROUTES.cv}).`,
    ],
    coreCapabilities: 'Основні напрямки:',
    exploreFooter: `Деталі доступні у [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADR), [CV](${AI_PUBLIC_ROUTES.cv}) та [Privacy](${AI_PUBLIC_ROUTES.privacy}).`,
    experienceHeading: 'Релевантний комерційний досвід:',
    adrsHeading: 'Пов’язані архітектурні рішення (ADR):',
    guidesHeading: 'Пов’язані гайди в Базі знань (короткі описи — повні статті після безкоштовного входу):',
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
    offTopicNotice: [
      `Этот вопрос выходит за рамки публичного контекста **Workfolio** и инженерного профиля **${AUTHOR_PROFILE.fullName.ru}**.`,
      `Я отвечаю только на вопросы об архитектуре и стеке этого проекта, ${TECH_RADAR_COUNT} ADR, 5 лабораториях или коммерческом опыте. Попробуйте спросить про Redis, Next.js 16, безопасность или откройте [Architecture](${AI_PUBLIC_ROUTES.architecture}) и [CV](${AI_PUBLIC_ROUTES.cv}).`,
    ],
    coreCapabilities: 'Основные направления:',
    exploreFooter: `Подробности доступны в [Architecture](${AI_PUBLIC_ROUTES.architecture}) (${TECH_RADAR_COUNT} ADR), [CV](${AI_PUBLIC_ROUTES.cv}) и [Privacy](${AI_PUBLIC_ROUTES.privacy}).`,
    experienceHeading: 'Релевантный коммерческий опыт:',
    adrsHeading: 'Связанные архитектурные решения (ADR):',
    guidesHeading: 'Связанные гайды в Базе знаний (краткие описания — полные статьи после бесплатного входа):',
  },
}

/**
 * Wave 0 deterministic grounded adapter (`$0`, `0ms`, always configured).
 * Powered by `MiniSearch` BM25/TF-IDF over public Workfolio facts with off-topic rejection.
 */
export class LocalFallbackAdapter implements AiProviderAdapter {
  readonly id = AI_PROVIDERS['local-fallback']
  readonly model = LOCAL_FALLBACK_MODEL_ID

  isConfigured(): boolean {
    return true
  }

  /** Emits BM25-matched public portfolio facts as incremental word-preserving SSE chunks. */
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

  private buildDeterministicText(userQuery: string, locale: SupportedLocale): string {
    const copy = LOCAL_FALLBACK_COPY[locale]
    const search = searchPublicGrounding(userQuery, locale)

    if (search.fallbackIntent === 'project_overview') {
      return [copy.heading, '', ...copy.projectOverview, '', copy.exploreFooter].join('\n').trim()
    }

    if (search.fallbackIntent === 'off_topic') {
      return [copy.heading, '', ...copy.offTopicNotice].join('\n').trim()
    }

    if (search.fallbackIntent === 'author_profile') {
      return [
        copy.heading,
        '',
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
      ]
        .join('\n')
        .trim()
    }

    return this.formatDomainResults(search, copy, locale)
  }

  private formatDomainResults(search: GroundingSearchResult, copy: LocalFallbackCopy, locale: SupportedLocale): string {
    const lines: string[] = [copy.heading, '']

    const experienceItems =
      search.fallbackIntent === 'experience_overview'
        ? COMMERCIAL_EXPERIENCE.filter((exp) => exp.featured).slice(0, AI_RETRIEVAL_LIMITS.fallbackMaxExperience)
        : search.experience.slice(0, AI_RETRIEVAL_LIMITS.fallbackMaxExperience).map((entry) => entry.item)

    const adrItems = search.adrs.slice(0, AI_RETRIEVAL_LIMITS.fallbackMaxAdrs).map((entry) => entry.item)
    const guideItems = search.guides.slice(0, AI_RETRIEVAL_LIMITS.fallbackMaxGuides).map((entry) => entry.item)

    if (experienceItems.length > 0) {
      lines.push(copy.experienceHeading)
      for (const exp of experienceItems) {
        const highlights = exp.highlights[locale].join(' ')
        const stackSuffix = exp.technologies.length > 0 ? ` (${exp.technologies.slice(0, 6).join(', ')})` : ''
        lines.push(`- **${exp.company}** (${pickLocalized(exp.period, locale)}): ${highlights}${stackSuffix}`)
      }
      lines.push('')
    }

    if (adrItems.length > 0) {
      lines.push(copy.adrsHeading)
      for (const item of adrItems) {
        lines.push(`- **ADR #${item.adrNumber} · ${item.name}:** ${item.summary}`)
      }
      lines.push('')
    }

    if (guideItems.length > 0) {
      lines.push(copy.guidesHeading)
      for (const guide of guideItems) {
        lines.push(`- **${guide.title}:** ${guide.summary}`)
      }
      lines.push('')
    }

    lines.push(copy.exploreFooter)
    return lines.join('\n').trim()
  }
}
