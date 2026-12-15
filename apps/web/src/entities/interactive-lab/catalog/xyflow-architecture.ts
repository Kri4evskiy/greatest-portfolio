import type { LabDefinition } from '../lab-types'

export const XYFLOW_ARCHITECTURE_LAB: LabDefinition = {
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
}
