import type { LabDefinition } from '../lab-types'

export const REDIS_PLAYGROUND_LAB: LabDefinition = {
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
    'technologies/high-load-storefront/high-load-storefront-architecture-guide',
  ],
  backendCapabilities: ['redisCache', 'rateLimiter'],
  guide: {
    howItWorks: {
      en: 'Calls live NestJS endpoints behind JwtRolesGuard and atomic Lua @Throttle. Part 1 sends 10 sequential probes to GET /api/lab/redis/probe (limit 6 req / 15s) returning real Cache MISS -> Cache HIT -> HTTP 429 with Server-Timing headers. Part 2 sends 1 POST to /api/lab/redis/batch-benchmark that processes up to 5 000 synthetic events through a server-side Token Bucket backpressure pipeline.',
      ru: 'Обращается к живым NestJS-эндпоинтам за JwtRolesGuard и атомарным Lua @Throttle. Часть 1 шлёт 10 последовательных запросов на GET /api/lab/redis/probe (лимит 6 req / 15s), показывая реальный Cache MISS -> Cache HIT -> HTTP 429 с заголовками Server-Timing. Часть 2 шлёт 1 POST на /api/lab/redis/batch-benchmark, прогоняя до 5 000 синтетических событий через серверный Token Bucket / Backpressure.',
      uk: 'Звертається до живих NestJS-ендпоінтів за JwtRolesGuard та атомарним Lua @Throttle. Частина 1 надсилає 10 послідовних запитів на GET /api/lab/redis/probe (ліміт 6 req / 15s), показуючи реальний Cache MISS -> Cache HIT -> HTTP 429 із заголовками Server-Timing. Частина 2 надсилає 1 POST на /api/lab/redis/batch-benchmark, проганяючи до 5 000 синтетичних подій через серверний Token Bucket / Backpressure.',
    },
    whatToTry: {
      en: '1) Click "Burst 10 requests" and compare latency between MISS (#1), HIT (#2–#6), and real 429 (#7–#10). 2) In Batch Benchmark, switch Events to 5 000 and lower Bucket cap to 500 — notice the live preview update, then click "Run Batch Benchmark" to observe real server throughput, p50/p95 chunk latency, and backpressure drop ratio.',
      ru: '1) Нажми «Burst 10 запросов» и сравни задержку между MISS (#1), HIT (#2–#6) и реальным 429 (#7–#10). 2) В Batch-бенчмарке выбери 5 000 событий и уменьши ёмкость bucket до 500 — увидишь живой прогноз, затем нажми «Запустить Batch-бенчмарк», чтобы измерить реальный events/sec, p50/p95 и процент отброшенных событий.',
      uk: '1) Натисни «Burst 10 запитів» і порівняй затримку між MISS (#1), HIT (#2–#6) та реальним 429 (#7–#10). 2) У Batch-бенчмарку обери 5 000 подій і зменш ємність bucket до 500 — побачиш живий прогноз, потім натисни «Запустити Batch-бенчмарк», щоб виміряти реальний events/sec, p50/p95 і частку відкинутих подій.',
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
}
