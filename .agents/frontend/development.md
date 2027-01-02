# Next.js App Router, Workfolio, MDX & i18n (`apps/web`)

Operational guide for `apps/web` (`Next.js 16`, `React 19 Compiler`, `FSD-Modular`, `next-intl`, Zero-Eval HAST MDX).

## 1. Public & Protected Route Architecture

- **Public SEO-indexed routes:**
  - `/[locale]` (`WorkfolioHomePage`): Statement Hero, Impact KPIs, Core Stack, D3 Career Timeline, Commercial Experience, LinkedIn Endorsements, Closing CTA + Guided Exploration Tour (with progressive `ScrollReveal`).
  - `/[locale]/architecture`: `ArchitecturePageHeader` TOC + `LiveSystemBentoCard`, `TechRadarTable` (`TanStack Table v9`, 19 ADRs), curated `this-project/` Case Studies (`WorkfolioProjectsSection`), `EngineeringRoadmapBoard` (with progressive `ScrollReveal`).
  - `/[locale]/cv`: `CvDocumentShowcase` (Server Island PDF preview) + `CvViewTabs` (ATS view).
  - `/[locale]/privacy`: Static privacy policy (OAuth & GDPR).
  - `/[locale]/auth/{verify-email,reset-password}`: Public `noindex` token-handling pages (`replaceState` scrubbing).
- **Edge-protected routes (`apps/web/src/proxy.ts`):** `/[locale]/knowledge-base*`, `/[locale]/system-status*`, `/[locale]/lab*`.
- **Static & tunnel routes:** `/robots.txt`, `/sitemap.xml`, `/llms.txt`, `/llms-full.txt`, `/search-index/[locale]`, `/monitoring`, `/sentry-tunnel`, `/ingest/*` (PostHog rewrite).

## 2. i18n (`next-intl`) & SEO

- **Routing (`apps/web/src/shared/i18n/routing.ts`):** `defaultLocale: 'en'`, `localePrefix: { mode: 'as-needed', prefixes: { uk: '/ua' } }`, `localeDetection: false` (`/` = EN, `/ua` = UK, `/ru` = RU).
- **Native `next/root-params` (`apps/web/src/shared/i18n/request.ts`):** Resolve locale via `await rootParams.locale()` + `SupportedLocaleEnum`. **Never** use deprecated `setRequestLocale()` or `src/middleware.ts`.
- **Navigation:** Always import `Link`, `useRouter`, `usePathname` from `@/shared/i18n/navigation` (never raw `next/link` or `next/navigation`) to preserve locale prefixes.
- **Dictionaries (`apps/web/messages/`):** Split by domain; see [apps/web/messages/AGENTS.md](../../apps/web/messages/AGENTS.md) for namespace map, `en === ru === uk` parity test, and ICU `{var}` escaping rules.
- **SEO (`apps/web/src/shared/lib/seo.ts`):** Centralizes `NEXT_PUBLIC_SITE_URL` validation, canonical URLs, `hreflang` alternates (`en`, `uk` -> `/ua`, `ru`, `x-default`), and OpenGraph locales.

## 3. Zero-Eval HAST MDX Engine & Knowledge Base

- **Colocated localized content:** `apps/web/content/<category>/<subtopic>/<slug>.{en,uk,ru}.mdx` (unlimited folder nesting, fallback to `.en.mdx`). Register new subtopic labels in `LOCALIZED_SUBTOPIC_LABELS` (`packages/shared-schemas/src/knowledge.schema.ts`) and rebuild `@repo/shared-schemas`.
- **Single-Locale First Audit:** When auditing or updating MDX articles, read **one locale first** (e.g. `en` or `ru`), identify exact target files, then apply synced edits across all three locales (`en`, `ru`, `uk`).
- **Pipeline (`apps/web/src/entities/knowledge-content/lib/*`):**
  - `unified` + `remark-parse` + `remark-gfm` + `remark-directive` -> `remark-rehype` (`HastRoot`) -> `hast-util-to-jsx-runtime` in `entities/knowledge-article/ui/mdx-article-renderer.tsx`.
  - Zero-Eval CSP compliant (no `eval` / `new Function`). Supports GitHub alerts (`> [!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!NOTE]`), `::sandbox{name="..."}` / `:::sandbox{name="..."}`, and Zero-JS native accordions `:::qa[...]` / `:::details[...]{open}`.
  - **Caching:** `getAllKnowledgeFrontmatters` uses `mtimeMs` caching without parsing article bodies (used for sidebar/index); `getArticleByPathSegments` parses a single article on demand.
- **Syntax Highlighting & TOC:** Server-side parallel `Shiki v4` (`highlightCodeServer`, `0 KB` client JS) + micro-island `CodeCopyButton`; sticky `DesktopArticleToc` / `MobileArticleToc` via `IntersectionObserver`.
- **Sidebar & Search (`Cmd+K`):**
  - Sidebar lives in `entities/knowledge-article/ui/sidebar/knowledge-sidebar.tsx` (collapsed by default, auto-expands active branch via `expandKbAncestors`, uses frontmatter `sidebarLabel`).
  - `Cmd+K` lives in `features/search/ui/command-palette-modal.tsx` and fetches `/search-index/[locale]` (lightweight frontmatter/TOC projection — **never** pass full `article.hast` AST to Client Components).
- **MDX Client Sandboxes (`features/kb-sandboxes/ui/mdx-client-widgets.tsx`):** `<ArticleImageGrid />` (WebP `next/image`) and lazy `D3.js` widgets loaded via `next/dynamic(..., { ssr: false })`. Heavy full-screen labs live in `/[locale]/lab` (see [apps/web/src/features/interactive-labs/AGENTS.md](../../apps/web/src/features/interactive-labs/AGENTS.md)).

## 4. Bundle & React 19 Compiler Discipline

- `apps/web/next.config.ts` enables `reactCompiler: { compilationMode: 'infer', panicThreshold: 'none' }`, `optimizePackageImports` (`lucide-react`, `d3`, `@repo/ui`, `@repo/shared-schemas`), and `@next/bundle-analyzer` (`ANALYZE=true`).
- Add `'use no memo'` only where required for incompatible third-party hooks (e.g. `TanStack Table`).
- For Next.js 16 API nuances (`await params`, `await searchParams`, `await cookies()`), verify against `apps/web/node_modules/next/dist/docs/` (see [apps/web/AGENTS.md](../../apps/web/AGENTS.md)) and [.agents/skills/react-next-best-practices/SKILL.md](../skills/react-next-best-practices/SKILL.md).
