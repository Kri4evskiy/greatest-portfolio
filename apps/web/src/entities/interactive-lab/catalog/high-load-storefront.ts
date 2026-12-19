import type { LabDefinition } from '../lab-types'

export const HIGH_LOAD_STOREFRONT_LAB: LabDefinition = {
  slug: 'high-load-storefront',
  tier: 'client-island',
  wave: 2,
  status: 'live',
  title: {
    en: 'High-Load 10 000+ SKU Terminal & 5 000 ev/s Stream',
    ru: 'High-Load терминал 10 000+ SKU и поток 5 000 соб/с',
    uk: 'High-Load термінал 10 000+ SKU та потік 5 000 под/с',
  },
  summary: {
    en: 'Client-side B2B / live inventory terminal: off-thread Web Worker with zero-copy Transferable Int32Array indices & ticks, @tanstack/react-virtual, per-row useSyncExternalStore, and honest Long Task / p95 telemetry.',
    ru: 'Клиентский B2B / live-терминал остатков: Web Worker с zero-copy Transferable Int32Array для индексов и тиков, @tanstack/react-virtual, по-строчный useSyncExternalStore и честная телеметрия Long Tasks / p95.',
    uk: 'Клієнтський B2B / live-термінал залишків: Web Worker із zero-copy Transferable Int32Array для індексів і тіків, @tanstack/react-virtual, по-рядковий useSyncExternalStore та чесна телеметрія Long Tasks / p95.',
  },
  techStack: ['Web Worker', 'Transferable Int32Array', '@tanstack/react-virtual', 'useSyncExternalStore'],
  relatedArticlePaths: [],
  guide: {
    howItWorks: {
      en: 'A dedicated ES-module Web Worker (sku-catalog.worker.ts) generates up to 50 000 SKUs, runs faceted filtering/sorting, and emits live price/stock ticks off the Main Thread — transferring only compact Int32Array buffers (zero-copy Transferable, no 50k object cloning) while keeping Worker state in sync with every tick in O(U). @tanstack/react-virtual mounts ~20–27 DOM rows (viewport + overscan), and each row subscribes via useSyncExternalStore to an immutable external StorefrontCatalogStore flushed once per requestAnimationFrame through a bounded RingTickBuffer.',
      ru: 'Выделенный ES-module Web Worker (sku-catalog.worker.ts) генерирует до 50 000 SKU, выполняет фасетную фильтрацию/сортировку и генерирует поток тиков вне Main Thread, передавая лишь компактные буферы Int32Array (zero-copy Transferable без клонирования 50k объектов) и поддерживая свой каталог синхронным за O(U). @tanstack/react-virtual монтирует ~20–27 DOM-строк (viewport + overscan), а каждая строка подписана через useSyncExternalStore на иммутабельный внешний StorefrontCatalogStore со сбросом раз за кадр requestAnimationFrame из ограниченного RingTickBuffer.',
      uk: 'Виділений ES-module Web Worker (sku-catalog.worker.ts) генерує до 50 000 SKU, виконує фасетну фільтрацію/сортування та генерує потік тіків поза Main Thread, передаючи лише компактні буфери Int32Array (zero-copy Transferable без клонування 50k об’єктів) та тримаючи власний каталог синхронним за O(U). @tanstack/react-virtual монтує ~20–27 DOM-рядків (viewport + overscan), а кожен рядок підписаний через useSyncExternalStore на імутабельний зовнішній StorefrontCatalogStore зі скиданням раз на кадр requestAnimationFrame з обмеженого RingTickBuffer.',
    },
    whatToTry: {
      en: '1) Switch catalog size to 50k SKU, type in Search and change Sort — observe Worker time, zero-copy RTT, and Long Tasks (>50ms) staying near 0 while only ~20–27 DOM rows are mounted. 2) Start the 5 000 ev/s stream in Optimized mode and watch FPS, p95 frame time, coalesced/s, and RingBuffer drops. 3) Switch to Naive React (Sync Main Thread + Direct DOM) with the stream active — watch mounted DOM jump to 2 500, Long Tasks climb, and FPS drop.',
      ru: '1) Переключи каталог на 50k SKU, попечатай в поиске и смени сортировку — посмотри на время Worker, zero-copy RTT и число Long Tasks (>50 мс), остающееся около 0 при ~20–27 смонтированных DOM-строках. 2) Запусти поток 5 000 соб/с в режиме Optimized и проверь FPS, p95 времени кадра, схлопнуто/с и drops буфера. 3) Переключись в Naive React (Sync Main Thread + Прямой DOM) при активном потоке — увидишь рост DOM до 2 500, рост Long Tasks и просадку FPS.',
      uk: '1) Перемкни каталог на 50k SKU, попечатай у пошуку та зміни сортування — перевір час Worker, zero-copy RTT і кількість Long Tasks (>50 мс), що лишається біля 0 за ~20–27 змонтованих DOM-рядків. 2) Запусти потік 5 000 под/с у режимі Optimized і подивися на FPS, p95 часу кадру, злито/с та drops буфера. 3) Перемкнися в Naive React (Sync Main Thread + Прямий DOM) під час потоку — DOM зросте до 2 500, Long Tasks підуть угору, а FPS впаде.',
    },
    scopeBoundaries: {
      en: '100% browser-side simulation (0 network traffic, $0 cloud quota impact) proving client-side high-load patterns typical of B2B merchandising consoles and live trading/inventory terminals. Real B2C storefronts never ship 50k SKUs to the browser — open the companion Redis & Backend Lab (/lab/redis-playground) for live NestJS + Upstash Redis Cache-Aside, atomic Lua HTTP 429 rate limiting, and Token Bucket batch backpressure.',
      ru: '100% браузерная симуляция (0 сетевого трафика, $0 расхода облачных квот), доказывающая клиентские паттерны B2B-консолей и live-терминалов остатков/котировок. В реальной B2C-витрине 50k SKU не скачивают в браузер — для живой бэкенд-половины открой парную лабу Redis & Backend (/lab/redis-playground) с NestJS + Upstash Redis Cache-Aside, Lua HTTP 429 и Token Bucket батч-бэкпрешером.',
      uk: '100% браузерна симуляція (0 мережевого трафіку, $0 витрат хмарних квот), що доводить клієнтські патерни B2B-консолей і live-терміналів залишків/котирувань. У реальній B2C-вітрині 50k SKU не завантажують у браузер — для живої бекенд-половини відкрий парну лабу Redis & Backend (/lab/redis-playground) із NestJS + Upstash Redis Cache-Aside, Lua HTTP 429 та Token Bucket батч-бекпрешером.',
    },
    keyTakeaway: {
      en: 'Four rules keep data-heavy UIs smooth: (1) offload generation, filtering, and stream ingestion to a Web Worker with Transferable TypedArrays, (2) virtualize the viewport so DOM size is O(viewport) (~20–27 rows), (3) isolate hot updates per row with useSyncExternalStore + O(U) RingBuffer coalescing on rAF, and (4) measure honesty with PerformanceObserver Long Tasks and p95 frame time.',
      ru: 'Четыре правила плавного high-load UI: (1) выноси генерацию, фильтрацию и приём потока в Web Worker с Transferable TypedArray, (2) виртуализируй список до O(viewport) (~20–27 строк), (3) изолируй горячие обновления на уровне строки через useSyncExternalStore + O(U) коалесинг RingBuffer в rAF и (4) измеряй честно через PerformanceObserver Long Tasks и p95 времени кадра.',
      uk: 'Чотири правила плавного high-load UI: (1) винось генерацію, фільтрацію та прийом потоку у Web Worker із Transferable TypedArray, (2) віртуалізуй список до O(viewport) (~20–27 рядків), (3) ізолюй гарячі оновлення на рівні рядка через useSyncExternalStore + O(U) коалесинг RingBuffer у rAF та (4) вимірюй чесно через PerformanceObserver Long Tasks і p95 часу кадру.',
    },
  },
}
