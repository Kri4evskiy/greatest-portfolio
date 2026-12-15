import type { LabDefinition } from '../lab-types'

export const RWA_ONCHAIN_EXPLORER_LAB: LabDefinition = {
  slug: 'rwa-onchain-explorer',
  tier: 'live-backend',
  wave: 2,
  status: 'live',
  title: {
    en: 'D3.js Live Financial & Read-Only RWA Market Analytics',
    ru: 'D3.js Финансовая и Read-Only RWA рыночная аналитика',
    uk: 'D3.js Фінансова та Read-Only RWA ринкова аналітика',
  },
  summary: {
    en: 'Strictly read-only live RWA & crypto pairs (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) via NestJS 60s Redis cache + Circuit Breaker, interactive D3.js zoom/brush chart, and EIP-4361 (SIWE) spec validator.',
    ru: 'Строго Read-Only живые пары RWA и крипто (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) через NestJS 60s Redis кэш + Circuit Breaker, интерактивный D3.js график с zoom/brush и валидатор EIP-4361 (SIWE).',
    uk: 'Суворо Read-Only живі пари RWA та крипто (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) через NestJS 60s Redis кеш + Circuit Breaker, інтерактивний D3.js графік із zoom/brush і валідатор EIP-4361 (SIWE).',
  },
  techStack: ['D3.js v7', 'NestJS 12', 'Redis 60s Cache', 'Circuit Breaker', 'EIP-4361'],
  relatedArticlePaths: [],
  backendCapabilities: ['redisCache'],
  guide: {
    howItWorks: {
      en: 'NestJS fetches lightweight (~3 KB) public read-only daily klines from Binance public market API (PAXG/USDT Tokenized Gold RWA, ONDO/USDT Ondo Finance RWA, ETH/USDT, BTC/USDT), caches snapshots in Upstash Redis for 60s, and guards upstream calls with a 3-state Circuit Breaker (CLOSED -> OPEN 60s -> HALF_OPEN). On the frontend, tree-shaken D3.js modules render an adaptive SVG focus chart with bisector crosshair and a linked brushX() timeline.',
      ru: 'NestJS запрашивает лёгкие (~3 КБ) публичные read-only дневные свечи у Binance public market API (PAXG/USDT токенизированное золото RWA, ONDO/USDT Ondo Finance RWA, ETH/USDT, BTC/USDT), кэширует снимок в Upstash Redis на 60 секунд и защищает вызов 3-состоячным Circuit Breaker (CLOSED -> OPEN 60s -> HALF_OPEN). На фронтенде точечные модули D3.js рендерят адаптивный SVG-график с crosshair-бисектором и связанным brushX() таймлайном.',
      uk: 'NestJS запитує легкі (~3 КБ) публічні read-only денні свічки у Binance public market API (PAXG/USDT токенізоване золото RWA, ONDO/USDT Ondo Finance RWA, ETH/USDT, BTC/USDT), кешує знімок в Upstash Redis на 60 секунд і захищає виклик 3-станним Circuit Breaker (CLOSED -> OPEN 60s -> HALF_OPEN). На фронтенді точкові модулі D3.js рендерять адаптивний SVG-графік із crosshair-бісектором і пов’язаним brushX() таймлайном.',
    },
    whatToTry: {
      en: '1) Switch pairs (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) and ranges (30d/90d/180d) — the first request hits live market data ("binance-live"), while Refresh within 60s serves "redis-cache". 2) Drag across the bottom Brush timeline to zoom and hover the main chart for exact price & 24h volume. 3) Test EIP-4361 SIWE verification with Valid vs Expired samples.',
      ru: '1) Переключай пары (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) и диапазоны (30d/90d/180d) — первый запрос тянет живой рынок («binance-live»), а повторный Refresh в течение 60с отдаёт «redis-cache». 2) Выдели интервал на нижнем Brush-графике для зума и наведи курсор на основной график. 3) Проверь валидатор EIP-4361 (SIWE) на валидном и просроченном примере.',
      uk: '1) Перемикай пари (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) і діапазони (30d/90d/180d) — перший запит тягне живий ринок («binance-live»), а повторний Refresh протягом 60с віддає «redis-cache». 2) Виділи інтервал на нижньому Brush-графіку для зуму й наведи курсор на основний графік. 3) Перевір валідатор EIP-4361 (SIWE) на валідному та простроченому прикладі.',
    },
    scopeBoundaries: {
      en: '100% Read-Only by design: zero API keys, zero private keys, zero wallet connections, zero signed transactions. If the external market endpoint is unreachable or blocked in a region/network and the Circuit Breaker trips OPEN, NestJS falls back immediately (< 1 ms) to a clearly labeled "synthetic-fallback" series.',
      ru: '100% Read-Only по архитектуре: 0 API-ключей, 0 приватных ключей, 0 подключений кошельков и 0 транзакций. Если внешний рыночный API недоступен в сети/регионе или сработал Circuit Breaker (OPEN), NestJS мгновенно (< 1 мс) отдаёт честно помеченный «synthetic-fallback».',
      uk: '100% Read-Only за архітектурою: 0 API-ключів, 0 приватних ключів, 0 підключень гаманців і 0 транзакцій. Якщо зовнішній ринковий API недоступний у мережі/регіоні або спрацював Circuit Breaker (OPEN), NestJS миттєво (< 1 мс) віддає чесно позначений «synthetic-fallback».',
    },
    keyTakeaway: {
      en: 'Always proxy public financial feeds through a lightweight server-side cache (60s Redis TTL) + strict timeout + Circuit Breaker, and pick compact kline endpoints (~3 KB) instead of multi-megabyte protocol dumps.',
      ru: 'Всегда проксируй финансовые фиды через серверный кэш (60s Redis TTL) + жёсткий таймаут + Circuit Breaker, и выбирай компактные kline-эндпоинты (~3 КБ) вместо многомегабайтных дампов протоколов.',
      uk: 'Завжди проксіюй фінансові фіди через серверний кеш (60s Redis TTL) + жорсткий таймаут + Circuit Breaker, і обирай компактні kline-ендпоінти (~3 КБ) замість багатомегабайтних дампів протоколів.',
    },
  },
}
