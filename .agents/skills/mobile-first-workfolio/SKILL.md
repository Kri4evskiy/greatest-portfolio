---

name: mobile-first-workfolio
description: Architectural and UX guidelines for maintaining and extending the Mobile-First Workfolio CV, 3-Tier Multi-Slug MDX Knowledge Base, Cmd+K search, and Living Engineering Backlog.
---

# Mobile-First Workfolio & 3-Tier Knowledge Base Skill

Use this skill when adding UI sections, Knowledge Base topics/articles, navigation controls, or extending the Workfolio Editorial visual language in `apps/web`.

## 1. Sticky 3-Zone Header & Route-Split Pages (`360px` First)

- **Keep `WorkfolioHeader` clean (3-Zone Editorial Layout, `apps/web/src/widgets/header/`):** Never show loud orange lock/`[Protected]` badges in the header.
  1. **Left:** Author monogram & name (`SK / Stanislav Krychevskyi`, truncated cleanly on `< sm` / `lg` so `RU`/`UK` never wraps).
  2. **Center (`lg+`, `header-nav-config.ts`):** Borderless top-level nav with bottom `--brand-accent` active indicator: `Overview` dropdown (`/` Profile & Experience, `/architecture` Architecture & ADRs), `Knowledge Base` (`/knowledge-base`), `CV` (`/cv`), `Live Status` (`/system-status`, pulsing live dot), and `Lab` (`/lab`).
  3. **Right:** Utility cluster (`Cmd+K` search trigger, `ContactPopover` with 1-click Copy Email, `ThemeToggle`, `LanguageSwitcher`, session Popover pill, and `MobileNavSheet` on `< lg`).
- **Route-split public pages (no long anchor-scrolling monoliths or floating section navigators):**
  - `/`: Statement Hero, Impact KPIs, Core Stack, D3 Career Timeline, Commercial Experience, LinkedIn Endorsements, `WorkfolioClosingCta` + Guided Exploration Tour (with progressive `ScrollReveal`).
  - `/architecture`: `ArchitecturePageHeader` TOC + `LiveSystemBentoCard`, `TechRadarTable` (`TanStack Table v9`, 19 ADRs), curated `this-project/` Case Studies, `EngineeringRoadmapBoard` (with progressive `ScrollReveal`).
  - `/cv`: `CvDocumentShowcase` + `CvViewTabs`.

## 2. Responsive Data Views (`< md` Cards vs `>= md` Tables / Canvases)

- **Dense tables (`TanStack Table`):** Render a stacked `Card View` (`md:hidden`) on mobile and full table on `hidden md:block`.
- **Interactive SVG / Canvas visualizations (`D3.js`, `XYFlow`):** Wrap wide diagrams in `overflow-x-auto` with `min-w-[540px]` so node labels remain legible on `360px` viewports.

## 3. 3-Tier Multi-Slug Knowledge Base (`Topic -> Subtopic -> Articles`)

- Store localized notes in `apps/web/content/<topic>/<subtopic>/<slug>.{en,uk,ru}.mdx`.
- Register subtopic labels in `LOCALIZED_SUBTOPIC_LABELS` inside `packages/shared-schemas/src/knowledge.schema.ts` and rebuild `@repo/shared-schemas`.
- Required `.mdx` frontmatter: `title`, `sidebarLabel` (2-4 words for single-line sidebar), `summary`, `category`, `format` (`"cheat-sheet" | "deep-dive" | "adr"`), `tags: [...]`, `readingTime`, `publishedAt`, `order`, `tldr` (2-4 actionable bullets).
- **RSC Payload Discipline:** Never pass full `article.hast` AST trees to Client Components (`CommandPaletteModal`, `KnowledgeDirectoryExplorer`). Use `getAllKnowledgeFrontmatters` on the server and serialize lightweight frontmatter/TOC projections only.

## 4. Living Engineering Backlog (`engineering-roadmap.ts`)

- Record notable feature trade-offs or deferred architectural choices in `apps/web/src/entities/engineering-roadmap/engineering-roadmap.ts` with `status` (`'planned' | 'evaluating' | 'deferred' | 'shipped'`), `rationale`, `pros`, and `constraints`.
