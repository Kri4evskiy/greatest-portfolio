# 🌐 `@repo/web` — Фронтенд-приложение (Next.js 16 + React 19 + FSD-Modular)

Публичное портфолио в редакционной эстетике **Workfolio**, интерактивное CV (`/cv`), глобальный поиск `Cmd+K` и защищённая мультиязычная **База Знаний** (`/knowledge-base`). Приложение построено на **Next.js 16 (App Router)**, **React 19 Compiler**, **Tailwind CSS v4 (CSS-first Oxide)**, **Zero-CLS `next/font`**, **FSD-Modular**, **Zero-Eval HAST MDX Engine**, **next-intl (`EN / UK / RU`)**, **TanStack Query v5 + IndexedDB** и **Zustand**.

---

## 1. Архитектура: 5-слойный стандарт `FSD-Modular`

Классический Feature-Sliced Design адаптирован под **Next.js 16 App Router**: вместо слоя `pages/` используется нативный роутер `src/app/`, а инфраструктурный конфиг заголовков безопасности вынесен за пределы `src/` (`apps/web/config/`).

Зависимости направлены строго сверху вниз (`app` ➔ `widgets` ➔ `features` ➔ `entities` ➔ `shared`) — нижний слой никогда не импортирует верхний:

```text
apps/web/
├── config/
│   ├── security-headers.config.ts        # Генератор CSP, HSTS, X-Frame-Options, CORP, Permissions-Policy
│   └── utils/url-origin.util.ts          # Общие валидаторы origin и API_INTERNAL_URL для next.config.ts и CSP
├── content/                              # Colocated MDX-статьи (*.{en,uk,ru}.mdx) по категориям
├── e2e/                                  # Playwright E2E (Page Object Model + test.step)
│   ├── fixtures/app.fixture.ts           # Типизированные фикстуры страниц
│   ├── pages/                            # Page Objects (auth-modal.page.ts, system-status.page.ts)
│   └── specs/                            # Спеки сценариев (rbac-and-observability.spec.ts)
├── messages/                             # Доменные словари UI-переводов next-intl ({en,ru,uk}/*.json + локальный AGENTS.md роутер)
├── playwright.config.ts                  # Конфигурация Playwright + multi-service WebServer
├── vitest.config.mts                     # Конфигурация Vitest + jsdom + tsconfig paths
├── vitest.setup.ts                       # @testing-library/jest-dom + afterEach(cleanup)
└── src/
    ├── proxy.ts                          # Next.js 16 Edge Proxy: Web Crypto JWT + next-intl роутинг (исключает /monitoring, /ingest)
    ├── instrumentation.ts                # Next.js 16 Server/Edge Sentry entrypoint (register + onRequestError)
    ├── instrumentation-client.ts         # Next.js 16 Browser Sentry entrypoint (tunnel: '/monitoring', onRouterTransitionStart)
    │
    ├── app/                              # [Слой 1: Routing & Composition]
    │   ├── globals.css                   # Composition Root Tailwind v4 (@import "@repo/ui/theme.css" + @source)
    │   ├── global-error.tsx              # Глобальный Error Boundary (аварийный fallback всего <html>)
    │   ├── icon.tsx                      # Статическая фавиконка 32×32 (Obsidian Terminal Prompt >_)
    │   ├── apple-icon.tsx                # Иконка 180×180 для Apple / мобильных закладок
    │   ├── llms.txt/route.ts             # Компактный SSG-индекс /llms.txt по стандарту llmstxt.org (text/markdown, force-static)
    │   ├── llms-full.txt/route.ts        # Полное SSG инженерное досье /llms-full.txt для LLM-агентов (text/markdown, force-static)
    │   ├── monitoring/route.ts           # Same-origin stealth Sentry v11 туннель (/monitoring ➔ @sentry/nextjs/tunnel, обход AdBlock & SSRF)
    │   ├── sentry-tunnel/route.ts        # Типизированный managed tunnel handler для Vercel builds (предотвращает генерацию untyped route.js)
    │   ├── robots.ts                     # Статический SSG /robots.txt (force-static)
    │   ├── sitemap.ts                    # Статический SSG /sitemap.xml со всеми локалями и hreflang (force-static)
    │   ├── search-index/[locale]/
    │   │   └── route.ts                  # Статический SSG JSON-индекс для Cmd+K (force-static)
    │   └── [locale]/
    │       ├── layout.tsx                # Корневой layout: next/font, Zero-FOUC palette <script>, metadataBase, нарезанный NextIntlClientProvider
    │       ├── opengraph-image.tsx       # Локализованная (EN/UA/RU + Inter TTF) карточка-превью 1200×630 (Obsidian Editorial Dark, next/og)
    │       ├── page.tsx                  # Главная страница Workfolio: Hero, Impact KPIs, Core Stack, D3 Timeline, Experience, Endorsements, Closing CTA (RSC)
    │       ├── architecture/page.tsx     # Публичный роут Architecture: Header TOC + Bento, 19 ADR Tech Radar, curated this-project Case Studies, Backlog
    │       ├── error.tsx                 # Локализованный Error Boundary внутри LocaleRootLayout ('use client')
    │       ├── not-found.tsx             # Локализованная 404 страница внутри LocaleRootLayout (чистый RSC)
    │       ├── [...rest]/page.tsx        # Catch-all роут неизвестных путей внутри локали ➔ notFound()
    │       ├── cv/page.tsx               # Страница резюме (Server Island CvDocumentShowcase + CvViewTabs)
    │       ├── privacy/page.tsx          # Публичная SSG-страница Политики конфиденциальности (Google OAuth & GDPR)
    │       ├── auth/                     # Публичные noindex-страницы подтверждения email (verify-email/page.tsx) и сброса пароля (reset-password/page.tsx)
    │       ├── system-status/            # System Observability & API Inspector (page.tsx + loading.tsx, Edge JWT)
    │       ├── lab/                      # Защищённая Интерактивная Лаборатория (page.tsx хаб + [slug]/page.tsx shell, KB ↔ Lab sync, Edge JWT)
    │       └── knowledge-base/           # Защищённая База Знаний (layout + page + loading.tsx + [...slug] с dynamicParams=false & <Suspense>, Edge JWT)
    │
    ├── widgets/                          # [Слой 2: Composite UI Blocks]
    │   ├── header/                       # WorkfolioHeader + header-nav-config.ts + HeaderDesktopNav + HeaderSessionPopover/MobileSessionSection (header-session-menu.tsx) + MobileNavSheet + ContactPopover + LanguageSwitcher + ThemeToggle
    │   ├── hero-bento/                   # ArchitecturePageHeader (RSC TOC) + LiveSystemBentoCard (API/Redis/SSE + 4 Workspace Doors)
    │   └── footer/                       # WorkfolioFooter Colophon (PaletteSwatches + кликабельный SSE LIVE бейдж ➔ /system-status)
    │
    ├── features/                         # [Слой 3: User Scenarios & Interactions]
    │   ├── auth/                         # AuthModalLoader (next/dynamic) + тонкий AuthModal (Radix Tabs + sharedEmailRef) + ui/forms/{auth-signin-form,auth-signup-form,auth-verify-otp-form,auth-forgot-form}.tsx + ui/{password-strength-meter,local-dev-demo-box,social-auth-divider,verify-email-client,reset-password-client}.tsx + AuthCrossTabSyncBridge + ObservabilityIdentityBridge (+ __tests__) + lib/{auth-cross-tab-sync,auth-session-effects,clear-client-auth-state,oauth-helpers,onboarding-sync}.ts + queries/use-visitor-profile.ts
    │   ├── ai-assistant/                 # Lazy AI Concierge (0 KB до клика, pulsing FAB, non-modal Popover model picker, Turnstile bridge, sessionStorage draft, XSS-safe AiSafeMarkdown, hooks/ + queries/use-ai-config.ts + lib/ + ui/ + __tests__)
    │   ├── search/                       # CommandPaletteLoader (Cmd+K, next/dynamic)
    │   │                                 # + hooks/use-command-palette-controller.ts + lib/filter-command-entries.ts (MiniSearch fuzzy/prefix) + ui/{command-palette-modal,command-palette-item}.tsx (IME guard + WAI-ARIA combobox/listbox + #hash auth redirect)
    │   │                                 # + __tests__/filter-command-entries.test.ts
    │   ├── telemetry-stream/             # FooterSseStatus + use-telemetry-stream.ts (single ref-counted EventSource + visibilitychange + backoff + __tests__) + queries/use-system-observability.ts
    │   │                                 # + lib/system-status-helpers.ts + ui/{system-status-dashboard,capabilities-matrix-card,admin-diagnostics-card,admin-finops-control-plane,live-event-log-card,knowledge-leaderboard-card}.tsx
    │   │                                 # + ui/table/{observability-data-table,knowledge-leaderboard-columns,live-event-log-columns}.tsx
    │   │                                 # + __tests__/{knowledge-leaderboard-card.integration.test.tsx,admin-diagnostics-card.test.tsx,admin-finops-control-plane.test.tsx} (RTL + MSW v3)
    │   ├── interactive-labs/             # FSD Slice Group для /lab/* (AGENTS.md + lab-workspace-loader.tsx на next/dynamic ssr:false, без barrel index.ts):
    │   │                                 #   • high-load-storefront/{ui/{high-load-storefront-lab,storefront-controls-bar,storefront-performance-hud,storefront-stampede-section,storefront-virtual-table,storefront-telemetry,use-storefront-engine},lib/{sku-catalog-engine,sku-catalog.worker},__tests__/sku-catalog-engine.test.ts}
    │   │                                 #   • redis-playground/ui/{redis-playground-lab,redis-batch-benchmark-section,redis-burst-probe-section}.tsx
    │   │                                 #   • rwa-onchain-explorer/{ui/{rwa-onchain-explorer-lab,rwa-d3-chart},lib/rwa-format.ts,__tests__/rwa-format.test.ts}
    │   │                                 #   • react-compiler/{ui/{react-compiler-lab,render-tree-node-card},lib/react-compiler-engine.ts,__tests__/react-compiler-engine.test.ts}
    │   │                                 #   • xyflow-architecture/{ui/{xyflow-architecture-lab,controlled-flow-workspace,uncontrolled-flow-workspace,selected-node-bar}.tsx,lib/xyflow-presets.ts,__tests__/xyflow-presets.test.ts}
    │   └── kb-sandboxes/                 # Ленивые клиентские острова (ui/mdx-client-widgets.tsx через next/dynamic, точечный D3, MCP + lib/nest-ai-mcp-diagram.data.ts)
    │
    ├── entities/                         # [Слой 4: Business Data Representation]
    │   ├── workfolio-profile/            # author-contacts.ts, author-profile.ts, cv-file.ts (React.cache), lib/career-timeline.ts, ui/{hero,experience,endorsements,closing-cta,projects,cv,shared} (RSC секции + Embla-карусель + Dual-CV переключатель)
    │   ├── engineering-roadmap/          # engineering-roadmap.ts, EngineeringRoadmapBoard, TechRadarTable, AdrInspectorDialog + table/{tech-radar-data-table,tech-radar-columns}.tsx
    │   ├── interactive-lab/              # lab-types.ts + catalog/*.ts (1 файл на лабу) + тонкий lab-registry.ts (+ __tests__/lab-registry.test.ts) + ui/lab-guide-accordion.tsx (Zero-JS RSC <details> гайд)
    │   ├── knowledge-content/            # Серверный MDX/HAST-движок (mdx-fs-loader с примитивным React.cache, mdx-tree-builder, mdx-ast-parser, shiki FIFO, sanitizer, default-trending-slugs + __tests__)
    │   └── knowledge-article/            # Рендеринг статей (MdxArticleRenderer с DI-слотом renderWidget и Zero-JS :::qa/:::details аккордеонами, ui/{knowledge-breadcrumbs,knowledge-folder-view,knowledge-article-view}, TOC + hooks/use-active-heading.ts, ArticleMetricsBar без лишнего catalog GET, knowledge-skeletons + __tests__),
    │                                     # ui/sidebar/{knowledge-sidebar,knowledge-sidebar-panel,knowledge-tree-item,use-kb-sidebar-tree},
    │                                     # ui/directory/{knowledge-directory-explorer,directory-filter-bar,filtered-article-card,topic-directory-section,subtopic-preview-card},
    │                                     # + queries/use-knowledge-metrics.ts
    │
    └── shared/                           # [Слой 5: Infrastructure & Common Tools]
        ├── api/                          # use-system-capabilities.ts (shared SYSTEM_CAPABILITIES_QUERY_KEY + useSystemCapabilities), search-index-client.ts (Zod + in-flight dedup)
        ├── config/                       # env.ts (Zod env + fail-closed Edge JWT) + sentry/{sentry.config,sentry.server.config,sentry.edge.config}.ts + posthog/posthog.config.ts (+ __tests__)
        ├── hooks/                        # Read-only auth cache subscriber (use-cached-auth.ts на useSyncExternalStore) и декларативный use-track-exploration.ts
        ├── i18n/                         # load-messages.ts (+ __tests__/messages-parity.test.ts), pick-messages.ts, routing.ts, request.ts, navigation.ts
        ├── lib/                          # api-client.ts (+ __tests__/api-client.test.ts), auth-refresh-coordinator.ts (single-flight + navigator.locks), edge-jwt.ts (+ __tests__/edge-jwt.test.ts), exploration-tracker.ts, url-redaction.ts (+ __tests__/url-redaction.test.ts), seo.ts, palette.ts, analytics.ts
        ├── providers/                    # ThemeProvider (next-themes), PostHogProvider (/ingest EU proxy + SPA pageviews + before_send URL redaction), QueryProvider (IDB allowlist ['knowledge'] + __tests__/query-provider.test.tsx)
        ├── routes/                       # app-routes.ts (+ __tests__/app-routes.test.ts) — маршруты, локали, Edge Auth & ?token= предикаты
        ├── store/                        # useUIStore (+ __tests__/use-ui-store.test.ts), useExplorationStore (Explored X/6 в sessionStorage + __tests__/use-exploration-store.test.ts)
        └── ui/                           # brand-icons.tsx (локальные SVG GithubIcon / GoogleIcon / TelegramIcon / LinkedinIcon), copy-email-button.tsx (1-click Copy Email), scroll-reveal.tsx (SSR-visible ScrollReveal), __tests__/{scroll-reveal.test.tsx,ui-kit-hygiene.test.ts}
```

### Почему нет плоских папок `components/`, `hooks/`, `lib/` и как разделены хуки

1. **Изоляция по доменам и направлениям зависимостей:** плоские папки `src/components/` и `src/lib/` скрывают связи между доменами и быстро превращаются в «свалку» с циклическими импортами. В `FSD-Modular` каждый модуль лежит в своём слое и публикует чёткую границу ответственности.
2. **Серверные `queries/` vs браузерные `shared/hooks/`:**
   - **Серверные хуки (`TanStack Query`)** привязаны к конкретному бизнес-домену и API-контракту, поэтому живут строго внутри доменных подпапок `queries/`: `features/auth/queries/use-visitor-profile.ts` и `entities/knowledge-article/queries/use-knowledge-metrics.ts`.
   - **Клиентские хуки** (не делающие прямых сетевых вызовов) вынесены в `shared/hooks/`: `use-cached-auth.ts` (read-only подписка на кэш сессии) и `use-track-exploration.ts` (декларативная фиксация шагов онбординга).
3. **Вертикальный Slice Group для коллекций стендов (`features/interactive-labs/<slug>/`):** вместо общих плоских папок `ui/`, `lib/` и `__tests__/` на все лабы, каждая песочница изолирована в собственной папке со строгим совпадением имени по `<slug>` (`<slug>/{ui,lib,queries,__tests__}` ↔ `entities/interactive-lab/catalog/<slug>.ts` ↔ `/lab/<slug>`). В корне группы остаются только `AGENTS.md` и lazy-диспетчер `lab-workspace-loader.tsx` (без barrel `index.ts`), поэтому рост до 20+ лаб не смешивает движки, воркеры и тесты между собой.

---

## 2. Жизненный цикл запроса и рендеринга (Request & Rendering Lifecycle)

```text
Входящий HTTP / RSC-запрос
  │
  ▼ 1. Edge Proxy (src/proxy.ts)
       Проверка маршрутов /knowledge-base*, /system-status* и /lab* (isProtectedRoutePath) ➔ verifyEdgeJwtHs256() через Web Crypto API (crypto.subtle)
       Протухший 15m kb_access_token при наличии kb_has_refresh=1 ➔ Silent Refresh Bounce (/?refresh=access&redirect=...)
       Нет активной сессии ➔ Redirect на /?unlock=access&redirect=...
       Валидна (или публичный роут `/` / `/architecture` / `/cv` / `/privacy`) ➔ next-intl роутинг (en без префикса, /ua, /ru)
  │
  ▼ 2. Server Components / SSG (app/[locale]/*)
       Дерево и хабы: getAllKnowledgeFrontmatters() (только gray-matter + mtimeMs-кэш, 0 парсинга тела)
       Статья: getArticleByPathSegments() ➔ Zero-Eval HAST (remark ➔ rehype) + Shiki (кэш + Promise.all)
       Локали: pickLocalized(field, locale) нарезает только активную локаль на сервере
  │
  ▼ 3. Streaming & Client Islands ('use client')
       Тяжёлые визуализации (D3.js) грузятся лениво через next/dynamic (ssr: false)
       Cmd+K индекс предзагружается по hover/focus (search-index-client.ts ➔ /search-index/[locale])
       Live SSE (use-telemetry-stream.ts) закрывает EventSource при document.hidden (visibilitychange) и переподключается на pageshow/pagehide/visible для сохранения bfcache и квоты SSE
  │
  ▼ 4. Client State & Offline Cache
       Typed apiClient (shared/lib/api-client.ts) на базе Axios (interceptors, X-Request-Id, timeout, AbortSignal) + Zod-валидация и API_ENDPOINTS
       3-слойные queries/*.ts (Standalone Fetcher ➔ queryOptions / infiniteQueryOptions ➔ use* Hook)
       TanStack Query v5 + IndexedDB Persister (idb-keyval, 24h TTL, allowlist строго `['knowledge', ...]`; auth/telemetry никогда не персистятся в IndexedDB)
       Zustand (useUIStore) хранит только локальное UI-состояние (модалки, фильтры Tech Radar, папки сайдбара в sessionStorage)
```

---

## 3. Ключевые архитектурные решения («Почему сделано именно так»)

1. **`src/proxy.ts` + `next/root-params` вместо устаревших `middleware.ts` и `setRequestLocale()`:**
   - В Next.js 16 точка перехвата на Edge перенесена в `src/proxy.ts` (`export async function proxy(request: NextRequest)`), где объединены крипто-проверка JWT и `createMiddleware(routing)` из `next-intl`.
   - Локаль в Server Components и `src/shared/i18n/request.ts` резолвится нативно через `await rootParams.locale()` (`next/root-params`) с валидацией через `SupportedLocaleEnum`, без устаревшего костыля `setRequestLocale()`.
2. **Zero-Eval HAST MDX (`remark-directive` + `hast-util-to-jsx-runtime`) вместо `eval` / `next-mdx-remote`:**
   - Классические MDX-раннеры компилируют Markdown в JS-код и исполняют его через `new Function()` / `eval`, что ломает строгий `CSP` без `'unsafe-eval'` и утяжеляет клиентский бандл.
   - Наш конвейер в `entities/knowledge-content/lib/mdx-ast-parser.ts` строит синтаксическое дерево (`remark-parse` + `remark-gfm` + `remark-directive`), вырезает произвольный сырой HTML, переводит дерево в `HastRoot` (`remark-rehype`) и рендерит React-элементы прямо на сервере через `toJsxRuntime` (`hast-util-to-jsx-runtime`).
   - Интерактивные виджеты подключаются декларативно через `<Widget />` или директивы `::sandbox{name="..."}` / `:::sandbox{name="..."}` и маппятся через типизированный реестр `MDX_WIDGET_REGISTRY` в `features/kb-sandboxes/ui/mdx-client-widgets.tsx`, а Zero-JS нативные аккордеоны `<details>/<summary>` оформляются контейнерными директивами `:::qa[...]` / `:::details[...]{open}`.
   - Для скорости в `next dev` и при `next build` дерево сайдбара использует `getAllKnowledgeFrontmatters()` без парсинга тела статей, а `getArticleByPathSegments()` парсит HAST только для одной запрошенной статьи с проверкой `fs.statSync().mtimeMs`.
3. **Жёсткое разделение серверного стейта (`TanStack Query`) и клиентского UI-стейта (`Zustand`):**
   - Серверные сущности (`/api/auth/me`, `/api/knowledge/metrics`) никогда не дублируются в `Zustand`. Ими управляет `TanStack Query v5` с персистенцией в `IndexedDB` (`src/shared/providers/query-provider.tsx`, `gcTime` и `maxAge` — 24 часа, `staleTime` — 5 минут) и оптимистичными обновлениями (`onMutate` / `onError` в `useIncrementHelpfulMutation`).
   - `useUIStore` (`Zustand`) отвечает исключительно за синхронное UI-состояние: открытие `AuthModal` / `CommandPaletteModal`, фильтр `TechRadarTable`, инспектор ADR и раскрытые ветки `KnowledgeSidebar` (с SSR-безопасной гидратацией из `sessionStorage`).
4. **Интеграция с монорепозиторием (`@repo/shared-schemas`, `@repo/ui`, `apps/api`):**
   - `@repo/shared-schemas` (`Zod v4`) — единый источник контрактов: Auth-схемы (`RegisterSchema`, `LoginSchema`, `ResetPasswordSchema` для `React Hook Form` на клиенте и `ZodValidationPipe` на бэкенде), `SessionProfileSchema`, `ArticleMetaSchema`, `TelemetryEventSchema`, `KnowledgeCategoryEnum` и константы `KB_ACCESS_COOKIE_NAME`.
   - `@repo/ui` — дизайн-система на **Tailwind CSS v4** + **Radix UI** со 100% покрытием всех компонентов в Storybook 11.
   - Связь с `apps/api` идёт через same-origin `/api/*` rewrites в `next.config.ts` (`API_INTERNAL_URL`), что позволяет бесшовно передавать `HttpOnly` cookie `kb_access_token` и держать `EventSource` на `/api/telemetry/stream`.
5. **CSS-first Tailwind CSS v4, 2D Appearance (`Mode × Palette`), Zero-CLS шрифты и осознанные Modern Web trade-offs:**
   - **Composition Root + инверсия зависимостей:** `apps/web/src/app/globals.css` запускает движок `@tailwindcss/postcss`, импортирует чистый контракт дизайн-системы `@repo/ui/theme.css` (`@theme inline`, `@custom-variant dark`) и объявляет границы сканирования `@source` для `src/`, `content/` и `packages/ui/src`.
   - **Cascade Layers & Baseline UX:** в `@layer base` включены `scrollbar-gutter: stable`, `scrollbar-width: thin`, `scroll-padding-top`, `text-wrap: balance` (заголовки) и `text-wrap: pretty` (абзацы); `.shiki`, `@starting-style` анимации входа `Dialog` и синхронизированные с Radix Popper `@keyframes` входа/выхода для `Popover` и `Tooltip` изолированы в `@layer components`; `@media (prefers-reduced-motion: reduce)` вынесено вне `@layer`, чтобы перекрывать утилиты без `!important`.
   - **2D Appearance и Zero-CLS шрифты:** `ThemeToggle` объединяет тему (`Light / Dark / System`) и семантическую палитру (`Warm Paper / Graphite / Sepia`) с Zero-FOUC `<Script strategy="beforeInteractive">` (`PALETTE_INIT_SCRIPT`); `Inter`, `JetBrains Mono` и акцентный `Lora` (`latin + cyrillic`) встраиваются на этапе сборки через `next/font/google`.
   - **Точечные `@container` queries и компромиссы:** `Card` и `ArticleImageGrid` адаптируются от ширины собственного контейнера (`@xs`, `@sm`, `@md`); для модальных окон и `CommandPaletteModal` осознанно оставлен `Radix UI Dialog` (фокус-трап и scroll-lock) с CSS `@starting-style` вместо нативного `<dialog>`, а `CSS Anchor Positioning` и `light-dark()` отложены до полного соответствия нашему `browserslist` (`Chrome >= 111`, `Edge >= 111`, `Firefox >= 128`, `Safari >= 16.4`).
6. **Production Observability (`Sentry v11` + `PostHog EU` + `ObservabilityIdentityBridge`):**
   - Оба SDK работают **строго в `production`** по умолчанию (на `dev` включаются только вручную флагами `NEXT_PUBLIC_*_ENABLE_IN_DEV=true`) и проксируются через `'self'` (`/monitoring` ➔ `@sentry/nextjs/tunnel` и `/ingest/*` ➔ EU Cloud `eu.i.posthog.com`, исключённые в `src/proxy.ts`), что обходит AdBlockers и сохраняет строгий `CSP`.
   - Корневой мост `features/auth/observability-identity-bridge.tsx` (рядом с `AuthCrossTabSyncBridge` в `app/[locale]/layout.tsx`) синхронизирует `SessionProfile` с `posthog.identify(profile.id)` и `Sentry.setUser(...)` (дедуплицируя рефетчи), сбрасывает обе системы и теги Sentry при явном `logout` **или** истечении 1-дневной `HttpOnly` cookie на новой вкладке, а `instrumentation-client.ts` прикрепляет 1-клик ссылку `posthog.get_session_replay_url()` в `Sentry.beforeSend`.

---

## 4. Безопасность фронтенда

1. **Строгий `Content-Security-Policy` и HTTP-заголовки (`config/security-headers.config.ts`):**
   - В `production` из `script-src` полностью исключён `'unsafe-eval'`, а из `connect-src` убраны локальные порты (`:4000`, `:4001`, `localhost`). Домен `https://challenges.cloudflare.com` добавляется в `script-src` и `frame-src` строго capability-gated при заданном `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
   - Включены `Strict-Transport-Security` (2 года, `preload`), `Cross-Origin-Opener-Policy: same-origin`, `X-Content-Type-Options: nosniff`, `Permissions-Policy` и `poweredByHeader: false`.
   - **Clickjacking + SPA-безопасный `/cv` PDF:** все страницы сайта отдаются с `frame-ancestors 'none'` и `X-Frame-Options: DENY`. Документные заголовки содержат `object-src 'self'` и `frame-src 'self'`, чтобы клиентские SPA-переходы `<Link href="/cv">` не блокировали встроенный `<object type="application/pdf">`, а `frame-ancestors 'self'` / `X-Frame-Options: SAMEORIGIN` разрешены **исключительно** для статических PDF-ассетов `/cv/:path+`.
2. **Edge Web Crypto JWT-верификация (`src/proxy.ts` + `src/shared/lib/edge-jwt.ts`):**
   - Токен `kb_access_token` хранится только в `HttpOnly, SameSite=Lax` (`Secure` в prod) cookie — он физически недоступен из `document.cookie` или `LocalStorage`.
   - На Edge перед рендерингом `/knowledge-base` проверяется `alg === 'HS256'`, `exp` и криптографическая подпись через нативный `crypto.subtle.verify` с кэшированием `CryptoKey` (`0 KB` внешних JWT-библиотек).
3. **RBAC UI, Open Redirect и санитизация контента:**
   - Доступ к Базе Знаний и закрытым кейсам контролируется на уровне UI (`WorkfolioHeader`, `CaseStudyReadButton` с открытием `AuthModal`) и на уровне Edge (`src/proxy.ts`) + API (`JwtRolesGuard`), а публичный SSE-стрим и фронтенд не экспонируют чувствительные поля и админские секреты.
   - `AuthModal` нормализует `?redirect=` через `normalizeAuthRedirectPath` (разрешены строго внутренние защищённые пути `/knowledge-base*`, `/system-status*` и `/lab*`).
   - `link-sanitizer.ts` (`classifySafeMarkdownLink`, `isSafeMarkdownImageSrc`) блокирует `javascript:`, `data:` и protocol-relative `//` ссылки в Markdown.

---

## 5. Структура роутов и команды разработки

### Основные маршруты (`apps/web/src/app`)

| Маршрут                              | Тип рендеринга                | Назначение                                                                                         |
| :----------------------------------- | :---------------------------- | :------------------------------------------------------------------------------------------------- |
| `/[locale]` (`/`, `/ua`, `/ru`)      | `SSG`                         | Главная страница Workfolio: Hero, KPI, Core Stack, D3 Timeline, Experience, Endorsements, CTA      |
| `/[locale]/architecture`             | `SSG`                         | Публичная витрина архитектуры: Header + Bento, 19 ADR Tech Radar, `this-project` кейсы, Backlog    |
| `/[locale]/cv`                       | `SSG`                         | Страница резюме: встроенный просмотр `public/cv/*.pdf` и структурированный ATS-режим               |
| `/[locale]/privacy`                  | `SSG`                         | Публичная политика конфиденциальности (Google/GitHub OAuth & GDPR)                                 |
| `/[locale]/auth/*`                   | `SSG` (`noindex`)             | Подтверждение email (`verify-email`) и сброс пароля (`reset-password`) с `replaceState`            |
| `/[locale]/system-status`            | `SSG` + Edge JWT              | Инспектор API: матрица `/api/capabilities`, Cursor-лог событий (`SSE`), Offset-рейтинг и FinOps    |
| `/[locale]/lab` и `/lab/[slug]`      | `SSG` + Edge JWT              | Интерактивная лаборатория (5 живых стендов, `next/dynamic ssr: false`, Zero-JS гайды)              |
| `/[locale]/knowledge-base`           | `SSG` + Edge JWT              | Обзорный каталог Базы Знаний с фильтром по категориям, форматам и `#тегам`                         |
| `/[locale]/knowledge-base/[...slug]` | `SSG` + Edge JWT              | Универсальный catch-all роут: хабы тем, вкладки подтем и статьи с `TOC` и метриками                |
| `/[locale]/[...rest]`                | `RSC` (`notFound()`)          | Перехват неизвестных URL внутри локали с рендером `[locale]/not-found.tsx` в layout                |
| `/robots.txt` и `/sitemap.xml`       | Static Route (`force-static`) | SSG-правила индексации и мультиязычная карта сайта с матрицей `hreflang` (`en/uk/ru`)              |
| `/llms.txt` и `/llms-full.txt`       | Static Route (`force-static`) | `text/markdown` пара по `llmstxt.org`: компактный индекс и полное инженерное досье (19 ADR, гайды) |
| `/monitoring` и `/sentry-tunnel`     | Dynamic Route (`POST`)        | Same-origin Sentry v11 туннель (`@sentry/nextjs/tunnel`, обход AdBlock + без кук/SSRF)             |
| `/search-index/[locale]`             | Static Route (`force-static`) | Предсобранный JSON-индекс для мгновенного поиска `Cmd+K`                                           |

### Команды разработки

```bash
# Запуск dev-сервера Next.js на порту 3000 (из корня монорепозитория)
pnpm --filter @repo/web dev

# Проверка типов TypeScript, линтер/форматтер Biome и тесты (Vitest + Playwright E2E)
pnpm --filter @repo/web typecheck
pnpm --filter @repo/web lint
pnpm --filter @repo/web test
pnpm --filter @repo/web test:coverage
pnpm --filter @repo/web test:e2e

# Форматирование всего монорепозитория через Biome
pnpm biome check --write .

# Production-сборка (включая SSG-генерацию всех страниц и /search-index/*)
pnpm --filter @repo/web build

# Анализ клиентского бандла (@next/bundle-analyzer)
ANALYZE=true pnpm --filter @repo/web build
```
