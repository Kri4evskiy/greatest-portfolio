# 🧪 Engineering Lab (`/[locale]/lab/*`) — Local AI Playbook

Компактный чеклист инвариантов для добавления и поддержки интерактивных стендов без раздувания бандла и дрейфа архитектуры.

## 🗺️ Точки входа

| Что менять                                                 | Где лежит                                                                                                      |
| :--------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| Описание, `tier`, `relatedArticlePaths`, 4-блочный `guide` | `apps/web/src/entities/interactive-lab/catalog/<slug>.ts` ➔ регистрация в `lab-registry.ts`                    |
| Lazy-подключение клиентского стенда (`ssr: false`)         | `apps/web/src/features/interactive-labs/ui/lab-workspace-loader.tsx`                                           |
| UI-компоненты и чистые движки/воркеры                      | `apps/web/src/features/interactive-labs/{ui/<slug>/*,lib/*}`                                                   |
| Переводы (EN / RU / UK)                                    | `apps/web/messages/{en,ru,uk}/lab.json` (namespace `EngineeringLab`)                                           |
| Shared Zod-схемы (`live-backend`)                          | `packages/shared-schemas/src/lab/<domain>-lab.schema.ts` ➔ `lab/index.ts` (пересобрать `@repo/shared-schemas`) |
| NestJS API (`live-backend`)                                | `apps/api/src/modules/lab/*` + ключи в `apps/api/src/redis/redis-keys.ts`                                      |

## ✅ Обязательные правила (6 инвариантов)

1. **Изоляция бандла и RSC:** каждый стенд подключается строго через `next/dynamic(..., { ssr: false })` в `lab-workspace-loader.tsx` (`0 KB` в `/knowledge-base`). **Никаких barrel `index.ts`** в `entities/interactive-lab/` и `features/interactive-labs/`.
2. **Обязательный Zero-JS гайд:** каждая запись в `catalog/<slug>.ts` обязана заполнять `guide` (`howItWorks`, `whatToTry`, `scopeBoundaries`, `keyTakeaway` на `en`/`ru`/`uk`) — он автоматически рендерится серверным `<LabGuideAccordion />` без клиентского JS.
3. **Честные связи `KB ↔ Lab`:** добавляй в `relatedArticlePaths` **только** действительно профильные статьи; если статьи пока нет — оставляй `[]` (правый сайдбар скроется автоматически, отдавая канвасу 100% ширины). Не выводи внутренние метки вроде `Wave 1/2` в UI.
4. **Декомпозиция и `@repo/ui`:** не держи весь стенд в одном 500-строчном файле — выделяй независимые секции/графики в `ui/<slug>/*`, а чистую логику в `lib/*` (100% тестируемо в Vitest). Используй только примитивы `@repo/ui` (`Button`, `Select`, `SearchInput`, `ToggleGroup`, `Badge`) и семантические токены (`success`/`warning`/`destructive`/`brand-accent`), без нативных `<select>`/`<input>` и палитровых `emerald-*`/`amber-*`.
5. **Безопасность и Free-Tier (`live-backend`):** все `/lab*` роуты защищены Edge Auth (`proxy.ts`) и исключены из `sitemap.ts`; эндпоинты в `apps/api/src/modules/lab/` обязаны иметь `@UseGuards(JwtRolesGuard)`, `@Roles(ROLES.USER, ROLES.ADMIN)`, `@Throttle`, `Cache-Control: no-store`, а внешние фиды — 60s Redis Cache-Aside + таймаут + Circuit Breaker + graceful fallback.
6. **Проверка после правок:** прогоняй `lab-registry.test.ts` (валидность `relatedArticlePaths` во всех 3 локалях), `messages-parity.test.ts` (паритет `en === ru === uk`), unit-тесты движка/сервиса и синхронизируй дерево файлов в `apps/web/README.md` и `.agents/frontend/architecture-fsd-modular.md`.
