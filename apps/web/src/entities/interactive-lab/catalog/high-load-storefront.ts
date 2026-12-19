import type { LabDefinition } from '../lab-types'

export const HIGH_LOAD_STOREFRONT_LAB: LabDefinition = {
  slug: 'high-load-storefront',
  tier: 'live-backend',
  wave: 2,
  status: 'live',
  title: {
    en: 'High-Load 10 000+ SKU Terminal & Single-Flight Backend Probe',
    ru: 'High-Load терминал 10 000+ SKU и Single-Flight бэкенд-зонд',
    uk: 'High-Load термінал 10 000+ SKU та Single-Flight бекенд-зонд',
  },
  summary: {
    en: 'Full-stack high-load demo: client-side Web Worker + Transferable Int32Array + @tanstack/react-virtual + useSyncExternalStore, paired with a Free-Tier-safe NestJS Single-Flight Cache Stampede probe.',
    ru: 'Full-stack high-load демо: клиентский Web Worker + Transferable Int32Array + @tanstack/react-virtual + useSyncExternalStore и безопасный для Free-Tier NestJS Single-Flight зонд против Cache Stampede.',
    uk: 'Full-stack high-load демо: клієнтський Web Worker + Transferable Int32Array + @tanstack/react-virtual + useSyncExternalStore і безпечний для Free-Tier NestJS Single-Flight зонд проти Cache Stampede.',
  },
  techStack: ['Web Worker', 'Transferable Int32Array', '@tanstack/react-virtual', 'Single-Flight', 'NestJS 12'],
  relatedArticlePaths: [
    'technologies/high-load-storefront/high-load-storefront-architecture-guide',
    'architecture-devops/caching/caching-strategies-and-redis-patterns',
  ],
  backendCapabilities: ['redisCache', 'rateLimiter'],
  guide: {
    howItWorks: {
      en: 'Client half: an ES-module Web Worker (sku-catalog.worker.ts) generates up to 50 000 SKUs, runs faceted filtering/sorting, and emits live ticks off the Main Thread via zero-copy Transferable Int32Array buffers. @tanstack/react-virtual mounts ~20–27 DOM rows subscribed individually via useSyncExternalStore to an immutable external StorefrontCatalogStore. Backend half: 1 throttled POST to /api/lab/storefront/stampede-probe runs two concurrent arms inside NestJS against a simulated pg.Pool(max=5) semaphore — Naive Cache Stampede vs Single-Flight Promise coalescing — and writes at most 1 snapshot to Redis.',
      ru: 'Клиентская половина: ES-module Web Worker (sku-catalog.worker.ts) генерирует до 50 000 SKU, фильтрует/сортирует и шлёт тики вне Main Thread через zero-copy Transferable Int32Array. @tanstack/react-virtual монтирует ~20–27 DOM-строк с по-строчной подпиской useSyncExternalStore на иммутабельный StorefrontCatalogStore. Бэкенд-половина: 1 защищённый POST на /api/lab/storefront/stampede-probe прогоняет в NestJS две ветки на симулированном пуле pg.Pool(max=5) — Naive Cache Stampede vs Single-Flight коалесинг Promise — и делает максимум 1 запись в Redis.',
      uk: 'Клієнтська половина: ES-module Web Worker (sku-catalog.worker.ts) генерує до 50 000 SKU, фільтрує/сортує та шле тіки поза Main Thread через zero-copy Transferable Int32Array. @tanstack/react-virtual монтує ~20–27 DOM-рядків із по-рядковою підпискою useSyncExternalStore на імутабельний StorefrontCatalogStore. Бекенд-половина: 1 захищений POST на /api/lab/storefront/stampede-probe проганяє в NestJS дві гілки на симульованому пулі pg.Pool(max=5) — Naive Cache Stampede vs Single-Flight коалесинг Promise — і робить максимум 1 запис у Redis.',
    },
    whatToTry: {
      en: '1) Switch catalog size to 50k SKU, type in Search and change Sort — observe Worker RTT and Long Tasks (>50ms) staying near 0 with ~20–27 DOM rows. 2) Start the 5 000 ev/s stream in Optimized mode, then switch to Naive React to watch Long Tasks climb and FPS drop. 3) Scroll to the Live Backend Cache Stampede section, select 50 concurrent requests, and click "Run Stampede Probe" — compare 50 DB hits (pool queuing) vs 1 coalesced Single-Flight hit.',
      ru: '1) Переключи каталог на 50k SKU, попечатай в поиске и смени сортировку — проверь RTT воркера и Long Tasks (>50 мс) около 0 при ~20–27 DOM-строках. 2) Запусти поток 5 000 соб/с в Optimized, затем переключись в Naive React — увидишь рост Long Tasks и просадку FPS. 3) Прокрути к секции Live Backend Cache Stampede, выбери 50 req и нажми «Запустить Stampede-зонд» — сравни 50 обращений к БД (очередь в пуле) против 1 коалесированного Single-Flight запроса.',
      uk: '1) Перемкни каталог на 50k SKU, попечатай у пошуку та зміни сортування — перевір RTT воркера та Long Tasks (>50 мс) біля 0 за ~20–27 DOM-рядків. 2) Запусти потік 5 000 под/с у Optimized, потім перемкнися в Naive React — побачиш ріст Long Tasks і просідання FPS. 3) Прокрути до секції Live Backend Cache Stampede, обери 50 req і натисни «Запустити Stampede-зонд» — порівняй 50 звернень до БД (черга в пулі) проти 1 коалесованого Single-Flight запиту.',
    },
    scopeBoundaries: {
      en: 'The SKU terminal is 100% browser-side (0 network traffic). The Single-Flight Stampede probe hits live NestJS behind JwtRolesGuard + @Throttle(4/30s) and writes at most 1 snapshot to Upstash Redis (or in-memory fallback locally) with 0 Neon SQL queries so $0/mo Free-Tier quotas stay completely safe. For live Cache MISS -> HIT -> HTTP 429 and Token Bucket batch benchmarks, open /lab/redis-playground.',
      ru: 'Терминал SKU на 100% браузерный (0 сетевого трафика). Single-Flight Stampede зонд реально обращается к NestJS за JwtRolesGuard + @Throttle(4/30s) и делает максимум 1 запись в Upstash Redis (или локальный in-memory fallback) без единого SQL-запроса в Neon — безопасно для $0/мес Free-Tier. Для живого Cache MISS -> HIT -> HTTP 429 и Token Bucket батч-бенчмарка открой /lab/redis-playground.',
      uk: 'Термінал SKU на 100% браузерний (0 мережевого трафіку). Single-Flight Stampede зонд реально звертається до NestJS за JwtRolesGuard + @Throttle(4/30s) і робить максимум 1 запис в Upstash Redis (або локальний in-memory fallback) без жодного SQL-запиту в Neon — безпечно для $0/міс Free-Tier. Для живого Cache MISS -> HIT -> HTTP 429 і Token Bucket батч-бенчмарка відкрий /lab/redis-playground.',
    },
    keyTakeaway: {
      en: 'High-load spans both ends of the wire: on the client, keep DOM O(viewport) with Workers, Transferable TypedArrays, and per-row subscriptions; on the server, prevent Cache Stampedes from exhausting your DB connection pool by coalescing concurrent misses with Single-Flight and Redis caching.',
      ru: 'High-load работает с обеих сторон сети: на клиенте держи DOM O(viewport) через Worker, Transferable TypedArray и по-строчные подписки; на сервере защищай пул соединений БД от Cache Stampede, схлопывая параллельные промахи кэша через Single-Flight и Redis.',
      uk: 'High-load працює з обох боків мережі: на клієнті тримай DOM O(viewport) через Worker, Transferable TypedArray та по-рядкові підписки; на сервері захищай пул з’єднань БД від Cache Stampede, зливаючи паралельні промахи кешу через Single-Flight та Redis.',
    },
  },
}
