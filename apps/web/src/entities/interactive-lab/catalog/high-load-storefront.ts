import type { LabDefinition } from '../lab-types'

export const HIGH_LOAD_STOREFRONT_LAB: LabDefinition = {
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
}
