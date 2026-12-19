# 🧪 Engineering Lab (`/[locale]/lab/*`) — Local AI Playbook

Компактный чеклист инвариантов для добавления и поддержки интерактивных стендов без раздувания бандла и дрейфа архитектуры.

## 🗺️ Точки входа

| Что менять                                                 | Где лежит                                                                                                      |
| :--------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| Описание, `tier`, `relatedArticlePaths`, 4-блочный `guide` | `apps/web/src/entities/interactive-lab/catalog/<slug>.ts` ➔ регистрация в `lab-registry.ts`                    |
| Lazy-подключение клиентского стенда (`ssr: false`)         | `apps/web/src/features/interactive-labs/lab-workspace-loader.tsx`                                              |
| UI, хуки, движки, воркеры и тесты конкретной лабы          | `apps/web/src/features/interactive-labs/<slug>/{ui,lib,queries,__tests__}/*`                                   |
| Переводы (EN / RU / UK)                                    | `apps/web/messages/{en,ru,uk}/lab.json` (namespace `EngineeringLab`)                                           |
| Shared Zod-схемы (`live-backend`)                          | `packages/shared-schemas/src/lab/<domain>-lab.schema.ts` ➔ `lab/index.ts` (пересобрать `@repo/shared-schemas`) |
| NestJS API (`live-backend`)                                | `apps/api/src/modules/lab/*` + ключи в `apps/api/src/redis/redis-keys.ts`                                      |

## 🧱 Структура Slice Group (1 папка = 1 `<slug>`)

`features/interactive-labs/` организован как **FSD Slice Group**: в корне лежит только этот плейбук и lazy-диспетчер, а каждый стенд изолирован в своей вертикальной папке со строгим совпадением имени по `<slug>` (1-в-1 с URL `/lab/<slug>` и `entities/interactive-lab/catalog/<slug>.ts`):

```text
apps/web/src/features/interactive-labs/
├── AGENTS.md                           # Этот плейбук
├── lab-workspace-loader.tsx            # Единый next/dynamic({ ssr: false }) роутер (без barrel index.ts)
└── <slug>/                             # high-load-storefront, redis-playground, rwa-onchain-explorer, react-compiler, xyflow-architecture
    ├── ui/                             # React-компоненты и локальные React-хуки стенда (<slug>-lab.tsx + подсекции)
    ├── lib/                            # (опционально) Чистый TS без React и Web Workers
    ├── queries/                        # (опционально) Хуки TanStack Query для live-backend стенда
    └── __tests__/                      # (опционально) Unit/интеграционные тесты этой конкретной лабы
```

Создавай подпапки `lib/`, `queries/`, `__tests__/` только когда они реально нужны (например, у `redis-playground/` пока только `ui/`).

## ✅ Обязательные правила (6 инвариантов)

1. **Изоляция бандла и RSC:** каждый стенд подключается строго через `next/dynamic(..., { ssr: false })` в `lab-workspace-loader.tsx` (`0 KB` в `/knowledge-base`). **Никаких barrel `index.ts`** в `entities/interactive-lab/`, `features/interactive-labs/` и подпапках `<slug>/`.
2. **Обязательный Zero-JS гайд:** каждая запись в `catalog/<slug>.ts` обязана заполнять `guide` (`howItWorks`, `whatToTry`, `scopeBoundaries`, `keyTakeaway` на `en`/`ru`/`uk`) — он автоматически рендерится серверным `<LabGuideAccordion />` без клиентского JS.
3. **Честные связи `KB ↔ Lab`:** добавляй в `relatedArticlePaths` **только** действительно профильные статьи; если статьи пока нет — оставляй `[]` (правый сайдбар скроется автоматически, отдавая канвасу 100% ширины). Не выводи внутренние метки вроде `Wave 1/2` в UI.
4. **Вертикальная декомпозиция и `@repo/ui`:** **запрещено** создавать общие плоские `ui/`, `lib/` или `__tests__/` в корне `features/interactive-labs/` для разных лаб — весь код стенда живёт внутри `<slug>/{ui,lib,queries,__tests__}`. Не держи весь стенд в одном 500-строчном файле: выделяй секции и локальные хуки в `<slug>/ui/*`, чистую логику и Web Workers в `<slug>/lib/*` (100% тестируемо в Vitest), `TanStack Query` хуки в `<slug>/queries/*`, а тесты в `<slug>/__tests__/*`. Используй только примитивы `@repo/ui` (`Button`, `Select`, `SearchInput`, `ToggleGroup`, `Badge`) и семантические токены (`success`/`warning`/`destructive`/`brand-accent`), без нативных `<select>`/`<input>` и палитровых `emerald-*`/`amber-*`.
5. **Безопасность и Free-Tier (`live-backend`):** все `/lab*` роуты защищены Edge Auth (`proxy.ts`) и исключены из `sitemap.ts`; эндпоинты в `apps/api/src/modules/lab/` обязаны иметь `@UseGuards(JwtRolesGuard)`, `@Roles(ROLES.USER, ROLES.ADMIN)`, `@Throttle`, `Cache-Control: no-store`, а внешние фиды — 60s Redis Cache-Aside + таймаут + Circuit Breaker + graceful fallback.
6. **Проверка после правок:** прогоняй `lab-registry.test.ts` (валидность `relatedArticlePaths` во всех 3 локалях), `messages-parity.test.ts` (паритет `en === ru === uk`), unit-тесты движка/сервиса и синхронизируй дерево файлов в `apps/web/README.md` и `.agents/frontend/architecture-fsd-modular.md`.
