import type { LabDefinition } from '../lab-types'

export const REACT_COMPILER_LAB: LabDefinition = {
  slug: 'react-compiler',
  tier: 'client-island',
  wave: 2,
  status: 'live',
  title: {
    en: 'React 19 Compiler & Render Tree Lab',
    ru: 'React 19 Compiler и дерево рендеров',
    uk: 'React 19 Compiler і дерево рендерів',
  },
  summary: {
    en: 'Interactive render-tree visualizer comparing React 19 auto-memoization, legacy cascading re-renders, targeted "use no memo" opt-out directives, and scoped TanStack Query invalidation.',
    ru: 'Интерактивный визуализатор дерева рендеров: авто-мемоизация React 19 Compiler против каскадных ре-рендеров без useMemo, директива "use no memo" и точечная инвалидация TanStack Query.',
    uk: 'Інтерактивний візуалізатор дерева рендерів: авто-мемоїзація React 19 Compiler проти каскадних ре-рендерів без useMemo, директива "use no memo" та точкова інвалідація TanStack Query.',
  },
  techStack: ['React 19 Compiler', 'Auto-Memoization', '"use no memo"', 'TanStack Query'],
  relatedArticlePaths: [
    'react/compiler/auto-memoization-rules',
    'react/compiler/debugging-opt-out-directives',
    'this-project/frontend-architecture/react-compiler-config-boundaries',
  ],
  guide: {
    howItWorks: {
      en: 'Models a realistic 6-node React component tree receiving inline objects (config={{ theme }}) and inline callbacks (onIncrement={() => ...}). In React 19 Compiler mode, build-time memoization caches unchanged subtrees automatically. In Legacy mode, every root state change breaks referential equality and cascades through all children. In Opt-Out mode, adding "use no memo" to <MetricsChart /> selectively disables auto-memoization for that node alone.',
      ru: 'Моделирует реальное дерево из 6 React-компонентов с inline-объектами (config={{ theme }}) и inline-колбэками (onIncrement={() => ...}). В режиме React 19 Compiler компилятор автоматически кэширует неизменившиеся поддеревья. В режиме Legacy любое обновление стейта в корне ломает ссылочное равенство и каскадно перерисовывает всех детей. В режиме Opt-Out директива "use no memo" на <MetricsChart /> точечно отключает мемоизацию только этого узла.',
      uk: 'Моделює реальне дерево із 6 React-компонентів із inline-об’єктами (config={{ theme }}) та inline-колбеками (onIncrement={() => ...}). У режимі React 19 Compiler компілятор автоматично кешує незмінені піддерева. У режимі Legacy кожне оновлення стану в корені ламає посилальну рівність і каскадно перемальовує всіх дітей. У режимі Opt-Out директива "use no memo" на <MetricsChart /> точково вимикає мемоїзацію лише цього вузла.',
    },
    whatToTry: {
      en: '1) Click "Increment Counter" in React 19 Compiler mode — only <AppShell /> and <HeaderToolbar /> re-render while heavy <MetricsChart /> (~8.5ms) is skipped. 2) Switch to "Legacy (No Memo)" and click the same button — all 6 nodes cascade (~18ms). 3) Switch to \'"use no memo"\' and notice only <MetricsChart /> opts out. 4) Click "Invalidate Query" to see TanStack Query scope updates strictly to <ActivityFeed /> + <FeedItem />.',
      ru: '1) Нажми «Счётчик» в режиме React 19 Compiler — перерисуются только <AppShell /> и <HeaderToolbar />, а тяжёлый <MetricsChart /> (~8.5мс) будет пропущен. 2) Переключись на «Legacy (Без Memo)» и нажми ту же кнопку — каскад заденет все 6 узлов (~18мс). 3) В режиме «"use no memo"» увидишь точечный opt-out одного <MetricsChart />. 4) Кликни «Инвалидировать Query», чтобы увидеть локальное обновление только <ActivityFeed /> + <FeedItem />.',
      uk: '1) Натисни «Лічильник» у режимі React 19 Compiler — перемалюються лише <AppShell /> та <HeaderToolbar />, а важкий <MetricsChart /> (~8.5мс) буде пропущено. 2) Перемкнися на «Legacy (Без Memo)» і натисни ту саму кнопку — каскад зачепить усі 6 вузлів (~18мс). 3) У режимі «"use no memo"» побачиш точковий opt-out одного <MetricsChart />. 4) Клікни «Інвалідувати Query», щоб побачити локальне оновлення лише <ActivityFeed /> + <FeedItem />.',
    },
    scopeBoundaries: {
      en: 'Pure deterministic client-side render-tree simulator (0 backend calls). Timings (~8.5ms for <MetricsChart />) represent typical heavy SVG/canvas render budgets to quantify how much main-thread work auto-memoization saves per commit.',
      ru: 'Чисто клиентский детерминированный симулятор дерева рендеров (0 запросов к бэкенду). Тайминги (~8.5мс для <MetricsChart />) отражают типичный бюджет тяжёлого SVG/canvas-рендера, чтобы наглядно показать экономию Main Thread на каждый коммит.',
      uk: 'Суто клієнтський детермінований симулятор дерева рендерів (0 запитів до бекенду). Таймінги (~8.5мс для <MetricsChart />) відображають типовий бюджет важкого SVG/canvas-рендеру, щоб наочно показати економію Main Thread на кожен коміт.',
    },
    keyTakeaway: {
      en: 'Write idiomatic React following the Rules of React (pure render, immutable props) and let React 19 Compiler eliminate manual useMemo/useCallback boilerplate. Reserve "use no memo" strictly as a temporary debugging escape hatch for non-compliant third-party integrations.',
      ru: 'Пиши идиоматичный React по Rules of React (чистый рендер, иммутабельные пропсы) и отдавай мемоизацию React 19 Compiler вместо ручного useMemo/useCallback. Используй "use no memo" строго как временный escape-hatch для несовместимых сторонних библиотек.',
      uk: 'Пиши ідіоматичний React за Rules of React (чистий рендер, імутабельні пропси) і віддавай мемоїзацію React 19 Compiler замість ручного useMemo/useCallback. Використовуй "use no memo" суворо як тимчасовий escape-hatch для несумісних сторонніх бібліотек.',
    },
  },
}
