import type { AiStarterPromptId, SupportedLocale } from '@repo/shared-schemas'
import { AUTHOR_PROFILE, COMMERCIAL_EXPERIENCE, TECH_RADAR_COUNT } from '@repo/shared-schemas'
import { AI_PUBLIC_ROUTES } from '../ai.constants.js'

export interface CuratedStarterAnswer {
  text: string
  citations: string[]
}

const featuredCompanies = COMMERCIAL_EXPERIENCE.filter((item) => item.featured)
  .map((item) => item.company)
  .join(', ')

const CURATED_STARTER_ANSWERS: Record<AiStarterPromptId, Record<SupportedLocale, CuratedStarterAnswer>> = {
  stack_overview: {
    en: {
      text: [
        `**${AUTHOR_PROFILE.fullName.en}** (${AUTHOR_PROFILE.roleTitle.en}, ${AUTHOR_PROFILE.yearsOfExperience} years) runs this Workfolio as a strict \`pnpm + Turborepo\` monorepo with **${TECH_RADAR_COUNT} ADRs**:`,
        '',
        '- **Frontend (`apps/web`):** Next.js 16 (App Router, SSG + SSR + RSC + Edge `proxy.ts`), React 19 Compiler, Tailwind CSS v4, TanStack Query v5, Zustand (UI state only), and `@repo/ui` with Storybook.',
        '- **Backend (`apps/api` & `apps/telemetry-ms`):** NestJS 12 Native ESM, shared `Zod v4` contracts (`@repo/shared-schemas`), Prisma 7 + PostgreSQL (Neon), Redis (`ioredis` Lua rate limiting & caching), and TCP telemetry bridged to SSE.',
        '- **AI Gateway (`/api/ai/*`):** Zero-dependency `fetch` + Strategy Pattern over free-tier OpenAI-compatible providers with 60s circuit breakers, 6-key atomic Redis Lua quotas, and instant local fallback.',
        '- **Quality:** Strict TypeScript 7 (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Biome, Vitest, Supertest E2E, live Postgres/Redis integration, and Playwright.',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.architecture, AI_PUBLIC_ROUTES.cv],
    },
    uk: {
      text: [
        `**${AUTHOR_PROFILE.fullName.uk}** (${AUTHOR_PROFILE.roleTitle.uk}, ${AUTHOR_PROFILE.yearsOfExperience} років досвіду) побудував цей Workfolio як суворий монорепозиторій \`pnpm + Turborepo\` з **${TECH_RADAR_COUNT} ADR**:`,
        '',
        '- **Фронтенд (`apps/web`):** Next.js 16 (App Router, SSG + SSR + RSC + Edge `proxy.ts`), React 19 Compiler, Tailwind CSS v4, TanStack Query v5, Zustand (лише UI-стан) та `@repo/ui` зі Storybook.',
        '- **Бекенд (`apps/api` та `apps/telemetry-ms`):** NestJS 12 Native ESM, спільні контракти `Zod v4` (`@repo/shared-schemas`), Prisma 7 + PostgreSQL (Neon), Redis (`ioredis`, атомарні Lua-ліміти та кеш) і TCP-телеметрія через SSE.',
        '- **AI Gateway (`/api/ai/*`):** Нативний `fetch` + Strategy Pattern без зайвих SDK поверх безкоштовних OpenAI-compatible провайдерів, із circuit breaker (60s), 6-key Lua-квотами та локальним fallback.',
        '- **Якість:** Суворий TypeScript 7 (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Biome, Vitest, Supertest E2E, інтеграційні тести Postgres/Redis та Playwright.',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.architecture, AI_PUBLIC_ROUTES.cv],
    },
    ru: {
      text: [
        `**${AUTHOR_PROFILE.fullName.ru}** (${AUTHOR_PROFILE.roleTitle.ru}, ${AUTHOR_PROFILE.yearsOfExperience} лет опыта) построил этот Workfolio как строгий монорепозиторий \`pnpm + Turborepo\` с **${TECH_RADAR_COUNT} ADR**:`,
        '',
        '- **Фронтенд (`apps/web`):** Next.js 16 (App Router, SSG + SSR + RSC + Edge `proxy.ts`), React 19 Compiler, Tailwind CSS v4, TanStack Query v5, Zustand (только UI-состояние) и `@repo/ui` со Storybook.',
        '- **Бэкенд (`apps/api` и `apps/telemetry-ms`):** NestJS 12 Native ESM, общие контракты `Zod v4` (`@repo/shared-schemas`), Prisma 7 + PostgreSQL (Neon), Redis (`ioredis`, атомарные Lua-лимиты и кэш) и TCP-телеметрия через SSE.',
        '- **AI Gateway (`/api/ai/*`):** Нативный `fetch` + Strategy Pattern без лишних SDK поверх бесплатных OpenAI-compatible провайдеров, с circuit breaker (60s), 6-key Lua-квотами и локальным fallback.',
        '- **Качество:** Строгий TypeScript 7 (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), Biome, Vitest, Supertest E2E, интеграционные тесты Postgres/Redis и Playwright.',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.architecture, AI_PUBLIC_ROUTES.cv],
    },
  },
  zero_dollar_cloud: {
    en: {
      text: [
        'This entire Workfolio runs on a strict **`$0/mo` cloud architecture** with zero attached credit cards on LLM providers:',
        '',
        '- **Web & Edge:** Vercel Hobby hosting Next.js 16 SSG/RSC and same-origin API rewrites.',
        '- **API & Microservice:** Render Free with graceful In-Memory fallbacks and zero-SQL/zero-Redis `GET /api/health` probes.',
        '- **Database & Cache:** Neon Serverless PostgreSQL (Scale-to-Zero) + Upstash Redis EU Free (`500k` cmds/mo, guarded by ±10% jitter caching & single-flight coalescing).',
        '- **AI Quota Discipline:** Tier 0 curated answers consume `0` tokens and `0` daily quota; live requests use `< 1,800` input tokens with static KV-prefix caching and a global `180/day` circuit breaker that degrades cleanly to `local-fallback`.',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.architecture],
    },
    uk: {
      text: [
        'Увесь Workfolio працює в межах суворого бюджету **`$0/міс`** без прив’язаних банківських карток до LLM-провайдерів:',
        '',
        '- **Web та Edge:** Vercel Hobby для Next.js 16 SSG/RSC та same-origin перенаправлень API.',
        '- **API та мікросервіс:** Render Free із graceful In-Memory fallback і `GET /api/health` без жодного SQL/Redis запиту.',
        '- **БД та кеш:** Neon Serverless PostgreSQL (Scale-to-Zero) + Upstash Redis EU Free (`500k` команд/міс, із ±10% jitter кешем та single-flight).',
        '- **Дисципліна AI-квот:** Tier 0 готові відповіді витрачають `0` токенів і `0` денної квоти; live-запити тримаються в межах `< 1 800` вхідних токенів із глобальним circuit breaker `180/день`.',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.architecture],
    },
    ru: {
      text: [
        'Весь Workfolio работает в рамках строгого бюджета **`$0/мес`** без привязанных карт у LLM-провайдеров:',
        '',
        '- **Web и Edge:** Vercel Hobby для Next.js 16 SSG/RSC и same-origin проксирования API.',
        '- **API и микросервис:** Render Free с graceful In-Memory fallback и `GET /api/health` без SQL/Redis запросов.',
        '- **БД и кэш:** Neon Serverless PostgreSQL (Scale-to-Zero) + Upstash Redis EU Free (`500k` команд/мес, кэш с ±10% jitter и single-flight).',
        '- **Дисциплина AI-квот:** Tier 0 готовые ответы тратят `0` токенов и `0` дневной квоты; live-запросы укладываются в `< 1 800` входных токенов с глобальным circuit breaker `180/день`.',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.architecture],
    },
  },
  commercial_experience: {
    en: {
      text: [
        `**${AUTHOR_PROFILE.fullName.en}** has **${AUTHOR_PROFILE.yearsOfExperience} years** of commercial experience across ${COMMERCIAL_EXPERIENCE.length} companies (featured: **${featuredCompanies}**):`,
        '',
        '- **Superscript Systems (Mar 2024 – Jul 2026):** Reduced LCP/TTI by 15–40% across 2 production platforms, built XYFlow (React Flow) node automation builders, integrated Sentry + PostHog and Stripe Embedded.',
        '- **Risesoft (Dec 2023 – Mar 2024):** Built end-to-end typesafe T3 Stack layers (Next.js, tRPC, Prisma) and 8+ real-time D3.js financial dashboards for RWA tokenization.',
        '- **Brander (Dec 2022 – Oct 2023):** High-load e-commerce including `shop.kyivstar.ua` (50,000+ DAU, 10,000+ SKUs), WebSocket + Redux Toolkit admin sync, and mentoring 2 junior engineers.',
        '- **Earlier:** DevsX (wellness MVP, 25+ UI components), AIHelps (`suplery.com`, 40+ Figma screens), and Velas Network AG (`velas.com`).',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.cv],
    },
    uk: {
      text: [
        `**${AUTHOR_PROFILE.fullName.uk}** має **${AUTHOR_PROFILE.yearsOfExperience} років** комерційного досвіду у ${COMMERCIAL_EXPERIENCE.length} компаніях (ключові: **${featuredCompanies}**):`,
        '',
        '- **Superscript Systems (Бер 2024 – Лип 2026):** Знизив LCP/TTI на 15–40% на 2 продакшен-платформах, створив конструктори автоматизацій на XYFlow (React Flow), впровадив Sentry + PostHog і Stripe Embedded.',
        '- **Risesoft (Гру 2023 – Бер 2024):** Типобезпечний T3 Stack (Next.js, tRPC, Prisma) та 8+ real-time D3.js дашбордів для токенізації RWA.',
        '- **Brander (Гру 2022 – Жов 2023):** Високонавантажений e-commerce (`shop.kyivstar.ua`, 50 000+ DAU, 10 000+ SKU), WebSocket + Redux Toolkit адмін-панелі та менторинг 2 розробників.',
        '- **Раніше:** DevsX (MVP + 25+ UI-компонентів), AIHelps (`suplery.com`, 40+ екранів Figma), Velas Network AG (`velas.com`).',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.cv],
    },
    ru: {
      text: [
        `**${AUTHOR_PROFILE.fullName.ru}** имеет **${AUTHOR_PROFILE.yearsOfExperience} лет** коммерческого опыта в ${COMMERCIAL_EXPERIENCE.length} компаниях (ключевые: **${featuredCompanies}**):`,
        '',
        '- **Superscript Systems (Мар 2024 – Июл 2026):** Снизил LCP/TTI на 15–40% на 2 продакшен-платформах, спроектировал нодовые конструкторы на XYFlow (React Flow), внедрил Sentry + PostHog и Stripe Embedded.',
        '- **Risesoft (Дек 2023 – Мар 2024):** Типобезопасный T3 Stack (Next.js, tRPC, Prisma) и 8+ real-time D3.js дашбордов для токенизации RWA.',
        '- **Brander (Дек 2022 – Окт 2023):** Высоконагруженный e-commerce (`shop.kyivstar.ua`, 50 000+ DAU, 10 000+ SKU), WebSocket + Redux Toolkit админ-синхронизация и менторинг 2 разработчиков.',
        '- **Ранее:** DevsX (MVP + 25+ UI-компонентов), AIHelps (`suplery.com`, 40+ экранов Figma), Velas Network AG (`velas.com`).',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.cv],
    },
  },
  security_architecture: {
    en: {
      text: [
        'Security is enforced in depth across Edge, API, Redis, and the AI Gateway:',
        '',
        '- **Authentication:** Async `crypto.scrypt`, 6-digit OTP via HTTPS Brevo, 15m zero-PII `HttpOnly` HS256 JWT + 7d rotating refresh tokens with Lua reuse detection, and Google/GitHub OAuth PKCE S256.',
        '- **Edge & HTTP Perimeter:** Next.js 16 `proxy.ts` using native Web Crypto (`crypto.subtle`), strict CSP/HSTS, NestJS Helmet, JSON-only `CsrfOriginMiddleware`, and 100kb payload limit.',
        '- **AI Anti-Abuse (4 Layers):** Signed `HttpOnly` `kb_ai_guest_id` cookie (`Path=/api/ai`, 0 PII), invisible Cloudflare Turnstile (`action=ai_chat`, Redis replay shield), atomic 6-key Lua quotas (`MAX(IP, Cookie)`), and a `180/day` global circuit breaker.',
        '- **OWASP LLM Hygiene:** Unicode Tag/bidi stripping, `<user_question>` prompt boundaries, 100% read-only Q&A (no tool calling), Sentry secret scrubbing, and XSS-safe markdown rendering.',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.architecture],
    },
    uk: {
      text: [
        'Безпека реалізована багаторівнево на Edge, API, Redis та AI Gateway:',
        '',
        '- **Аутентифікація:** Async `crypto.scrypt`, 6-значний OTP через HTTPS Brevo, 15m zero-PII `HttpOnly` HS256 JWT + 7d rotating refresh із Lua reuse detection і Google/GitHub OAuth PKCE S256.',
        '- **Edge та HTTP периметр:** Next.js 16 `proxy.ts` на нативному Web Crypto (`crypto.subtle`), суворий CSP/HSTS, NestJS Helmet, JSON-only `CsrfOriginMiddleware` і ліміт тіла 100kb.',
        '- **Захист AI (4 рівні):** Підписана `HttpOnly` кука `kb_ai_guest_id` (`Path=/api/ai`, 0 PII), Cloudflare Turnstile (`action=ai_chat`, Redis replay shield), атомарний 6-key Lua (`MAX(IP, Cookie)`) та глобальний circuit breaker `180/день`.',
        '- **OWASP LLM гігієна:** Очищення Unicode Tag/bidi, теги `<user_question>`, 100% read-only Q&A (без tool calling), Sentry scrubbing і XSS-безпечний рендеринг.',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.architecture],
    },
    ru: {
      text: [
        'Безопасность выстроена эшелонированно на Edge, API, Redis и AI Gateway:',
        '',
        '- **Аутентификация:** Async `crypto.scrypt`, 6-значный OTP через HTTPS Brevo, 15m zero-PII `HttpOnly` HS256 JWT + 7d rotating refresh с Lua reuse detection и Google/GitHub OAuth PKCE S256.',
        '- **Edge и HTTP периметр:** Next.js 16 `proxy.ts` на нативном Web Crypto (`crypto.subtle`), строгий CSP/HSTS, NestJS Helmet, JSON-only `CsrfOriginMiddleware` и лимит тела 100kb.',
        '- **Защита AI (4 уровня):** Подписанная `HttpOnly` кука `kb_ai_guest_id` (`Path=/api/ai`, 0 PII), Cloudflare Turnstile (`action=ai_chat`, Redis replay shield), атомарный 6-key Lua (`MAX(IP, Cookie)`) и глобальный circuit breaker `180/день`.',
        '- **OWASP LLM гигиена:** Очистка Unicode Tag/bidi, границы `<user_question>`, 100% read-only Q&A (без tool calling), Sentry scrubbing и XSS-безопасный рендеринг.',
      ].join('\n'),
      citations: [AI_PUBLIC_ROUTES.architecture],
    },
  },
}

/** Returns the pre-authored, zero-token Tier 0 answer and public route citations for a starter chip. */
export function getCuratedStarterAnswer(starterId: AiStarterPromptId, locale: SupportedLocale): CuratedStarterAnswer {
  return CURATED_STARTER_ANSWERS[starterId][locale]
}
