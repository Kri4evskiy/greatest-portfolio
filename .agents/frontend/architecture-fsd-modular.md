# 📐 Архитектура файловой структуры: FSD-Modular (`apps/web`, Next.js 16)

Этот документ описывает стандарт организации файлов и папок во фронтенд-приложении `apps/web` и адаптацию принципов **Feature-Sliced Design (FSD)** под Next.js App Router.
_(Архитектура бэкенда `apps/api` описана отдельно в `.agents/backend/architecture-enterprise-modular.md`.)_

---

## 1. Проблема классического FSD в Next.js 16 App Router

Классический **Feature-Sliced Design (FSD)** разрабатывался под SPA (Single Page Applications) с делением на слои:
`app` ➔ `pages` ➔ `widgets` ➔ `features` ➔ `entities` ➔ `shared`.

### Почему классический FSD конфликтует с Next.js App Router:

1. **Папка `app/` в Next.js — это не просто инициализация, а сам роутер:**
   В Next.js `app/[locale]/...` управляет маршрутизацией, вложенными layouts, генерацией статических параметров (`generateStaticParams`), метаданными (`generateMetadata`) и Server Components.
2. **Слой `pages/` в FSD дублирует App Router:**
   Если создать папку `pages/` рядом с `app/`, возникает коллизия концепций.
3. **React Server Components (RSC) и Colocation:**
   В Next.js 16 выгодно держать серверный data fetching и тонкие контроллеры страниц максимально близко к роуту, делегируя рендеринг в изолированные сущности и виджеты.

---

## 2. Стандарт FSD-Modular для `apps/web` (Next.js 16 + React 19)

Мы берем лучшие принципы FSD (направленный поток зависимостей сверху вниз, изоляция фичей, запрет циклических импортов) и гармонично соединяем их с рекомендациями **Vercel Engineering**:

```text
apps/web/
├── vitest.config.ts            # Конфигурация Vitest + @vitejs/plugin-react + jsdom + tsconfig paths
├── vitest.setup.ts             # @testing-library/jest-dom + автоматический afterEach(cleanup)
├── playwright.config.ts        # Playwright E2E + multi-service WebServer (IPv4-first NODE_OPTIONS)
├── e2e/                        # E2E-тесты по паттерну POM (Page Object Model) + test.step
│   ├── fixtures/app.fixture.ts # Типизированные фикстуры страниц (guestPassPage, systemStatusPage)
│   ├── pages/                  # Page Objects (auth-modal.page.ts, system-status.page.ts)
│   └── specs/                  # Спеки сценариев (rbac-and-observability.spec.ts)
│
└── src/
    ├── proxy.ts                # Next.js 16 Edge Proxy (Web Crypto JWT + next-intl; исключает /monitoring, /ingest)
    ├── instrumentation.ts      # Next.js 16 Server/Edge Sentry entrypoint (register + onRequestError)
    ├── instrumentation-client.ts # Next.js 16 Browser Sentry entrypoint (tunnel: '/monitoring')
    │
    ├── app/                    # [Слой 1: Routing & Composition]
    │                           # ТОЛЬКО тонкие Server Components: layout, page, route
    ├── globals.css
    ├── global-error.tsx
    ├── icon.tsx                # Фавиконка 32×32 (Obsidian Terminal Prompt >_)
    ├── apple-icon.tsx          # Иконка 180×180 для Apple / мобильных закладок
    ├── llms.txt/route.ts       # Статический SSG /llms.txt для AI-поисковиков (force-static)
    ├── monitoring/route.ts     # Same-origin stealth Sentry v11 туннель (/monitoring ➔ @sentry/nextjs/tunnel)
    ├── sentry-tunnel/route.ts  # Типизированный managed tunnel handler для Vercel builds (против untyped route.js)
    ├── robots.ts               # Статический SSG /robots.txt (force-static)
    ├── sitemap.ts              # Статический SSG /sitemap.xml с матрицей hreflang (force-static)
    ├── [locale]/
    │   ├── layout.tsx          # Провайдеры (нарезанный NextIntlClientProvider), Header, Footer, lazy Modals, metadataBase
    │   ├── opengraph-image.tsx # Локализованная OpenGraph карточка 1200×630 (Obsidian Editorial Dark + Inter TTF)
    │   ├── page.tsx            # Главная: Hero + Bento Card, Core Stack, Experience, Closing CTA (+ scoped NextIntlClientProvider)
    │   ├── architecture/page.tsx # Публичная витрина: Case Studies, Tech Radar (17 ADR) и Engineering Backlog
    │   ├── error.tsx           # Локализованный Error Boundary внутри LocaleRootLayout
    │   ├── not-found.tsx       # Локализованный 404 RSC внутри LocaleRootLayout
    │   ├── [...rest]/page.tsx  # Catch-all неизвестных маршрутов ➔ notFound()
    │   ├── cv/page.tsx         # Страница резюме (Server Island CvDocumentShowcase + CvViewTabs)
    │   ├── privacy/page.tsx    # Публичная SSG-страница Политики конфиденциальности (Google OAuth & GDPR)
    │   ├── auth/               # Публичные noindex-страницы verify-email/page.tsx и reset-password/page.tsx (replaceState scrubbing)
    │   ├── system-status/      # System Observability & Live API Inspector (page.tsx + loading.tsx, Edge JWT)
    │   ├── lab/                # Защищённая Engineering Lab (page.tsx хаб + [slug]/page.tsx shell, KB ↔ Lab sync, Edge JWT)
    │   └── knowledge-base/     # Защищённые роуты базы знаний (layout + page + loading.tsx + [...slug] с dynamicParams=false, Edge JWT)
    └── search-index/[locale]/  # API route статического индекса
    │
    ├── widgets/                # [Слой 2: Composite UI Blocks]
    │   │                       # Крупные композиционные блоки, собирающие несколько сущностей
    │   ├── header/             # WorkfolioHeader, header-nav-config.ts, HeaderDesktopNav, header-session-menu.tsx (HeaderSessionPopover/MobileSessionSection), MobileNavSheet, ContactPopover, LanguageSwitcher, ThemeToggle
    │   ├── hero-bento/         # LiveSystemBentoCard (API/Redis/SSE, Engineering Workspace CTA, Trending ZSET, 6-step Exploration Grid)
    │   └── footer/             # WorkfolioFooter Colophon (PaletteSwatches + кликабельный FooterSseStatus ➔ /system-status)
    │
    ├── features/               # [Слой 3: User Scenarios & Interactions]
    │   │                       # Интерактивные фичи с действиями пользователя
    │   ├── auth/               # AuthModalLoader (next/dynamic) + тонкий AuthModal (Radix Tabs + sharedEmailRef) + ui/forms/{auth-signin-form,auth-signup-form,auth-verify-otp-form,auth-forgot-form}.tsx + ui/{password-strength-meter,local-dev-demo-box,social-auth-divider,verify-email-client,reset-password-client}.tsx + AuthCrossTabSyncBridge + ObservabilityIdentityBridge (+ __tests__) + lib/{auth-cross-tab-sync,auth-session-effects,clear-client-auth-state,oauth-helpers,onboarding-sync}.ts + queries/use-visitor-profile
    │   ├── search/             # CommandPaletteLoader (Cmd+K, next/dynamic),
    │   │                       # lib/filter-command-entries.ts (MiniSearch), ui/{command-palette-modal,command-palette-item},
    │   │                       # + __tests__/filter-command-entries.test.ts
    │   ├── telemetry-stream/   # FooterSseStatus, useTelemetryStream (ref-counted singleton SSE + visibilitychange + __tests__),
    │   │                       # queries/use-system-observability, lib/system-status-helpers,
    │   │                       # ui/{system-status-dashboard,capabilities-matrix-card,admin-diagnostics-card,admin-finops-control-plane,live-event-log-card,knowledge-leaderboard-card},
    │   │                       # ui/table/{observability-data-table,knowledge-leaderboard-columns,live-event-log-columns}
    │   │                       # + __tests__/{knowledge-leaderboard-card.integration.test.tsx,admin-diagnostics-card.test.tsx,admin-finops-control-plane.test.tsx} (RTL + MSW v3)
    │   ├── interactive-labs/   # FSD Slice Group для /lab/* (AGENTS.md + lab-workspace-loader.tsx на next/dynamic ssr:false, без barrel index.ts):
    │   │                       #   • high-load-storefront/{ui/{high-load-storefront-lab,storefront-controls-bar,storefront-performance-hud,storefront-stampede-section,storefront-virtual-table,storefront-telemetry,use-storefront-engine},lib/{sku-catalog-engine,sku-catalog.worker},__tests__/sku-catalog-engine.test.ts}
    │   │                       #   • redis-playground/ui/{redis-playground-lab,redis-batch-benchmark-section,redis-burst-probe-section}.tsx
    │   │                       #   • rwa-onchain-explorer/{ui/{rwa-onchain-explorer-lab,rwa-d3-chart},lib/rwa-format.ts,__tests__/rwa-format.test.ts}
    │   │                       #   • react-compiler/{ui/{react-compiler-lab,render-tree-node-card},lib/react-compiler-engine.ts,__tests__/react-compiler-engine.test.ts}
    │   │                       #   • xyflow-architecture/{ui/xyflow-architecture-lab.tsx,lib/xyflow-presets.ts,__tests__/xyflow-presets.test.ts}
    │   └── kb-sandboxes/       # Интерактивные песочницы в статьях (next/dynamic, точечный D3, MCP)
    │
    ├── entities/               # [Слой 4: Business Data Representation]
    │   │                       # Отображение данных предметной области (без глобальных сайд-эффектов)
    │   ├── knowledge-article/  # HAST RSC-рендер (mdx-article-renderer с renderWidget DI, code-block, callout-config, knowledge-skeletons),
    │   │                       # ArticleToc (IntersectionObserver), MetricsBar,
    │   │                       # ui/sidebar/{knowledge-sidebar,knowledge-sidebar-panel,knowledge-tree-item,use-kb-sidebar-tree},
    │   │                       # ui/directory/{knowledge-directory-explorer,directory-filter-bar,filtered-article-card,topic-directory-section,subtopic-preview-card},
    │   │                       # queries/use-knowledge-metrics (metrics, paginated metrics, mutations)
    │   ├── knowledge-content/  # mdx-fs-loader (primitive React.cache), mdx-ast-parser (remark/rehype HAST + :::qa/:::details), mdx-search-index,
    │   │                       # link-sanitizer, shiki-highlighter (FIFO), default-trending-slugs, mdx-types (+ __tests__)
    │   ├── workfolio-profile/  # author-contacts.ts, author-profile.ts, cv-file.ts (React.cache), workfolio-sections.tsx, workfolio-client-islands.tsx, CvDocumentShowcase (RSC) + CvViewTabs (Client Island)
    │   ├── interactive-lab/    # lab-types.ts + catalog/*.ts (1 файл на лабу) + тонкий lab-registry.ts (+ __tests__/lab-registry.test.ts) + ui/lab-guide-accordion.tsx (Zero-JS RSC <details> гайд)
    │   └── engineering-roadmap/# engineering-roadmap.ts, EngineeringRoadmapBoard, TechRadarTable + table/{tech-radar-data-table,tech-radar-columns}
    │
    └── shared/                 # [Слой 5: Infrastructure & Common Tools]
        │                       # Фундамент, не знающий о специфике бизнес-фичей
        ├── api/                # use-system-capabilities.ts, search-index-client.ts (shared TanStack/fetch helpers без cross-feature связей)
        ├── config/             # env.ts (Zod env + fail-closed Edge JWT) + sentry/* + posthog/posthog.config.ts (+ __tests__)
        ├── hooks/              # Read-only auth subscriber (use-cached-auth.ts) и декларативный use-track-exploration.ts
        ├── i18n/               # app-routes.ts (+ __tests__/app-routes.test.ts), load-messages.ts (+ __tests__/messages-parity.test.ts), pick-messages.ts, navigation.ts, routing.ts, request.ts
        ├── lib/                # api-client.ts (+ __tests__/api-client.test.ts), auth-refresh-coordinator.ts (single-flight + navigator.locks), edge-jwt.ts (+ __tests__/edge-jwt.test.ts), exploration-tracker.ts, url-redaction.ts (+ __tests__/url-redaction.test.ts), seo.ts, analytics.ts, palette.ts
        ├── providers/          # ThemeProvider, PostHogProvider (/ingest EU proxy + SPA pageviews + before_send URL redaction), QueryProvider (IDB allowlist + __tests__/query-provider.test.tsx)
        ├── store/              # Zustand: use-ui-store (+ __tests__), use-exploration-store (Explored X/6 + __tests__)
        └── ui/                 # brand-icons.tsx (локальные SVG GithubIcon / GoogleIcon / TelegramIcon / LinkedinIcon), copy-email-button.tsx (1-click Copy Email), __tests__/ui-kit-hygiene.test.ts (guard на @repo/ui примитивы)
```

### Золотое правило зависимостей FSD-Modular:

`app` ➔ `widgets` ➔ `features` ➔ `entities` ➔ `shared`.

- Модуль нижнего слоя **никогда не может импортировать** модуль верхнего слоя.
- `entities` не знают о `features` (например, компонент статьи не знает о модалке гостевого пропуска).
- `features` могут использовать `entities` (модалка авторизации знает о профиле посетителя).

---

## 3. Внутренняя анатомия слайса (`features/<slice>/`, `entities/<slice>/`) и Чеклист

Чтобы файлы внутри слайса не превращались в монолиты со смешанной ответственностью, соблюдай разделение по подпапкам:

- **`ui/`** — React-компоненты отображения (Server или Client Components).
- **`queries/`** — **ИСКЛЮЧИТЕЛЬНО** серверные хуки `TanStack Query` (`useQuery`, `useMutation`, `useInfiniteQuery`) и функции `fetch`. **ЗАПРЕЩЕНО** размещать внутри `queries/*` низкоуровневую работу с `BroadcastChannel`, `localStorage`, `sessionStorage` или сложные алгоритмы трансформации — выноси их в `lib/`.
- **`lib/`** — чистые доменные хелперы, парсеры, валидаторы и кросс-вкладочные синхронизаторы (например, `features/auth/lib/auth-cross-tab-sync.ts`, `entities/knowledge-content/lib/*`).
- **`shared/hooks/`** — чистые браузерные DOM / UI хуки (`ScrollSpy`, `ResizeObserver`), не привязанные к серверному API.
- **Slice Group (`features/<group>/<slug>/`)** — для коллекций однотипных модулей (например, `features/interactive-labs/<slug>/{ui,lib,queries,__tests__}`) запрещены общие плоские `ui/`, `lib/` и `__tests__/` на уровне группы. Имя папки строго совпадает со `<slug>` роута и записи каталога (`entities/interactive-lab/catalog/<slug>.ts`), в корне группы живут только плейбук и lazy-диспетчер (`lab-workspace-loader.tsx`), без barrel `index.ts`. Подпапки `lib/`, `queries/`, `__tests__/` создаются только по мере необходимости.

### Чеклист при добавлении новых модулей (`apps/web/src`):

1. Размещай новый модуль строго в его слое (`widgets/`, `features/`, `entities/`, `shared/`) и соответствующей подпапке (`ui/`, `queries/`, `lib/`).
2. Если добавляешь File-Based Metadata роут в `src/app/` без расширения файла в URL (`icon.tsx`, `apple-icon.tsx`, `opengraph-image.tsx`, `manifest.ts`), **обязательно** проверь `matcher` в `apps/web/src/proxy.ts`, чтобы `next-intl` не перехватывал его как локаль.
3. **Синхронизация дерева:** обнови ASCII-дерево в этом файле и в `apps/web/README.md`.
4. **Верификация:** прогоняй `pnpm biome check --write .`, `pnpm turbo typecheck`, `pnpm --filter @repo/web test`, `pnpm turbo build` и `pnpm --filter @repo/web test:e2e` (стандарты тестов описаны в `.agents/testing/testing-strategy.md`).
