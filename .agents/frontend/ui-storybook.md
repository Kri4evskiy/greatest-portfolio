# 🎨 UI-система, Workfolio Design Language и Storybook (`packages/ui`)

Этот документ описывает дизайн-систему проекта в `packages/ui` (`@repo/ui`) и визуальный язык приложения `apps/web`.

## 1. Визуальный ориентир: Workfolio Editorial & Mobile-First Aesthetic

Стартовая страница портфолио (CV) и База Знаний строятся в редакционной **Mobile-First Workfolio** эстетике с инженерным уклоном:

- **Чистая редакционная верстка (Editorial Craft × Linear Precision):** Высококонтрастная типографика (`Inter` через `--font-inter` для UI и статей, `JetBrains Mono` через `--font-jetbrains-mono` для кода, метаданных, нумерации `01 /` и метрик, плюс акцентный Editorial Serif `Lora` `italic 400/500` через `--font-lora` — self-hosted Zero-CLS `next/font/google` с сабсетами `latin` + `cyrillic` и жесткой политикой CSP `font-src 'self' data:`), принцип «Border Diet» (волосяные разделители `border-border/60` вместо коробок в коробках) и дозированный фирменный акцент `--brand-accent` (терракота для `Warm Paper`, кобальт для `Graphite`, бордо для `Sepia`).
- **Модульная редакционная структура и таблицы данных:**
  - Четкая колонка контента (`max-w-7xl` на главной и CV, `max-w-[84rem]` в Header/Footer, `max-w-[90rem]` с сайдбаром в Базе знаний).
  - Карточки проектов (Interactive Project Gallery), таймлайн опыта (Experience & Resume), callout-блоки с архитектурными заметками и интерактивная таблица стека Tech Radar (`TanStack Table`).
  - Мгновенно считываемые статусы: бейдж доступности (`Available for Senior / Full-Stack roles`) и живой индикатор телеметрии (`SSE Live Stream`).
- **Инварианты дизайн-языка (чтобы не скатываться в шаблонный AI/shadcn UI на новых страницах и виджетах):**
  - **Правило 70% «Border Diet»:** рамки (`rounded-xl border bg-card`) используются **только** для интерактивных островов, выделенных витрин и модалок. Списки навыков, опыта, архива кейсов и метаданных строятся на типографике, сетке и волосяных разделителях (`HairlineList` / `divide-y` / `border-border/50`) без «коробок в коробках».
  - **Типографическая шкала и ритм:** выраженный контраст `h1` (`clamp(2.4rem, 5vw, 3.85rem)`, `tracking-[-0.035em]`) → `h2` (`text-2xl sm:text-3xl` + верхний моноширинный индекс `01 / ...` через `EditorialSectionHeader`); `Lora` italic используется строго точечно (1–2 смысловых акцента в `h1`/цитатах); свободный вертикальный ритм между секциями (`space-y-20 sm:space-y-28`).
  - **Дозированный `--brand-accent` (≤ 5% площади экрана):** проверяется на контраст **WCAG AA (≥ 4.5:1)** во всех 6 комбинациях (`Light/Dark × Warm Paper/Graphite/Sepia`); применяется только для главного CTA, активной навигационной метки, фокус-кольца и живого акцента.
  - **Анти-AI гигиена иконок:** никаких декоративных `lucide-react` в каждом заголовке `h2` и никаких щитов/галочек (`<ShieldCheck />`) в буллитах опыта (используй длинное тире `—` и акцент на метриках). Иконки (`14–16px`, `strokeWidth={1.75}`) остаются только там, где несут функцию (действия, `↗`, поиск, статус, тултипы).
  - **Тактильные CSS-микровзаимодействия без тяжёлого JS:** нативный `active:scale-[0.985]`, плавный `transition-transform` стрелок `↗`/`→`, скользящий тональный hover строк, примитивы React 19.2+ (`<Activity>`, `useEffectEvent`), строгий `prefers-reduced-motion: reduce`; никакого WebGL, 3D-шаров и параллакса.

## 2. Архитектура пакета `packages/ui` (`Tailwind CSS v4`)

- Основан на `Tailwind CSS v4` (CSS-first конфигурация в `packages/ui/src/styles/theme.css`, экспортируемая как `@repo/ui/theme.css` с `@theme inline` и `@custom-variant dark`) + безголовые примитивы `Radix UI` + `CVA` (с владением исходным кодом в стиле shadcn, полной поддержкой `WAI-ARIA` и клавиатурной навигации).
- Поддерживает нативные CSS-платформенные паттерны без лишнего JS-рантайма: GPU-анимации входа `@starting-style` для `Dialog`, чистые CSS `@keyframes` (`data-state`/`data-side` + `--radix-popper-transform-origin` / `--radix-collapsible-content-height`) для `Popover`, `Tooltip` и `Collapsible` в `@layer components`, unlayered `prefers-reduced-motion: reduce`, Baseline-правила в `@layer base` (`scrollbar-gutter: stable`, `scroll-padding-top: 5rem`, `text-wrap: balance/pretty`) и `@container` queries (включая `Card`).
- Актуальный каталог базовых компонентов (Single Source of Truth — **18/18 компонентов + Pattern Recipes в Storybook 11**):
  - `Badge`, `Button` (включая `variant="accent"`, `variant="link"`, `active:scale-[0.985]` и компактные `size="inline"`, `size="icon-sm"`, `size="icon-xs"`), `Callout`, `Card`, `Collapsible` (`@radix-ui/react-collapsible`), `Dialog` (`AuthModal`, ADR-инспектор, `CommandPaletteModal` и `MobileNavSheet`), `EditorialSectionHeader` (моноширинный индекс `01 /` + `h2`), `Field` (`FieldGroup`, `Field`, `FieldLabel`, `FieldDescription`, `FieldError` — модульный shadcn-стандарт с `data-invalid` и WCAG `role="alert"`), `HairlineList` / `HairlineRow` (сетка и интерактивные списки без «коробок в коробках»), `Input` (с нативной поддержкой `aria-invalid` и `data-valid`), `PasswordInput` (`Input` + `Button variant="ghost" size="icon-xs"` + `forwardRef` под uncontrolled RHF), `Popover` (`@radix-ui/react-popover` — `ThemeToggle`, `ContactPopover`, User Pill), `SearchInput` (специализированный поиск поверх `Input` с иконкой `Search` и кнопкой очистки `X`), `Select` (`@radix-ui/react-select` с размерами `sm`/`default` и семантическими токенами), `Skeleton`, `Tabs` (варианты `pill` и `underline`), `ToggleGroup` (`@radix-ui/react-toggle-group`), `Tooltip` (`'use client'` + `Portal`, единый `TooltipProvider` в корневом `LocaleRootLayout`).
- Витрина паттернов: `packages/ui/src/patterns/form-composition.stories.tsx` (`Patterns/Form Composition` — recipe-демонстрация доступных форм в 4 темах без утечки `react-hook-form` в production-бандл `@repo/ui`).
- Все компоненты экспортируются из `packages/ui/src/index.ts` и не содержат бизнес-логики конкретного приложения. Фиксируется единый `browserslist` (`Chrome >= 111`, `Edge >= 111`, `Firefox >= 128`, `Safari >= 16.4`) в `packages/ui/package.json` и `apps/web/package.json`.

## 3. Изолированная документация в Storybook 11

- Каждый компонент в `packages/ui/src/components/*` обязан иметь рядом файл `*.stories.tsx` (100% покрытие).
- В **Storybook 11** (с нативным плагином `@tailwindcss/vite`, компилирующим `packages/ui/src/styles/globals.css`) настроены 4 пресета оформления (`Warm Paper / Dark / Graphite / Sepia`) и состояния (`Default`, `Hover`, `Disabled`, `Loading`), чтобы любой рекрутер или тимлид мог открыть витрину UI-кита (`pnpm --filter @repo/ui storybook`) и проверить контрастность и компонентную культуру.

## 4. Система 2D-оформления (`Mode × Palette` — Zero-FOUC)

- **Ось 1 — Color Mode (`next-themes`):**
  - В `apps/web/src/shared/providers/theme-provider.tsx` настроен `NextThemesProvider` с `attribute="class"`, `defaultTheme="system"`, `enableSystem`, `storageKey="workfolio-theme"` и `disableTransitionOnChange` (управляет классом `.dark` и `prefers-color-scheme`).
- **Ось 2 — Semantic Palette (`workfolio-palette`):**
  - Поддерживаются палитры `default` (`Warm Paper`), `graphite` и `sepia` через атрибут `html[data-palette]` (`apps/web/src/shared/lib/palette.ts`).
  - В `<head>` корневого `LocaleRootLayout` (`apps/web/src/app/[locale]/layout.tsx`, где также задан `data-scroll-behavior="smooth"`) синхронно встраивается allowlisted скрипт `PALETTE_INIT_SCRIPT` для Zero-FOUC до гидратации.
  - После монтирования корневой `ThemeProvider` выполняет гидратацию стора и кросс-вкладочную синхронизацию `storage` императивно через `uiStore.getState().actions.syncPaletteFromStorage()` (без лишней подписки `useSyncExternalStore`), а `ThemeToggle` в `WorkfolioHeader` собран целиком на переиспользуемых примитивах `@repo/ui` (`Button`, `Tooltip`, `Popover`, `ToggleGroup`).
- **Composition Root & Семантические HSL-токены (`packages/ui/src/styles/theme.css`):**
  - `apps/web/src/app/globals.css` выступает точкой композиции для `@tailwindcss/postcss` (`@import "tailwindcss"; @import "@repo/ui/theme.css";` + `@source` директивы), сохраняя инверсию зависимостей для `@repo/ui`.
  - Никогда не используй захардкоженные палитровые HEX/Tailwind-цвета (`#ffffff`, `emerald-*`, `amber-*`, `slate-*`) для карточек, текста, статусов или фонов (включая `D3.js` SVG-графы) — всегда используй семантические токены (`bg-background`, `bg-surface-subtle`, `bg-card`, `text-foreground`, `text-success`, `text-warning`, `text-info`, `text-destructive`, `hsl(var(--chart-*))`).
