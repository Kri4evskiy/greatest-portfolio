import { DEFAULT_LOCALE, getTechRadarItems } from '@repo/shared-schemas'
import { getKnowledgeTree, type KnowledgeTreeNode, type MdxArticleFrontmatter } from '@/entities/knowledge-content'
import {
  AUTHOR_CERTIFICATIONS,
  AUTHOR_PROFILE,
  AUTHOR_RECOMMENDATIONS,
  AUTHOR_SKILL_GROUPS,
  COMMERCIAL_EXPERIENCE,
} from '@/entities/workfolio-profile/author-profile'
import { getCvDocumentsCollection } from '@/entities/workfolio-profile/cv-file'
import { resolvePublicSiteUrl } from '@/shared/config/env'
import { buildLocalizedUrl } from '@/shared/lib/seo'
import { APP_ROUTES, buildKnowledgeBasePath } from '@/shared/routes/app-routes'

export const dynamic = 'force-static'

function collectArticles(nodes: readonly KnowledgeTreeNode[]): MdxArticleFrontmatter[] {
  const articles: MdxArticleFrontmatter[] = []
  for (const node of nodes) {
    if (node.type === 'article') {
      articles.push(node.article)
    } else {
      articles.push(...collectArticles(node.children))
    }
  }
  return articles
}

export function GET() {
  const siteUrl = resolvePublicSiteUrl()
  const tree = getKnowledgeTree(DEFAULT_LOCALE)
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
  const thisProjectFolder = tree.find((node) => node.segment === 'this-project')
  const domainFolders = tree.filter((node) => node.segment !== 'this-project')

  const lines: string[] = [
    `# ${AUTHOR_PROFILE.fullName.en} — Senior Fullstack TypeScript Engineer (Frontend-Heavy) & Systems Architect`,
    '',
    `> Production-grade Fullstack Engineering Portfolio, Interactive CV, and Protected Second-Brain Knowledge Base (${AUTHOR_PROFILE.yearsOfExperience} years of commercial track record building high-load e-commerce platforms for 50,000+ DAU, node-based XYFlow automation builders, real-time D3.js financial dashboards, and enterprise monorepo architectures).`,
    '',
    '## Executive Profile & Core Engineering Positioning',
    '',
    `- **Role & Seniority:** ${AUTHOR_PROFILE.roleTitle.en} (${AUTHOR_PROFILE.yearsOfExperience} Years Commercial Experience, Systems & Frontend Architecture Focus)`,
    `- **Location & Availability:** ${AUTHOR_PROFILE.location.en} — Open to high-impact Senior / Lead / Staff-track Frontend & Fullstack opportunities`,
    `- **Languages:** ${AUTHOR_PROFILE.spokenLanguages.en}`,
    '- **Signature Engineering Strengths:**',
    '  - **Performance & Scale:** Proven record of cutting LCP/TTI by 15–40% and optimizing memory footprint across high-traffic platforms (50,000+ DAU, 10,000+ SKU catalogs).',
    '  - **Complex Interactive Systems:** Deep specialization in node-based visual builders (`XYFlow` / `React Flow`), real-time financial & RWA tokenization analytics (`D3.js`), and 100% transaction-critical `Stripe Embedded` checkouts.',
    '  - **End-to-End Type Safety & Monorepo Architecture:** Mastery of `Next.js 16 (App Router, RSC, React 19 Compiler)`, `NestJS 12 Native ESM`, `Prisma 7 ORM (Wasm + @prisma/adapter-pg)`, `Zod v4` shared contracts, `TanStack Query v5` (`IndexedDB` offline-first persistence), and Zero-Trust `Edge Web Crypto JWT` security.',
    '  - **Technical Leadership:** Built frontend architecture standards from scratch, led MVP-to-production deliveries in 4 months, and mentored multiple engineers to autonomous ownership.',
    '',
    '## Primary Entry Points & Contact Channels',
    '',
    `- [Interactive Workfolio Home (EN)](${buildLocalizedUrl(APP_ROUTES.home, 'en')}): Profile, core engineering stack, D3.js career timeline, and verified LinkedIn endorsements.`,
    `- [Interactive Workfolio Home (UA)](${buildLocalizedUrl(APP_ROUTES.home, 'uk')}): Українська версія портфоліо та резюме.`,
    `- [Interactive Workfolio Home (RU)](${buildLocalizedUrl(APP_ROUTES.home, 'ru')}): Русскоязычная версия портфолио и резюме.`,
    `- [Architecture, ${techRadar.length} ADRs & Engineering Backlog (EN)](${buildLocalizedUrl(APP_ROUTES.architecture, 'en')}): Public showcase with Header TOC + LiveSystemBentoCard, interactive ${techRadar.length}-Technology Radar (ADRs), curated \`this-project\` Case Studies, and Engineering Backlog trade-offs.`,
    `- [Full Resume / ATS CV & Interactive Viewer](${buildLocalizedUrl(APP_ROUTES.cv, 'en')}): Complete commercial timeline, hard skills matrix, dual PDF layouts (ATS Classic B&W & Visual Colored), and structured web ATS version.`,
    `- [Privacy Policy (EN)](${buildLocalizedUrl(APP_ROUTES.privacy, 'en')}): Data minimization principles, strictly necessary HttpOnly JWT cookies, EU cloud processors, and deletion policy.`,
    ...cvPdfLines,
    `- [Live System Capabilities JSON](${siteUrl}/api/capabilities): Public runtime proof endpoint returning live production mode, PostgreSQL persistence, Redis rate limiter, AI Assistant capability, and integration flags.`,
    `- [Public Workfolio AI Assistant (SSE)](${siteUrl}/api/ai/config): Zero-dependency read-only portfolio concierge (\`GET /api/ai/config\`, \`POST /api/ai/chat\`) grounded strictly in public CV/ADRs across Groq, OpenRouter, Cloudflare Workers AI, NVIDIA NIM, and local fallback with Turnstile + 6-key Redis Lua anti-VPN quotas.`,
    `- [Public Sitemap XML](${siteUrl}/sitemap.xml): Complete index of public multilingual (EN / UA / RU) entry points (\`/\`, \`/architecture\`, \`/cv\`, and \`/privacy\`).`,
    '- **Protected Engineering Workspace (Email-Verified Edge Web Crypto HS256 JWT):** Full Knowledge Base (`/knowledge-base`, including `/knowledge-base/this-project/**` architectural deep-dives and domain study notes), Interactive Engineering Lab (`/lab`, `/lab/[slug]` with 5 live sandboxes: `XYFlow Architecture DAG`, `Redis Playground`, `High-Load Storefront Web Worker`, `RWA On-Chain D3.js Explorer`, and `React 19 Compiler` with bidirectional `KB ↔ Lab` sync), and Live System Observability (`/system-status`) are strictly gated behind Edge JWT verification + Silent Refresh.',
    `- [GitHub Profile](${AUTHOR_PROFILE.contacts.githubUrl}) | [Monorepo Source Code](${AUTHOR_PROFILE.contacts.repoUrl})`,
    `- [LinkedIn](${AUTHOR_PROFILE.contacts.linkedinUrl}) | [Telegram](${AUTHOR_PROFILE.contacts.telegramUrl}) | Email: ${AUTHOR_PROFILE.contacts.email}`,
    '',
    '## Live Production Cloud Topology ($0/mo EU Frankfurt)',
    '',
    '- **Frontend (`apps/web`):** Deployed on `Vercel Hobby` (`fra1` Frankfurt, `Node.js 24 LTS`, `Fluid Compute`) with Edge Web Crypto HS256 JWT route protection, strict `A+` CSP/HSTS headers, native monorepo `Skip Deployments`, and same-origin `/api/*` edge rewrites.',
    '- **Backend (`apps/api`):** Deployed on `Render Free` (`EU Frankfurt`) via a multi-stage `turbo prune` Docker image (`node:24-alpine`, `NestJS 12 Native ESM`, `Prisma 7 Wasm + @prisma/adapter-pg` with bounded `pg.Pool` limits, and `RedisModule` over `ioredis` with atomic Lua rate limiting, Cache-Aside + TTL Jitter, `Sorted Sets` Trending Leaderboard, and JWT Authentication: `scrypt` password hashing, strict 6-digit OTP/link email verification via HTTPS `MailModule`, `15m` Access / `7d` Rotating Refresh Auth with Reuse Detection & Zero-SQL global revocation, plus graceful In-Memory fallback) with `TRUST_PROXY_HOPS=2`, strict CORS/CSRF origin guards, bounded SSE telemetry streams (`2/IP`, `50` global, `3m` max TTL + `res.once(\'close\')` cleanup), and intentional single-container `telemetryMode: "in-process-fallback"` (within the 1-service `750h/mo` Render Free quota; full TCP `telemetry-ms` + `redis:7-alpine` stack boots via `docker compose up --build -d`).',
    '- **Database & Distributed Cache:** `Neon.tech` Serverless `PostgreSQL 18` (`AWS EU Central 1 Frankfurt`) with PgBouncer connection pooling (`-pooler` + TLS), `0.25–0.5 CU` autoscaling, `5-minute` Scale-to-Zero, and `6h` Point-in-Time Restore history, paired with **Upstash Redis Free (`eu-central-1` Frankfurt, TLS `rediss://`, Eviction ON)** powering Lua rate limiting, Cache-Aside + TTL Jitter, `Sorted Sets` Trending Leaderboard, and instant session revocation.',
    '- **Availability & FinOps Design:** `GET /api/health` is explicitly `@SkipThrottle()` and performs **0 SQL and 0 Redis commands**, allowing Render 5s health checks and external `cron-job.org` 10m keep-alive probes to keep the API warm 24/7 with zero Neon wakeups and zero Upstash quota burn inside the `$0/mo` EU free-tier envelope.',
    '- **Observability & Defense-in-Depth Secret Scrubbing (Live Fullstack Production):** `Sentry v11` (`workfolio-web` via same-origin `/monitoring` tunnel + `workfolio-api` via early Node ESM `--import ./apps/api/dist/instrument.js`, 5xx-only `SentryExceptionFilter`, and dual-layer scrubbing: `beforeSend` strips cookies, sensitive headers, auth/refresh/AI/Turnstile keys, bare provider key prefixes `sk-or-v1-`/`gsk_`/`nvapi-`, and embedded `REDIS_URL`/`DATABASE_URL` credentials + Sentry UI `Global Sensitive Fields`), `PostHog EU` (`posthog-js` via `/ingest` reverse proxy with `maskAllInputs: true` + `posthog-node` + `<ObservabilityIdentityBridge />`), and `Telegram Admin Ops` (topic-routed private supergroup + HMAC-SHA256 `/api/webhooks/sentry` & secret-verified `/api/webhooks/posthog`, plus `data-ph-no-capture` Admin-Only UI Guard on `/system-status`). `GET /api/capabilities` live-reports `rateLimiter: "redis"`, `redisCache: true`, `sentryObservability: true`, `posthogAnalytics: true`, `telegramBotAuth: true`, `aiAssistant`, and `telemetryMode: "in-process-fallback"`.',
    '- **Local Docker Parity:** Full 5-service stack (`web`, `api`, `telemetry-ms`, `postgres`, `redis`) boots in 1 command via `docker compose up --build -d` (Zero-Friction Demo Mode) alongside a kernel-hardened `docker-compose.prod.yml` (`init: true`, `read_only`, `cap_drop: [ALL]`, `no-new-privileges`, `chmod 600` `/tmp/redis.conf` with AOF & `noeviction`).',
    '',
    '## Engineering Methodology & Automated Verification',
    '',
    `- **Spec-Driven, AI-Native Workflow:** The repository intentionally includes \`AGENTS.md\` and domain-scoped specs (\`.agents/\`) as architectural guardrails — human-owned system design (${techRadar.length} ADRs, FSD-Modular & NestJS boundaries, Zero-Trust threat model, FinOps limits) paired with constrained AI acceleration.`,
    '- **Automated 4-Tier QA Pyramid:** `364` Vitest unit & integration tests across `85` test files (`@repo/shared-schemas`, `@repo/web`, `@repo/api`, `@repo/telemetry-ms` with RTL & MSW v3) + NestJS `Supertest` HTTP E2E + live PostgreSQL 16 & Redis 7 `db-integration` suite + `Playwright` POM full-stack browser E2E verifying Auth/JWT, Google & GitHub OAuth PKCE, Rotating Refresh & Reuse Detection, Edge Proxy Silent Refresh, Strict Edge Auth gating (`/`, `/architecture`, `/cv` & `/privacy` public; `/knowledge-base**`, `/lab**` & `/system-status` protected), CSRF, Redis/In-Memory Lua Rate Limiting, Cache-Aside & `Sorted Sets` Leaderboard, zero-Redis `@SkipThrottle()` health probes, Provider-Agnostic AI Gateway (multi-wave failover, IP-bound guest burst & 6-key Lua quota, Turnstile replay shield, Sentry prompt/secret & bare API-key prefix scrubbing, meaningful-input guard, `MiniSearch` BM25/TF-IDF grounding with Off-Topic Scope Guard & `AI_CACHE_PROMPT_EPOCH` cache busting, XSS-safe markdown & non-modal model picker with scoped Tab focus containment), Defense-in-Depth Sentry URL/cookie scrubbing, SSE bounds, signed Observability webhooks, Admin-Only UI Guards, on-demand Admin Cloud FinOps Control Plane (15m Redis cache, 0 idle polling), HTTPS transactional `MailModule` (Brevo/Dev Console), timestamped exploration onboarding progress, async scrypt password hashing, `LAB_REGISTRY` & XYFlow DAG preset integrity, Redis Lab Cache-Aside & Token Bucket backpressure, Web Worker SKU catalog (`Transferable Int32Array`, `StorefrontCatalogStore`, `RingTickBuffer` coalescing) & Free-Tier-safe NestJS `Single-Flight` Cache Stampede probe, read-only RWA Circuit Breaker & SMA-7/20, React 19 Compiler render-tree simulation, `@repo/ui` UI Kit hygiene guard, AI docs hygiene guard (`AGENTS.md` & `.agents/`), 100% EN/RU/UK i18n key parity, Zero-JS MDX accordion directives (`:::qa` / `:::details`), Suspense-safe `IntersectionObserver` article TOC tracking, and progressive SSR-visible ScrollReveal on /, /cv, and /architecture.',
    '- **Hard CI Quality Gates:** Strict `TypeScript 7` (`noUncheckedIndexedAccess`), `Biome.js` (`noImportCycles: error`), `Lefthook` pre-commit hooks, cached `actionlint`, weekly `security-audit`, and `Dependabot`.',
    '',
    '## Commercial Experience Highlights (2020 – 2026)',
    '',
  ]

  for (const exp of COMMERCIAL_EXPERIENCE) {
    lines.push(`### ${exp.company} — ${exp.engagement.en} (${exp.period.en})`)
    lines.push(`- **Domain:** ${exp.domain.en} | **Projects:** ${exp.projects.join(', ')}`)
    for (const point of exp.highlights.en) {
      lines.push(`- ${point}`)
    }
    lines.push(`- **Stack:** ${exp.technologies.join(', ')}`)
    lines.push('')
  }

  lines.push('## Core Technical Stack & Skill Matrix')
  lines.push('')
  for (const group of AUTHOR_SKILL_GROUPS) {
    lines.push(`- **${group.label.en}:** ${group.skills.join(', ')}`)
  }
  lines.push('')

  lines.push('## Licenses & Certifications')
  lines.push('')
  for (const cert of AUTHOR_CERTIFICATIONS) {
    const verifySuffix = cert.verifyUrl ? ` — Verify: ${cert.verifyUrl}` : ' — Official preview on /cv#certifications'
    lines.push(
      `- **${cert.title}** (${cert.issuer}, ${cert.dateLabel.en}, ID: \`${cert.credentialId}\`)${verifySuffix}`,
    )
  }
  lines.push('')

  lines.push(`## Verified LinkedIn Endorsements (${AUTHOR_RECOMMENDATIONS.length} Received)`)
  lines.push('')
  lines.push(`- Source: ${AUTHOR_PROFILE.contacts.linkedinRecommendationsUrl}`)
  for (const rec of AUTHOR_RECOMMENDATIONS.filter((item) => item.featured)) {
    const firstParagraph = rec.quote.split('\n\n')[0] ?? rec.quote
    lines.push(`- **${rec.authorName}** (${rec.authorRole}, ${rec.dateLabel.en}): "${firstParagraph}"`)
  }
  lines.push(
    `- Additional ${AUTHOR_RECOMMENDATIONS.filter((item) => !item.featured).length} teammate recommendations from frontend, backend, and senior QA engineers are available on \`/\` and LinkedIn.`,
  )
  lines.push('')

  lines.push(`## ${techRadar.length} Architecture Decision Records (Tech Radar — System Scope)`)
  lines.push('')
  for (const item of techRadar) {
    lines.push(
      `- **#${String(item.adrNumber).padStart(2, '0')} ${item.name}** (${item.category} • Scope: ${item.scope} • ${item.level}): ${item.adrWhy}`,
    )
  }
  lines.push('')

  lines.push('## Engineering Knowledge Base Structure (Living Second Brain)')
  lines.push('')
  lines.push(
    'The Knowledge Base is a living, continuously expanding multilingual (`EN / UA / RU`) engineering system organized into two distinct pillars:',
  )
  lines.push('')
  lines.push('### 1. Dedicated "This Project" Architectural Blueprint (`/knowledge-base/this-project`)')
  lines.push(
    'Stands apart as a complete, transparent engineering specification of this monorepo itself — documenting every production mechanism, trade-off, and custom subsystem built from scratch:',
  )
  const keyDeepDiveTopicsLine =
    '- **Key Deep-Dive Topics:** 5-Tier `FSD-Modular` Next.js 16 architecture, `React 19 Compiler` & atomic Zustand store patterns, Zero-Eval HAST MDX engine with server-side dual-theme `Shiki`, `Edge Web Crypto HS256 JWT` verification & silent refresh, `NestJS 12 ESM` 4-tier enterprise backend, `Redis` (`ioredis`, atomic Lua rate limiting, Cache-Aside + TTL Jitter, `Sorted Sets` leaderboard & `15m` Access / `7d` Rotating Refresh Auth with Zero-SQL revocation), `Prisma 7 Wasm` with resilient In-Memory fallback, Provider-Agnostic `$0/mo` AI Assistant Gateway (`Groq`, `OpenRouter`, `Cloudflare Workers AI`, `NVIDIA NIM`, `LocalFallback`, Turnstile & 6-key Lua quotas), `Multi-Stage BuildKit Docker` orchestration, `A+ CSP / Helmet / Throttler` security hardening, and full-stack `Sentry v11 + PostHog EU + Telegram Admin Ops` observability.'

  if (thisProjectFolder) {
    const subtopicFolders = thisProjectFolder.children.filter((child) => child.type === 'folder')
    if (subtopicFolders.length > 0) {
      lines.push(
        `- **Architectural Subsystems Covered:** ${subtopicFolders.map((child) => `\`${child.label}\``).join(', ')}.`,
      )
    }
    lines.push(keyDeepDiveTopicsLine)
    lines.push('')
    lines.push('#### Architectural Deep-Dive Guides (Inside Protected Knowledge Base — JWT Auth)')
    for (const subtopic of subtopicFolders) {
      const subtopicArticles = collectArticles(subtopic.children)
      for (const article of subtopicArticles) {
        const routePath = buildKnowledgeBasePath(article.routePath)
        lines.push(`- **${article.title}** (\`${routePath}\`): ${article.summary}`)
      }
    }
  } else {
    lines.push(keyDeepDiveTopicsLine)
  }
  lines.push('')
  lines.push('### 2. Protected Domain Engineering Study Notes (JWT RBAC)')
  lines.push(
    'Additional deep-dives (`deep-dive`), cheat sheets (`cheat-sheet`), and ADRs (`adr`) gated behind the Edge Web Crypto JWT Proxy (excluded from crawler indexation):',
  )
  for (const folder of domainFolders) {
    const subtopics = folder.children
      .filter((child) => child.type === 'folder')
      .map((child) => child.label)
      .join(', ')
    lines.push(
      `- **${folder.label}** (\`/knowledge-base/${folder.segment}\`, Account required): ${subtopics || 'Core engineering notes and production patterns'}.`,
    )
  }

  lines.push('')
  return new Response(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    },
  })
}
