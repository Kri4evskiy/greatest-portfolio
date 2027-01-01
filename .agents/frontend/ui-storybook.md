# UI Kit, Workfolio Design Language & Storybook (`packages/ui`)

Design system standards for `@repo/ui` (`packages/ui`) and visual rules for `apps/web`.

## 1. Workfolio Editorial Design Invariants

- **Aesthetic (Editorial Craft x Linear Precision):** High-contrast typography (`Inter` `--font-inter`, `JetBrains Mono` `--font-jetbrains-mono`, italic editorial `Lora` `--font-lora` — self-hosted via `next/font/google`, CSP `font-src 'self' data:`).
- **70% "Border Diet" & Surface Lift:** Use framed cards (`rounded-xl border border-border/75 bg-surface-subtle/45`) **only** for interactive islands, showcases, and standalone cards — giving a subtle 1-step tonal lift over `bg-background` across all 3 palettes (`Light/Dark`). Nested inputs, search triggers, and cards inside tinted panels use `bg-background` / `bg-background/85`. Lists (skills, experience, case studies, metadata) use typography, grids, and hairline dividers (`HairlineList` / `HairlineRow` / `divide-y` / `border-border/60`) — no "boxes inside boxes".
- **Typography & Rhythm:** Clear `h1` -> `h2` (`EditorialSectionHeader` with mono index `01 /`), restrained `Lora` italic accents (1-2 per hero/quote), generous section spacing (`space-y-20 sm:space-y-28`). Middle dot `·` (never `•`) for inline metadata separators, and `tabular-nums` + `font-mono` for counters, metrics, latencies, and dates. Column widths: `max-w-6xl` (home/CV/architecture/system-status/lab), `max-w-[84rem]` (Header/Footer/lab workspace), `max-w-[90rem]` (KB with sidebar).
- **Palette-Aware `--brand-accent` vs Monochrome `--primary`:** Use `brand-accent` for **all** palette-aware accents (`TabsList variant="underline"`, `Button variant="accent"`, active filters/badges, sidebar/modal icons, focus rings, live emphasis; WCAG AA >= 4.5:1 across all 6 `Light/Dark x Warm Paper/Graphite/Sepia` combinations). Reserve `primary` strictly for high-contrast monochrome ink (`selection:bg-primary`, neutral `default` button/badge variants). Restricted owner/admin zones use amber `warning` perimeters; interactive workspaces (`/system-status`, `/lab`, `/knowledge-base`) omit `ScrollReveal` and use single-DOM CSS stacking (`block md:table`) for responsive tables so RTL/Playwright never see duplicate rows.
- **Anti-AI Icon Hygiene:** No decorative `lucide-react` icons next to every `h2`, no `<ShieldCheck />` in experience bullets (use `—` and metrics). Keep `14-16px` (`strokeWidth={1.75}`) icons strictly functional.
- **Tactile CSS Micro-Interactions:** Native `active:scale-[0.985]`, smooth arrow `transition-transform`, CSS `@starting-style` / `@keyframes`, strict `prefers-reduced-motion: reduce`. No WebGL, 3D spheres, or heavy JS animation runtimes.

## 2. `@repo/ui` Architecture (`Tailwind CSS v4` + `Radix UI` + `CVA`)

- **Source of Truth:** `packages/ui/src/index.ts` exports all UI primitives (19 components + pattern recipes). Zero app-specific business logic in `packages/ui`.
- **CSS-First Theme:** `packages/ui/src/styles/theme.css` (exported as `@repo/ui/theme.css` with `@theme inline`, `@custom-variant dark`, `@layer base/components`, `@starting-style`, `@container` queries). Composed in `apps/web/src/app/globals.css` with `@source` directives.
- **Strict UI Kit Hygiene (Composition over God Components):**
  - In `apps/web/src`, **never** write raw `<button>`, `<select>`, `<input>`, or hand-rolled badge `<span>` pills outside `@repo/ui` — enforced by `apps/web/src/shared/ui/__tests__/ui-kit-hygiene.test.ts` (only documented allowlist: WAI-ARIA combobox/option in `features/search/ui/command-palette-{modal,item}.tsx`).
  - **Do not bloat primitives** (no `Button variant="unstyled"`, no mega-`Input`). Create dedicated compositional primitives in `packages/ui` (`PasswordInput`, `SearchInput`, `HairlineRowButton`, `CardButton`) with Storybook coverage.
  - **Touch Target (WCAG 2.2 AA SC 2.5.8):** Icon buttons and swatches must be at least `size="icon-xs"` (`h-7 w-7` = `28x28px` > `24x24px` minimum).
- **Semantic Tokens Only:** Never hardcode palette colors (`#ffffff`, `emerald-*`, `amber-*`, `slate-*`) in components or `D3.js` SVGs. Always use semantic tokens (`bg-background`, `bg-surface-subtle`, `bg-card`, `text-foreground`, `text-muted-foreground`, `text-success`, `text-warning`, `text-info`, `text-destructive`, `hsl(var(--chart-*))`).
- **Browserslist:** Shared baseline (`Chrome >= 111`, `Edge >= 111`, `Firefox >= 128`, `Safari >= 16.4`) in `packages/ui/package.json` and `apps/web/package.json`.

## 3. Storybook 11 & 2D Appearance (`Mode x Palette`)

- **100% Story Coverage:** Every component in `packages/ui/src/components/*` must have a colocated `*.stories.tsx` tested across 4 presets (`Warm Paper / Dark / Graphite / Sepia`). Form recipes live in `packages/ui/src/patterns/form-composition.stories.tsx` without leaking `react-hook-form` into `@repo/ui` production deps.
- **TS7.1 + Storybook 11.1 Docgen:** Uses native `typescript@^7.1.2` compiler API directly (no TS6 side-by-side workaround; `packages/ui/.storybook/storybook.lock` committed).
- **2D Theme (`Zero-FOUC`):**
  - Axis 1 (Mode): `next-themes` (`attribute="class"`, `storageKey="workfolio-theme"`) in `apps/web/src/shared/providers/theme-provider.tsx`.
  - Axis 2 (Palette): `html[data-palette]` (`default` | `graphite` | `sepia`) initialized before first paint via a synchronous `<head>` `<script id="palette-init" dangerouslySetInnerHTML={{ __html: PALETTE_INIT_SCRIPT }} />` (`PALETTE_INIT_SCRIPT` in `apps/web/src/shared/lib/palette.ts`) and synced post-mount via `uiStore.getState().actions.syncPaletteFromStorage()`.
