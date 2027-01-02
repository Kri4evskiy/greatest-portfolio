import { DEFAULT_LOCALE, getTechRadarItems } from '@repo/shared-schemas'
import { LAB_REGISTRY } from '@/entities/interactive-lab/lab-registry'
import {
  AUTHOR_PROFILE,
  AUTHOR_RECOMMENDATIONS,
  THIS_PROJECT_PUBLIC_GUIDES,
} from '@/entities/workfolio-profile/author-profile'
import { getCvDocumentsCollection } from '@/entities/workfolio-profile/cv-file'
import { resolvePublicSiteUrl } from '@/shared/config/env'
import { buildLocalizedUrl } from '@/shared/lib/seo'
import { APP_ROUTES } from '@/shared/routes/app-routes'

export const dynamic = 'force-static'

export function GET() {
  const siteUrl = resolvePublicSiteUrl()
  const techRadar = getTechRadarItems(DEFAULT_LOCALE)
  const cvDocs = getCvDocumentsCollection()
  const cvPdfLines = cvDocs.variants
    .filter((doc) => doc.exists)
    .map((doc) => {
      const label =
        doc.variant === 'ats'
          ? 'Direct Download: ATS Classic PDF Resume (B&W)'
          : 'Direct Download: Visual PDF Resume (Colored)'
      const desc =
        doc.variant === 'ats'
          ? 'Primary monochrome ATS-optimized PDF resume.'
          : 'Compact colored editorial PDF resume with photo.'
      return `- [${label}](${siteUrl}/cv/${encodeURIComponent(doc.fileName)}): ${desc}`
    })

  const lines: string[] = [
    `# ${AUTHOR_PROFILE.fullName.en} — Senior Fullstack TypeScript Engineer (Frontend-Heavy) & Systems Architect`,
    '',
    `> Production-grade Fullstack Engineering Portfolio, Interactive CV, and Protected Second-Brain Knowledge Base (${AUTHOR_PROFILE.yearsOfExperience} years of commercial track record building high-load e-commerce platforms for 50,000+ DAU, node-based XYFlow automation builders, real-time D3.js financial dashboards, and $0/mo EU monorepo architectures).`,
    '',
    `Base URL: ${siteUrl}/`,
    '',
    '### Executive Snapshot',
    '',
    `- **Role & Availability:** ${AUTHOR_PROFILE.roleTitle.en} (${AUTHOR_PROFILE.yearsOfExperience} yrs) · ${AUTHOR_PROFILE.location.en} · ${AUTHOR_PROFILE.spokenLanguages.en}`,
    '- **Signature Impact:** -15–40% LCP/TTI · 50k+ DAU / 10k+ SKUs · -30% faster issue diagnostics · 100% Stripe Embedded checkouts.',
    '- **This Project Own Stack (distinct from past-employer CV stacks):** Next.js 16 (App Router, RSC, Edge `proxy.ts`), React 19 Compiler, Tailwind CSS v4, `@repo/ui` + Storybook 11, TanStack Query v5 (`IndexedDB`), Zustand (UI only), NestJS 12 Native ESM + TCP `telemetry-ms`, `@repo/shared-schemas` (`Zod v4`), Prisma 7 (`Neon PostgreSQL 18`), Upstash Redis EU (`ioredis` + Lua), Sentry v11 + PostHog EU + Telegram Admin Ops, Provider-Agnostic `$0/mo` AI Concierge, TypeScript 7, Biome, Vitest / Supertest / Playwright.',
    `- **Public vs Protected Access Boundary:** Public pages (\`/\`, \`/architecture\`, \`/cv\`, \`/privacy\`) are statically rendered across EN (\`/\`), UA (\`/ua/*\`), and RU (\`/ru/*\`). Protected routes — \`/knowledge-base*\` (${THIS_PROJECT_PUBLIC_GUIDES.length} \`this-project\` architecture guides + domain study notes), \`/lab*\` (${LAB_REGISTRY.length} live sandboxes), and \`/system-status\` — require Email-Verified Edge Web Crypto HS256 JWT + Silent Refresh; unauthenticated direct requests return a \`307\` redirect to \`/?unlock=access\`. Read \`/llms-full.txt\` for full architectural details and guide summaries without hitting auth redirects.`,
    '',
    '## Full Context & Live Runtime',
    '',
    `- [Complete Engineering Dossier & ${techRadar.length} ADRs (llms-full.txt)](${siteUrl}/llms-full.txt): Full single-file Markdown context with commercial experience, education, certifications, LinkedIn endorsements, ${techRadar.length} ADRs, $0/mo EU cloud topology, 4-tier QA pyramid, ${LAB_REGISTRY.length} lab descriptions, and summaries of all ${THIS_PROJECT_PUBLIC_GUIDES.length} this-project architecture blueprints.`,
    `- [Live System Capabilities JSON](${siteUrl}/api/capabilities): Public read-only runtime proof endpoint reporting production mode, PostgreSQL persistence, Redis rate limiter, telemetry mode, active integrations, and OAuth providers.`,
    '',
    '## Public Portfolio & Resume (Canonical EN)',
    '',
    `- [Workfolio Home (EN)](${buildLocalizedUrl(APP_ROUTES.home, 'en')}): Executive profile, impact KPIs, core engineering stack, D3.js career timeline, commercial experience (#experience), and verified LinkedIn endorsements (#endorsements).`,
    `- [Architecture, ${techRadar.length} ADRs & Engineering Backlog (EN)](${buildLocalizedUrl(APP_ROUTES.architecture, 'en')}): Interactive ${techRadar.length}-Technology Radar (#tech-radar), curated this-project Case Studies (#projects), LiveSystemBentoCard, and Engineering Backlog trade-offs (#roadmap).`,
    `- [Interactive CV & ATS Resume (EN)](${buildLocalizedUrl(APP_ROUTES.cv, 'en')}): Complete commercial timeline, hard skills matrix, certifications (#certifications), and dual embedded PDF viewer.`,
    ...cvPdfLines,
    '',
    '## Source Code & Contact',
    '',
    `- [Monorepo Source Code (GitHub)](${AUTHOR_PROFILE.contacts.repoUrl}): Full pnpm 12 + Turborepo TypeScript monorepo (apps/web, apps/api, apps/telemetry-ms, packages/shared-schemas, packages/ui).`,
    `- [GitHub Profile](${AUTHOR_PROFILE.contacts.githubUrl}): Open-source repositories and engineering profile.`,
    `- [LinkedIn Profile](${AUTHOR_PROFILE.contacts.linkedinUrl}): Commercial history, ${AUTHOR_RECOMMENDATIONS.length} verified recommendations, and credentials.`,
    `- [Telegram](${AUTHOR_PROFILE.contacts.telegramUrl}): Direct contact (${AUTHOR_PROFILE.contacts.telegramHandle}).`,
    `- [Email](mailto:${AUTHOR_PROFILE.contacts.email}): Direct engineering inquiries (${AUTHOR_PROFILE.contacts.email}).`,
    '',
    '## Optional',
    '',
    `- [Workfolio Home (UA)](${buildLocalizedUrl(APP_ROUTES.home, 'uk')}): Українська версія портфоліо (усі публічні маршрути доступні з префіксом /ua).`,
    `- [Workfolio Home (RU)](${buildLocalizedUrl(APP_ROUTES.home, 'ru')}): Русскоязычная версия портфолио (все публичные маршруты доступны с префиксом /ru).`,
    `- [Privacy Policy (EN)](${buildLocalizedUrl(APP_ROUTES.privacy, 'en')}): Data minimization, strictly necessary HttpOnly JWT/AI cookies, EU sub-processors, retention, and deletion policy.`,
    `- [Public Sitemap XML](${siteUrl}/sitemap.xml): Complete multilingual hreflang index across EN, UA, and RU for all 4 public routes.`,
    '',
  ]

  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  })
}
