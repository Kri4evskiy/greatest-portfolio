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
    en: 'Strictly read-only live RWA & crypto pairs (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) via NestJS 60s Redis cache + Circuit Breaker, with D3.js Volume Histogram, SMA-7/20 overlay, and Brush zoom.',
    ru: 'Строго Read-Only живые пары RWA и крипто (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) через NestJS 60s Redis кэш + Circuit Breaker с D3.js гистограммой объёмов, SMA-7/20 и Brush-зумом.',
    uk: 'Суворо Read-Only живі пари RWA та крипто (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) через NestJS 60s Redis кеш + Circuit Breaker із D3.js гістограмою обсягів, SMA-7/20 та Brush-зумом.',
  },
  techStack: ['D3.js v7', 'NestJS 12', 'Redis 60s Cache', 'Circuit Breaker', 'SMA / Volume'],
  relatedArticlePaths: [],
  backendCapabilities: ['redisCache'],
  guide: {
    howItWorks: {
      en: 'NestJS fetches lightweight (~3 KB) public read-only daily klines from Binance Vision public market API (PAXG/USDT Tokenized Gold RWA, ONDO/USDT, ETH/USDT, BTC/USDT), caches snapshots in Upstash Redis for 60s, and guards upstream calls with a 3-state Circuit Breaker (CLOSED -> OPEN 60s -> HALF_OPEN). On the frontend, tree-shaken D3.js modules render a multi-layer SVG chart: Price Area/Line, Volume Bar Histogram on a secondary Y scale, O(N) SMA-7/20 overlay, bisector crosshair, and linked brushX() timeline.',
      ru: 'NestJS запрашивает лёгкие (~3 КБ) публичные read-only дневные свечи у Binance Vision API (PAXG/USDT токенизированное золото RWA, ONDO/USDT, ETH/USDT, BTC/USDT), кэширует снимок в Upstash Redis на 60 секунд и защищает вызов 3-состоячным Circuit Breaker (CLOSED -> OPEN 60s -> HALF_OPEN). На фронтенде точечные модули D3.js рендерят многослойный SVG-график: цену, гистограмму объёмов на второй оси Y, скользящую среднюю SMA-7/20, crosshair-бисектор и связанный brushX() таймлайн.',
      uk: 'NestJS запитує легкі (~3 КБ) публічні read-only денні свічки у Binance Vision API (PAXG/USDT токенізоване золото RWA, ONDO/USDT, ETH/USDT, BTC/USDT), кешує знімок в Upstash Redis на 60 секунд і захищає виклик 3-станним Circuit Breaker (CLOSED -> OPEN 60s -> HALF_OPEN). На фронтенді точкові модулі D3.js рендерять багатошаровий SVG-графік: ціну, гістограму обсягів на другій осі Y, ковзну середню SMA-7/20, crosshair-бісектор і пов’язаний brushX() таймлайн.',
    },
    whatToTry: {
      en: '1) Switch pairs (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) and click "Refresh" within 60s to see "redis-cache" (~2 ms), then click "Force Live" to bypass Redis and hit live market data ("binance-live"). 2) Toggle SMA-7 / SMA-20 and drag across the bottom Brush timeline to zoom into any window while inspecting exact Price, SMA, and 24h Volume on hover.',
      ru: '1) Переключай пары (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) и нажми «Обновить» в течение 60с — увидишь «redis-cache» (~2 мс), затем нажми «Force Live», чтобы обойти кэш и получить живой рынок («binance-live»). 2) Переключай SMA-7 / SMA-20 и выделяй область на нижнем Brush-графике для зума с точными ценой, SMA и объёмом при наведении.',
      uk: '1) Перемикай пари (PAXG/USDT, ONDO/USDT, ETH/USDT, BTC/USDT) і натисни «Оновити» протягом 60с — побачиш «redis-cache» (~2 мс), потім натисни «Force Live», щоб обійти кеш і отримати живий ринок («binance-live»). 2) Перемикай SMA-7 / SMA-20 і виділяй область на нижньому Brush-графіку для зуму з точними ціною, SMA та обсягом при наведенні.',
    },
    scopeBoundaries: {
      en: '100% Read-Only market data: zero API keys, zero wallet connections, zero private keys, and zero transactions. If the external market endpoint is unreachable or the Circuit Breaker trips OPEN, NestJS falls back immediately (< 1 ms) to a clearly labeled "synthetic-fallback" series.',
      ru: '100% Read-Only рыночные данные: 0 API-ключей, 0 подключений кошельков, 0 приватных ключей и 0 транзакций. Если внешний рыночный API недоступен или сработал Circuit Breaker (OPEN), NestJS мгновенно (< 1 мс) отдаёт честно помеченный «synthetic-fallback».',
      uk: '100% Read-Only ринкові дані: 0 API-ключів, 0 підключень гаманців, 0 приватних ключів і 0 транзакцій. Якщо зовнішній ринковий API недоступний або спрацював Circuit Breaker (OPEN), NestJS миттєво (< 1 мс) віддає чесно позначений «synthetic-fallback».',
    },
    keyTakeaway: {
      en: 'Always proxy public financial feeds through a server-side cache (60s Redis TTL) + strict timeout + Circuit Breaker, and compose D3 charts from tree-shaken modules with separate Y scales for price vs volume.',
      ru: 'Всегда проксируй финансовые фиды через серверный кэш (60s Redis TTL) + жёсткий таймаут + Circuit Breaker, а D3-графики собирай из точечных модулей с раздельными осями Y для цены и объёма.',
      uk: 'Завжди проксіюй фінансові фіди через серверний кеш (60s Redis TTL) + жорсткий таймаут + Circuit Breaker, а D3-графіки збирай із точкових модулів із роздільними осями Y для ціни та обсягу.',
    },
  },
}
