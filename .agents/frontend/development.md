# ⚡ Next.js App Router, Workfolio CV, MDX, D3.js и React 19 Compiler (`apps/web`)

Этот документ описывает архитектуру фронтенд-приложения `apps/web`.

## 1. Главная страница (`/`) — Mobile-First Workfolio CV + Верхний Header

Стартовая страница — это ссылка-визитка, которую получают рекрутеры, тимлиды и СТО. Она сочетает чистую редакционную структуру **Workfolio** (Mobile-First) и живую демонстрацию нашей Full-Stack архитектуры:

1. **Sticky Top Header (Разгруженная шапка сайта — Mobile-First):**
   - Слева: Имя / логотип в стиле редакционных хлебных крошек (`workspace / workfolio-cv`) + статус-бейдж (`md+`).
   - Справа: `ThemeToggle`, адаптивный `LanguageSwitcher` (компактная циклическая кнопка на `< sm`, сегментированный переключатель `EN | UA | RU` на `>= sm`), **главная кнопка `Base of Knowledge`** и единственная быстрая кнопка **`ADR`** (на главной программно скроллит к `#tech-radar`, внутри Базы Знаний заменяется на `CV`).
   - Центральный список якорных ссылок из хедера **вынесен** в отдельный парящий навигатор страницы (`PageSectionNavigator`), чтобы не перегружать шапку на мобильных и планшетных экранах.
   - **Индикация доступа на кнопке `Base of Knowledge`:**
     - Для роли `GUEST`: иконка замка `🔒 Base of Knowledge` + бейдж `Protected`. Клик открывает модалку аутентификации `AuthModal`.
     - Для ролей `USER` / `ADMIN`: иконка открытого замка `🔓 Base of Knowledge` + роль и прямой переход в `/knowledge-base`.
       1.1. **Боковой Навигатор Секций (`PageSectionNavigator` + `useSectionNavigation`):**
   - Отслеживает текущую видимую секцию (`about`, `projects`, `experience`, `tech-radar`, `roadmap`) через пассивный `scroll`-слушатель с троттлингом на `requestAnimationFrame` (`ScrollSpy`).
   - Гарантирует плавный повторный скролл (`scrollIntoView`) даже если хэш в URL уже совпадает с выбранной секцией.
   - На десктопе (`xl:`) рендерится как минималистичный парящий outline-индикатор сбоку от контента; на мобильных и планшетах (`< xl`) — как компактная плавающая кнопка-таблетка в правом нижнем углу с всплывающим списком разделов.
2. **Hero & Personal Intro (в стиле Workfolio):**
   - Лаконичное позиционирование, ключевая специализация (Full-Stack TypeScript: Next.js, NestJS, Microservices, Architecture), быстрые ссылки (GitHub, LinkedIn, Telegram, Download CV) и краткий `Callout`-блок об архитектуре самого сайта.
3. **Featured Case Studies & Project Gallery (Workfolio Cards):**
   - Карточки ключевых проектов с фильтрацией по категориям, метриками результата и кнопкой просмотра архитектурного разбора.
4. **Experience & Engineering Timeline:**
   - Четкий хронологический список опыта работы, зон ответственности и инженерных достижений.
5. **Интерактивная матрица навыков — Tech Radar (`TanStack Table` + ADR Inspector):**
   - Выглядит как интерактивная база данных стека на движке `TanStack Table`.
   - Поддерживает поиск, фильтрацию по доменам (`Frontend`, `Backend`, `Database & Storage`, `DevOps & DX`, `Architecture`) и сортировку по опыту.
   - У каждой из 17 технологий есть кнопка **«Почему в стеке? (ADR)»**, открывающая структурное объяснение `Why / Where / How` из нашего ADR-каталога.
6. **Инженерный Footer:**
   - Бейджи репозитория и статуса `IndexedDB Offline-First`.
   - Живой индикатор `Server-Sent Events (SSE)` из микросервиса `telemetry-ms` (показывает пульс сервера и последние обезличенные события в реальном времени).

## 2. Закрытая База Знаний (`/[locale]/knowledge-base/*`) — SSG + MDX + WebP + D3.js + i18n (`next-intl`)

- **Мультиязычность (`next-intl`, `en` по умолчанию, `uk`, `ru` — ADR #16) и Production SEO (`apps/web/src/shared/lib/seo.ts`, `robots.ts`, `sitemap.ts`):**
  - Маршрутизация настроена в `apps/web/src/shared/i18n/routing.ts` с режимом `localePrefix: { mode: 'as-needed', prefixes: { uk: '/ua' } }` и `localeDetection: false`: дефолтный английский язык открывается по чистым ссылкам (`/`, `/knowledge-base/...`), а украинский и русский — с префиксами `/ua/...` и `/ru/...` (при хранении файлов с суффиксами `*.{en,uk,ru}.mdx`).
  - Модуль `apps/web/src/shared/lib/seo.ts` централизует валидацию `NEXT_PUBLIC_SITE_URL` (`parsed.origin`), генерацию `canonical`, матрицы `alternates.languages` (`hreflang` по ISO 639-1: `en`, `uk` ➔ `/ua`, `ru`, `x-default`) и OpenGraph-локалей (`en_US`, `uk_UA`, `ru_RU`). Статические `apps/web/src/app/robots.ts` и `sitemap.ts` (`dynamic = 'force-static'`) автоматически обходят Edge Proxy `src/proxy.ts` через `matcher` для файлов с точкой.
  - Конфигурация `apps/web/src/shared/i18n/request.ts` использует нативный API Next.js 16.3+ `next/root-params` (`await rootParams.locale()`) с валидацией через `SupportedLocaleEnum` из `@repo/shared-schemas`. **ЗАПРЕЩЕНО** использовать устаревший костыль `setRequestLocale()` или создавать `src/middleware.ts` (вместо него работает `src/proxy.ts`).
  - Для всех внутренних переходов в клиентских и серверных компонентах используй типизированные хелперы `Link`, `useRouter`, `usePathname` из `@/shared/i18n/navigation` (а не напрямую из `next/link` или `next/navigation`), чтобы сохранять активную локаль.
  - **Правило ICU MessageFormat в `apps/web/messages/<locale>/<domain>.json` (см. карту доменов в `apps/web/messages/AGENTS.md`):** Фигурные скобки `{...}` в строках JSON-словарей зарезервированы под переменные интерполяции (`{count}`, `{years}`). **ЗАПРЕЩЕНО** использовать неэкранированные фигурные скобки для обычного текста (например, `{a,b}` вызовет ошибку `INVALID_MESSAGE: INVALID_ARGUMENT_TYPE`) — используй квадратные скобки `[category]` или экранирование `'{'...'}`.
  - В шапке `WorkfolioHeader` (`widgets/header/`) встроен переключатель `LanguageSwitcher` (`EN | UA | RU`).
- **Layout с рекурсивным аккордеон-деревом (`KnowledgeSidebar` + Catch-All `/[locale]/knowledge-base/[...slug]`):**
  - Корневые разделы (`this-project` — «Этот проект», `react`, `typescript`, `nestjs`, `nestjs-prisma`, `architecture-devops`, `databases-sql`, `testing`, `system-design`, `others` — «Другое») поддерживают **неограниченную глубину вложенности подпапок и подпунктов** внутри `apps/web/content/<category>/<subtopic>/...`.
  - Дерево в левом сайдбаре (`entities/knowledge-article/ui/knowledge-sidebar.tsx`) свёрнуто по умолчанию (`DEFAULT_EXPANDED_FOLDERS = {}`), раскрывается кликом по всей строке раздела (`▸` → `▾`), автоматически разворачивает активную ветку (`expandKbAncestors`), имеет кнопку быстрого свёртывания/развёртывания всех веток и выводит лаконичные однострочные названия конспектов из поля `sidebarLabel` во фронтматтере. Промежуточные папки также имеют собственные SSG-страницы обзора и кликабельные `Breadcrumbs`.
- **SSG (`generateStaticParams`) и Colocated MDX + Shiki (`entities/knowledge-content` & `entities/knowledge-article`):**
  - Все статьи `.mdx` и промежуточные папки из `apps/web/content/` рекурсивно индексируются модулями `entities/knowledge-content/lib/*` (`mdx-fs-loader.ts`, `mdx-ast-parser.ts`, `mdx-search-index.ts`, `link-sanitizer.ts`, `shiki-highlighter.ts`) с поддержкой суффиксов локали (`*.en.mdx`, `*.uk.mdx`, `*.ru.mdx`) и автоматическим fallback на `.en.mdx`, компилируются на этапе сборки в статический HTML, а динамические метрики (просмотры, кнопка «Полезно») подгружаются и кэшируются через `TanStack Query` + `IndexedDB` (`entities/knowledge-article/queries/use-knowledge-metrics.ts`).
  - **Правило экономии токенов (Single-Locale First Audit):** при аудите, поиске устаревших фактов или ревизии статей в `apps/web/content/` сначала читай **только одну локаль** (например, `ru` или `en`), зафиксируй точный список файлов под обновление и только затем синхронно правь их во всех трёх локалях (`en`, `ru`, `uk`).
  - **MDX Zero-Eval HAST Pipeline & Async Server Renderer (`entities/knowledge-content/lib/*` & `entities/knowledge-article/ui/*`):** стандартный конвейер `unified` + `remark-parse` + `remark-gfm` + `remark-directive` (`::sandbox{name="..."}` / `:::sandbox{name="..."}`, Zero-JS нативные аккордеоны `:::qa[...]` / `:::details[...]{open}` в `<details>/<summary>` и `<Widget />`) ➔ `remark-rehype` (`HastRoot`) ➔ `hast-util-to-jsx-runtime` (`toJsxRuntime` в `mdx-article-renderer.tsx`). Обеспечивает Zero-Eval CSP рендеринг `h2–h4` с авто-генерацией якорей `id`, инлайн-разметки, GFM-таблиц, вложенных списков и чеклистов (`- [x]`), GitHub-стиль алертов (`> [!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!NOTE]`), `⚡ Quick Recall (TL;DR)` и `mtimeMs`-кэширование (`getAllKnowledgeFrontmatters` для дерева без парсинга тела + точечный парсинг одной статьи в `getArticleByPathSegments`).
  - **Zero-JS подсветка кода (`Shiki`) и навигация по статье (`ArticleToc`):** подсветка синтаксиса выполняется параллельно (`Promise.all`) на сервере через `shiki` (`highlightCodeServer`, `0 KB` клиентского бандла) с микро-островом `CodeCopyButton` и поддержкой `title="..."`. Справа от статьи на `xl+` закреплен липкий `DesktopArticleToc` (`ScrollSpy`), а на `< xl` выводится компактный раскрывающийся `MobileArticleToc`.
  - **Глобальный поиск `Cmd+K` (`features/search/command-palette-modal.tsx`), `#теги`, форматы (`cheat-sheet` | `deep-dive` | `adr`) и перелинковка (`ArticleFooterNav`):** сервер формирует компактный поисковый индекс `getKnowledgeSearchIndex` (по заголовкам статей, веткам `Тема / Подтема`, секциям `h2/h3` и `#тегам`) без сериализации AST-блоков. Внутри Базы Знаний работает интерактивный фильтр `KnowledgeDirectoryExplorer` и навигация `Предыдущая / Следующая статья` + `Похожие конспекты`.
- **Кастомные интерактивные MDX-острова (`features/kb-sandboxes/ui/mdx-client-widgets.tsx`):**
  - `<ArticleImageGrid />`: Обертка над `next/image` с автоматической отдачей в формате `WebP`, адаптивными сетками (`1-col`, `2-col`, `masonry`) и зумом по клику.
  - `<D3Playground />`: Интерактивные визуализации на `D3.js` (управляются через `useRef` + `Zustand`-фильтры):
    1. Граф сравнения пайплайна рендеринга и мемоизации `React 18 vs React 19` (`useCallback`, `useMemo`, React Compiler, `use()`).
    2. Интерактивный граф архитектуры этого монорепозитория (`Client -> Next.js Edge -> NestJS API -> Prisma/Neon -> Telemetry Microservice -> SSE`).

## 3. Оптимизация бандла: `React 19 Compiler` и RSC-острова

- В `next.config.ts` активированы `reactCompiler: { compilationMode: 'infer', panicThreshold: 'none' }`, `@next/bundle-analyzer` (`ANALYZE=true`) и `optimizePackageImports`.
- Поисковый индекс `Cmd+K` вынесен из `layout.tsx` в статический SSG-роут `/search-index/[locale]`, а мультиязычные словари нарезаются строго на сервере.

## 4. Стандарты Next.js AI Agents & Vercel React Best Practices

Обязательно соблюдать правила из `.agents/skills/react-next-best-practices/SKILL.md`:

1. **Next.js Local Version-Matched Docs (`nextjs.org/docs/app/guides/ai-agents`):** При работе с API Next.js сверяться с локальной документацией пакета в `apps/web/node_modules/next/dist/docs/` и соблюдать асинхронные контракты (`await params`, `await searchParams`, `await cookies()`).
2. **Eliminate Waterfalls (`async-*`):** Запускать независимые запросы параллельно через `Promise.all`, использовать `React.cache()` для чтения MDX на сервере.
3. **Bundle Optimization (`bundle-*`):** Грузить тяжелые клиентские модули (`D3.js` графы, модалки ADR) через `next/dynamic`, настраивать `optimizePackageImports` в `next.config.ts` и минимизировать сериализацию пропсов на границе `RSC -> Client Component`.
4. **Re-render Hygiene (`rerender-*`):** В `Zustand` не экспортировать базовый хук напрямую — использовать явные атомарные хуки (`usePalette()`, `useExpandedKbFolders()`), `useUIActions()` и `useRef` для транзиентных значений в `D3.js` (см. `.agents/frontend/state-and-forms.md`).
