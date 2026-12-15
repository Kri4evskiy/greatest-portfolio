import type { SupportedLocale } from '@repo/shared-schemas'

export type LabTier = 'client-island' | 'live-backend'
export type LabWave = 1 | 2
export type LabStatus = 'preview' | 'live'
export type LabBackendCapability = 'redisCache' | 'rateLimiter'

export type LocalizedLabCopy = Readonly<Record<SupportedLocale, string>>

export interface LabGuideContent {
  readonly howItWorks: LocalizedLabCopy
  readonly whatToTry: LocalizedLabCopy
  readonly scopeBoundaries: LocalizedLabCopy
  readonly keyTakeaway: LocalizedLabCopy
}

export interface LabDefinition {
  readonly slug: string
  readonly tier: LabTier
  readonly wave: LabWave
  readonly status: LabStatus
  readonly title: LocalizedLabCopy
  readonly summary: LocalizedLabCopy
  readonly techStack: readonly string[]
  readonly relatedArticlePaths: readonly string[]
  readonly backendCapabilities?: readonly LabBackendCapability[]
  readonly guide: LabGuideContent
}

export const LAB_REGISTRY: readonly LabDefinition[] = [
  {
    slug: 'xyflow-architecture',
    tier: 'client-island',
    wave: 1,
    status: 'live',
    title: {
      en: 'XYFlow Interactive Node Builder',
      ru: 'XYFlow Интерактивный нодовый конструктор',
      uk: 'XYFlow Інтерактивний нодовий конструктор',
    },
    summary: {
      en: 'Interactive @xyflow/react canvas exploring Controlled vs Uncontrolled state, drag-and-drop architecture presets, cycle validation, and JSON export.',
      ru: 'Интерактивный канвас @xyflow/react: Controlled vs Uncontrolled режимы, drag-and-drop пресеты архитектуры, валидация циклов и экспорт JSON.',
      uk: 'Інтерактивний канвас @xyflow/react: Controlled vs Uncontrolled режими, drag-and-drop пресети архітектури, валідація циклів та експорт JSON.',
    },
    techStack: ['@xyflow/react', 'React 19', 'TypeScript 7'],
    relatedArticlePaths: ['technologies/xyflow/react-flow-controlled-vs-uncontrolled-guide'],
    guide: {
      howItWorks: {
        en: 'Runs @xyflow/react inside an isolated client island (0 KB graph runtime on Knowledge Base routes). Switching between Controlled and Uncontrolled modes changes who owns node positions: React state with full Undo/Redo history & BFS cycle validation vs XYFlow internal Zustand store with zero parent re-renders on drag.',
        ru: 'Работает на @xyflow/react внутри изолированного клиентского острова (0 КБ графового рантайма на страницах Базы знаний). Переключатель Controlled / Uncontrolled меняет владельца состояния узлов: React-стейт с историей Undo/Redo и BFS-проверкой циклов против внутреннего стора XYFlow с нулём ре-рендеров родителя при drag.',
        uk: 'Працює на @xyflow/react усередині ізольованого клієнтського острова (0 КБ графового рантайму на сторінках Бази знань). Перемикач Controlled / Uncontrolled змінює власника стану вузлів: React-стейт із історією Undo/Redo та BFS-перевіркою циклів проти внутрішнього стору XYFlow із нулем ре-рендерів батька при drag.',
      },
      whatToTry: {
        en: '1) Switch presets (Monorepo, Edge Auth, Flow Basics) and click any node to open its linked Knowledge Base note. 2) Try connecting a downstream node back to an upstream node — the BFS DAG guard blocks the cycle. 3) Toggle Controlled vs Uncontrolled and drag nodes to see why Undo/Redo requires Controlled ownership.',
        ru: '1) Переключай пресеты (Монорепо, Edge Auth, Основы Flow) и кликай по узлам, чтобы открыть связанную статью Базы знаний. 2) Попробуй соединить нижний узел обратно с верхним — BFS DAG-валидатор заблокирует цикл. 3) Переключи Controlled vs Uncontrolled и подвигай узлы, чтобы понять, почему Undo/Redo возможен только в Controlled.',
        uk: '1) Перемикай пресети (Монорепо, Edge Auth, Основи Flow) і клікай по вузлах, щоб відкрити пов’язану статтю Бази знань. 2) Спробуй з’єднати нижній вузол назад із верхнім — BFS DAG-валідатор заблокує цикл. 3) Перемкни Controlled vs Uncontrolled і порухай вузли, щоб побачити, чому Undo/Redo потребує Controlled.',
      },
      scopeBoundaries: {
        en: 'Pure client-side sandbox (0 backend calls, 0 DB writes). Export JSON copies the current graph snapshot to your clipboard; graphs are intentionally not persisted to PostgreSQL in Wave 1.',
        ru: 'Чисто клиентская песочница (0 запросов к бэкенду, 0 записей в БД). Export JSON копирует текущий снимок графа в буфер обмена; сохранение пользовательских графов в PostgreSQL намеренно не включено в Волне 1.',
        uk: 'Суто клієнтська пісочниця (0 запитів до бекенду, 0 записів у БД). Export JSON копіює поточний знімок графа у буфер обміну; збереження користувацьких графів у PostgreSQL навмисно не включено у Хвилі 1.',
      },
      keyTakeaway: {
        en: 'Use Controlled mode when the host app must enforce graph invariants (DAG cycles, Undo/Redo, server sync); choose Uncontrolled for read-mostly or high-frequency interactive canvases where parent re-renders would hurt frame pacing.',
        ru: 'Используй Controlled-режим, когда приложение обязано гарантировать инварианты графа (запрет циклов, Undo/Redo, синк с сервером); выбирай Uncontrolled для высокочастотных канвасов, где ре-рендеры родителя просаживают FPS.',
        uk: 'Використовуй Controlled-режим, коли застосунок має гарантувати інваріанти графа (заборона циклів, Undo/Redo, синк із сервером); обирай Uncontrolled для високочастотних канвасів, де ре-рендери батька просаджують FPS.',
      },
    },
  },
  {
    slug: 'redis-playground',
    tier: 'live-backend',
    wave: 1,
    status: 'live',
    title: {
      en: 'Redis Rate Limiter, Cache-Aside & Batch Benchmark',
      ru: 'Redis Rate Limiter, Cache-Aside и Batch-бенчмарк',
      uk: 'Redis Rate Limiter, Cache-Aside та Batch-бенчмарк',
    },
    summary: {
      en: 'Live NestJS + Upstash Redis sandbox: burst requests (Cache MISS -> HIT, real 429) and controlled 5 000-event batch throughput benchmark.',
      ru: 'Живая песочница NestJS + Upstash Redis: burst-запросы (Cache MISS -> HIT, реальный 429) и контролируемый батч-бенчмарк на 5 000 событий.',
      uk: 'Жива пісочниця NestJS + Upstash Redis: burst-запити (Cache MISS -> HIT, реальний 429) та контрольований батч-бенчмарк на 5 000 подій.',
    },
    techStack: ['Upstash Redis', 'NestJS 12', 'Lua', 'Server-Timing'],
    relatedArticlePaths: [
      'this-project/backend-architecture/redis-rate-limiting-cache-and-session-revocation',
      'architecture-devops/caching/caching-strategies-and-redis-patterns',
    ],
    backendCapabilities: ['redisCache', 'rateLimiter'],
    guide: {
      howItWorks: {
        en: 'Calls live NestJS endpoints behind JwtRolesGuard and atomic Lua @Throttle. Part 1 sends 10 sequential probes to GET /api/lab/redis/probe (limit 6 req / 15s) returning real Cache MISS -> Cache HIT -> HTTP 429 with Server-Timing headers. Part 2 sends 1 POST to /api/lab/redis/batch-benchmark that processes up to 5 000 synthetic events through a server-side Token Bucket backpressure pipeline.',
        ru: 'Обращается к живым NestJS-эндпоинтам за JwtRolesGuard и атомарным Lua @Throttle. Часть 1 шлёт 10 последовательных запросов на GET /api/lab/redis/probe (лимит 6 req / 15s), показывая реальный Cache MISS -> Cache HIT -> HTTP 429 с заголовками Server-Timing. Часть 2 шлёт 1 POST на /api/lab/redis/batch-benchmark, прогоняя до 5 000 синтетических событий через серверный Token Bucket / Backpressure.',
        uk: 'Звертається до живих NestJS-ендпоінтів за JwtRolesGuard та атомарним Lua @Throttle. Частина 1 надсилає 10 послідовних запитів на GET /api/lab/redis/probe (ліміт 6 req / 15s), показуючи реальний Cache MISS -> Cache HIT -> HTTP 429 із заголовками Server-Timing. Частина 2 надсилає 1 POST на /api/lab/redis/batch-benchmark, проганяючи до 5 000 синтетичних подій через серверний Token Bucket / Backpressure.',
      },
      whatToTry: {
        en: '1) Click "Burst 10 requests" and compare latency between MISS (#1), HIT (#2–#6), and real 429 (#7–#10). 2) In Batch Benchmark, switch Events to 5 000 and lower Bucket cap to 250 — notice the live preview update, then click "Run Batch Benchmark" to observe real server throughput, p50/p95 chunk latency, and backpressure drop ratio.',
        ru: '1) Нажми «Burst 10 запросов» и сравни задержку между MISS (#1), HIT (#2–#6) и реальным 429 (#7–#10). 2) В Batch-бенчмарке выбери 5 000 событий и уменьши ёмкость bucket до 250 — увидишь живой прогноз, затем нажми «Запустить Batch-бенчмарк», чтобы измерить реальный events/sec, p50/p95 и процент отброшенных событий.',
        uk: '1) Натисни «Burst 10 запитів» і порівняй затримку між MISS (#1), HIT (#2–#6) та реальним 429 (#7–#10). 2) У Batch-бенчмарку обери 5 000 подій і зменш ємність bucket до 250 — побачиш живий прогноз, потім натисни «Запустити Batch-бенчмарк», щоб виміряти реальний events/sec, p50/p95 і частку відкинутих подій.',
      },
      scopeBoundaries: {
        en: 'Burst probes hit real Upstash Redis (or local In-Memory fallback when REDIS_URL is unset) and real NestJS throttler guards. Batch Benchmark intentionally sends 1 compressed HTTP payload instead of 5 000 separate HTTP calls to stay 100% Free-Tier safe on Render/Upstash without self-DDoS.',
        ru: 'Burst-запросы реально идут в Upstash Redis (или локальный In-Memory fallback без REDIS_URL) и живой NestJS Throttler. Batch-бенчмарк намеренно шлёт 1 сжатый POST-запрос вместо 5 000 отдельных HTTP-вызовов, чтобы оставаться на 100% безопасным для $0 Free-Tier Render/Upstash без само-DDoS.',
        uk: 'Burst-запити реально йдуть в Upstash Redis (або локальний In-Memory fallback без REDIS_URL) і живий NestJS Throttler. Batch-бенчмарк навмисно надсилає 1 стиснутий POST-запит замість 5 000 окремих HTTP-викликів, щоб залишатися на 100% безпечним для $0 Free-Tier Render/Upstash без само-DDoS.',
      },
      keyTakeaway: {
        en: 'Always enforce rate limits atomically (Lua script in Redis) so concurrent bursts cannot race past quotas, and pair high-volume ingestion with Token Bucket backpressure + bounded chunking to keep p95 latency and V8 heap predictable.',
        ru: 'Всегда делай rate limiting атомарным (Lua-скрипт в Redis), чтобы параллельные всплески не пробивали лимит, а при массовом приёме событий используй Token Bucket backpressure и батчинг чанками для предсказуемых p95 и V8 Heap.',
        uk: 'Завжди роби rate limiting атомарним (Lua-скрипт у Redis), щоб паралельні сплески не пробивали ліміт, а при масовому прийомі подій використовуй Token Bucket backpressure і батчинг чанками для передбачуваних p95 та V8 Heap.',
      },
    },
  },
  {
    slug: 'high-load-storefront',
    tier: 'client-island',
    wave: 2,
    status: 'live',
    title: {
      en: 'High-Load 10 000+ SKU Storefront & 5 000 ev/s Stream',
      ru: 'High-Load витрина 10 000+ SKU и поток 5 000 соб/с',
      uk: 'High-Load вітрина 10 000+ SKU та потік 5 000 под/с',
    },
    summary: {
      en: 'Web Worker catalog generation (up to 50 000 SKUs), @tanstack/react-virtual 60 FPS list, faceted search, and 5 000 events/s rAF Ring Buffer vs Naive React benchmark.',
      ru: 'Генерация до 50 000 SKU в Web Worker, виртуализация @tanstack/react-virtual (60 FPS), фасетный поиск и поток 5 000 соб/с через rAF Ring Buffer vs Naive React.',
      uk: 'Генерація до 50 000 SKU у Web Worker, віртуалізація @tanstack/react-virtual (60 FPS), фасетний пошук і потік 5 000 под/с через rAF Ring Buffer vs Naive React.',
    },
    techStack: ['Web Worker', '@tanstack/react-virtual', 'rAF Ring Buffer', 'React 19'],
    relatedArticlePaths: [],
    guide: {
      howItWorks: {
        en: 'A dedicated ES-module Web Worker (sku-catalog.worker.ts) generates up to 50 000 SKUs and runs faceted filtering/sorting off the Main Thread (0 ms UI freeze). @tanstack/react-virtual mounts only ~14 visible DOM rows regardless of catalog size, while the live price/stock firehose pushes up to 10 000 events/s into a bounded RingTickBuffer that coalesces duplicate SKU updates once per requestAnimationFrame.',
        ru: 'Выделенный ES-module Web Worker (sku-catalog.worker.ts) генерирует до 50 000 SKU и выполняет фасетную фильтрацию/сортировку вне Main Thread (0 мс фриза UI). @tanstack/react-virtual монтирует лишь ~14 видимых DOM-строк независимо от размера каталога, а поток обновлений цен/остатков до 10 000 соб/с складывается в ограниченный RingTickBuffer и схлопывается по sku.id 1 раз за кадр requestAnimationFrame.',
        uk: 'Виділений ES-module Web Worker (sku-catalog.worker.ts) генерує до 50 000 SKU і виконує фасетну фільтрацію/сортування поза Main Thread (0 мс фризу UI). @tanstack/react-virtual монтує лише ~14 видимих DOM-рядків незалежно від розміру каталогу, а потік оновлень цін/залишків до 10 000 под/с складається в обмежений RingTickBuffer і зливається за sku.id 1 раз на кадр requestAnimationFrame.',
      },
      whatToTry: {
        en: '1) Switch catalog size to 50k SKU and type in Search or change Sort — notice Worker time stays ~10–30 ms with 0 ms Main Thread lock and only ~14 DOM nodes mounted. 2) Click "Start 5 000 ev/s Stream" in Optimized mode: FPS holds near 60 thanks to rAF coalescing. 3) Now switch to "Naive React (Direct DOM)" while the stream is running and watch Mounted DOM jump to 2 500 and Live FPS plummet.',
        ru: '1) Переключи каталог на 50k SKU, попечатай в поиске и поменяй сортировку — Worker отрабатывает за ~10–30 мс без единого фриза, а в DOM остаётся ~14 строк. 2) Нажми «Запустить поток 5 000 соб/с» в режиме Optimized: FPS держится около 60 благодаря коалесингу в rAF. 3) Не выключая поток, переключись в «Naive React (Прямой DOM)» и посмотри, как число DOM-строк подскакивает до 2 500, а живой FPS резко падает.',
        uk: '1) Перемкни каталог на 50k SKU, попечатай у пошуку та зміни сортування — Worker відпрацьовує за ~10–30 мс без фризів, а в DOM лишається ~14 рядків. 2) Натисни «Запустити потік 5 000 под/с» у режимі Optimized: FPS тримається біля 60 завдяки коалесингу в rAF. 3) Не вимикаючи потік, перемкнися в «Naive React (Прямий DOM)» і подивися, як DOM-рядки підскакують до 2 500, а живий FPS падає.',
      },
      scopeBoundaries: {
        en: '100% browser-side simulation (0 network traffic, 0 backend load) — designed to prove high-load storefront engineering patterns (50k DAU / 10k+ SKU) without burning cloud quotas. Naive mode caps DOM at 2 500 rows as a safety fuse so your browser tab stays responsive enough to switch back.',
        ru: '100% браузерная симуляция (0 сетевого трафика, 0 нагрузки на бэкенд) — показывает паттерны высоконагруженных витрин (50k DAU / 10k+ SKU) без расхода облачных квот. В режиме Naive стоит предохранитель на 2 500 DOM-строк, чтобы вкладка браузера оставалась живой и позволяла переключиться обратно.',
        uk: '100% браузерна симуляція (0 мережевого трафіку, 0 навантаження на бекенд) — демонструє патерни високонавантажених вітрин (50k DAU / 10k+ SKU) без витрат хмарних квот. У режимі Naive стоїть запобіжник на 2 500 DOM-рядків, щоб вкладка браузера залишалася живою й дозволяла перемкнутися назад.',
      },
      keyTakeaway: {
        en: 'Three pillars keep data-heavy UIs at 60 FPS: (1) offload generation/filtering/sorting to a Web Worker, (2) virtualize the viewport so DOM size is O(viewport) instead of O(N), and (3) decouple incoming stream rate from render rate via a Ring Buffer flushed on requestAnimationFrame.',
        ru: 'Три кита 60 FPS в тяжёлых интерфейсах: (1) выноси генерацию, фильтрацию и сортировку в Web Worker, (2) виртуализируй список, чтобы размер DOM был O(viewport), а не O(N), и (3) отвязывай частоту входящего потока от частоты рендера через Ring Buffer + сброс в requestAnimationFrame.',
        uk: 'Три кити 60 FPS у важких інтерфейсах: (1) винось генерацію, фільтрацію та сортування у Web Worker, (2) віртуалізуй список, щоб розмір DOM був O(viewport), а не O(N), і (3) відв’язуй частоту вхідного потоку від частоти рендеру через Ring Buffer + скидання в requestAnimationFrame.',
      },
    },
  },
  {
    slug: 'rwa-onchain-explorer',
    tier: 'live-backend',
    wave: 2,
    status: 'live',
    title: {
      en: 'D3.js Live Financial & Read-Only RWA Analytics',
      ru: 'D3.js Финансовая и Read-Only RWA аналитика',
      uk: 'D3.js Фінансова та Read-Only RWA аналітика',
    },
    summary: {
      en: 'Strictly read-only RWA TVL/yield explorer (Ondo, BlackRock BUIDL, Centrifuge) backed by NestJS 60s Redis cache + Circuit Breaker, interactive D3.js zoom/brush chart, and EIP-4361 (SIWE) spec validator.',
      ru: 'Строго Read-Only аналитика RWA-протоколов (Ondo, BlackRock BUIDL, Centrifuge) с 60s кэшем в Redis и Circuit Breaker на NestJS, интерактивным D3.js графиком с zoom/brush и валидатором EIP-4361 (SIWE).',
      uk: 'Суворо Read-Only аналітика RWA-протоколів (Ondo, BlackRock BUIDL, Centrifuge) із 60s кешем у Redis і Circuit Breaker на NestJS, інтерактивним D3.js графіком із zoom/brush та валідатором EIP-4361 (SIWE).',
    },
    techStack: ['D3.js v7', 'NestJS 12', 'Redis 60s Cache', 'Circuit Breaker', 'EIP-4361'],
    relatedArticlePaths: [],
    backendCapabilities: ['redisCache'],
    guide: {
      howItWorks: {
        en: 'NestJS fetches public read-only RWA protocol TVL series from DeFiLlama with a 2.5s timeout, caches snapshots in Upstash Redis for 60 seconds, and guards upstream calls with a 3-state Circuit Breaker (CLOSED -> OPEN 60s -> HALF_OPEN). On the frontend, D3.js renders an adaptive SVG focus chart with bisector crosshair and a linked d3.brushX() context timeline.',
        ru: 'NestJS запрашивает публичные read-only TVL-данные RWA-протоколов у DeFiLlama с таймаутом 2.5с, кэширует снимок в Upstash Redis на 60 секунд и защищает внешний вызов 3-состоячным Circuit Breaker (CLOSED -> OPEN 60s -> HALF_OPEN). На фронтенде D3.js рендерит адаптивный SVG-график с crosshair-бисектором и связанным d3.brushX() таймлайном.',
        uk: 'NestJS запитує публічні read-only TVL-дані RWA-протоколів у DeFiLlama з таймаутом 2.5с, кешує знімок в Upstash Redis на 60 секунд і захищає зовнішній виклик 3-станним Circuit Breaker (CLOSED -> OPEN 60s -> HALF_OPEN). На фронтенді D3.js рендерить адаптивний SVG-графік із crosshair-бісектором і пов’язаним d3.brushX() таймлайном.',
      },
      whatToTry: {
        en: '1) Switch protocols (Ondo, BlackRock BUIDL, Centrifuge) and ranges (30d/90d/180d), then hit Refresh within 60s to see source switch to "redis-cache". 2) Drag across the bottom Brush mini-chart to zoom into any time window and hover the main chart for exact TVL & APY readings. 3) Test the EIP-4361 SIWE validator with both valid and expired payloads.',
        ru: '1) Переключай протоколы (Ondo, BlackRock BUIDL, Centrifuge) и диапазоны (30d/90d/180d), а затем нажми «Обновить» в течение 60с — увидишь переключение источника на «redis-cache». 2) Выдели мышкой интервал на нижнем Brush-графике для зума и наведи курсор на основной график. 3) Проверь валидатор EIP-4361 (SIWE) на валидном и просроченном сообщении.',
        uk: '1) Перемикай протоколи (Ondo, BlackRock BUIDL, Centrifuge) і діапазони (30d/90d/180d), а потім натисни «Оновити» протягом 60с — побачиш перехід джерела на «redis-cache». 2) Виділи мишкою інтервал на нижньому Brush-графіку для зуму й наведи курсор на основний графік. 3) Перевір валідатор EIP-4361 (SIWE) на валідному та простроченому повідомленні.',
      },
      scopeBoundaries: {
        en: '100% Read-Only by design: zero private keys, zero wallet connections, zero signed transactions, and zero funds custody. If the public DeFiLlama API is unreachable or the Circuit Breaker trips OPEN, NestJS returns a deterministic synthetic fallback immediately (< 1 ms) so the D3 chart never breaks.',
        ru: '100% Read-Only по архитектуре: никаких приватных ключей, подключения кошельков, подписи транзакций и хранения средств. Если публичный API DeFiLlama недоступен или сработал Circuit Breaker (OPEN), NestJS мгновенно (< 1 мс) отдаёт детерминированный synthetic fallback, чтобы график D3 не ломался.',
        uk: '100% Read-Only за архітектурою: жодних приватних ключів, підключення гаманців, підпису транзакцій чи зберігання коштів. Якщо публічний API DeFiLlama недоступний або спрацював Circuit Breaker (OPEN), NestJS миттєво (< 1 мс) віддає детермінований synthetic fallback, щоб графік D3 не ламався.',
      },
      keyTakeaway: {
        en: 'Never call third-party financial or on-chain feeds directly from the browser or uncached API handlers: proxy them server-side behind a short Redis TTL, strict timeouts, and a Circuit Breaker so upstream outages never cascade into your UI.',
        ru: 'Никогда не дёргай сторонние финансовые/on-chain API напрямую с клиента или без кэша: проксируй их через бэкенд с коротким Redis TTL, жёстким таймаутом и Circuit Breaker, чтобы сбои внешних провайдеров не клали твой интерфейс.',
        uk: 'Ніколи не викликай сторонні фінансові/on-chain API напряму з клієнта або без кешу: проксіюй їх через бекенд із коротким Redis TTL, жорстким таймаутом і Circuit Breaker, щоб збої зовнішніх провайдерів не ламали інтерфейс.',
      },
    },
  },
] as const

const SAFE_ARTICLE_ROUTE_PATH_REGEX = /^[a-z0-9-]+(?:\/[a-z0-9-]+)+$/

export function getAllLabs(): readonly LabDefinition[] {
  return LAB_REGISTRY
}

export function getLabBySlug(slug: string): LabDefinition | undefined {
  return LAB_REGISTRY.find((lab) => lab.slug === slug)
}

export function getLabsForArticle(articleRoutePath: string): readonly LabDefinition[] {
  const normalized = articleRoutePath.replace(/^\/+|\/+$/g, '')
  if (!normalized) {
    return []
  }
  return LAB_REGISTRY.filter((lab) => lab.relatedArticlePaths.includes(normalized))
}

/**
 * Validates the `?from=<routePath>` query param passed from Knowledge Base articles to `/lab/[slug]`.
 * Prevents open redirects, path traversal (`..`), and arbitrary strings.
 */
export function normalizeLabBackArticlePath(rawFrom: string | string[] | undefined): string | null {
  const candidate = Array.isArray(rawFrom) ? rawFrom[0] : rawFrom
  if (!candidate) {
    return null
  }
  const normalized = candidate.trim().replace(/^\/+|\/+$/g, '')
  return SAFE_ARTICLE_ROUTE_PATH_REGEX.test(normalized) ? normalized : null
}

export function pickLabCopy(copy: LocalizedLabCopy, locale: SupportedLocale): string {
  return copy[locale] ?? copy.en
}
