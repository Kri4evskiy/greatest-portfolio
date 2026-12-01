# ⚙️ CI/CD Pipeline (GitHub Actions + Turborepo)

Этот документ — единственный источник правды для работы с пайплайном непрерывной интеграции (`GitHub Actions`) в монорепозитории.

---

## 1. Структура файлов CI/CD

- **Workflows:**
  - `.github/workflows/ci.yml` — главный CI-конвейер (триггеры: `push` в `main`, `pull_request` в `main`, `workflow_dispatch`, права строго `permissions: contents: read`).
  - `.github/workflows/security-audit.yml` — еженедельный (`schedule: cron '0 6 * * 1'`) аудит прод-зависимостей `pnpm audit --prod --audit-level=high` и `docker compose config --quiet` (без установки `node_modules` и без перезапуска Playwright/build).
  - `.github/workflows/api-keep-alive.yml` — ручной `workflow_dispatch` (`permissions: {}`, без `checkout`) для мгновенного прогрева и проверки `GET /api/health` на Render Free (URL переопределяется через Repository Variable `API_HEALTH_URL`); регулярный keep-alive пинг каждые 10–14 мин вынесен во внешний `cron-job.org`, чтобы не засорять историю Actions.
- **Dependabot:** `.github/dependabot.yml` — еженедельные обновления для экосистем `npm` (с группировкой `minor`/`patch`) и `github-actions`.
- **Composite Action:** `.github/actions/setup-workspace/action.yml` — единый переиспользуемый шаг подготовки окружения (`pnpm` из `packageManager`, `Node.js 22`, кэш `pnpm store`, `pnpm install --frozen-lockfile`, опциональная кодогенерация `prepare-codegen`).
- **Граф задач и глобальные зависимости:** `turbo.json` (`globalDependencies: ["tsconfig.base.json", "pnpm-workspace.yaml"]`, `globalEnv: ["API_INTERNAL_URL", "NEXT_PUBLIC_SITE_URL"]`, задачи `build`, `build-storybook`, `typecheck`, `lint`, `test`, `test:coverage`, `test:e2e`).

> Папка `.github/` **не** входит в `.gitignore` и коммитится в Git — оттуда GitHub Actions автоматически считывает конфигурацию.

---

## 2. Граф задач (DAG), роли Jobs и почему выбрана модульная архитектура

```text
  [lint] (Biome 2.6, shallow) ─────────┐
                                       ├──▶ [build] (Turborepo + .turbo + .next/cache) ──▶ [e2e] (Playwright Chromium)
  [typecheck] (TS + Codegen) ──────────┤
                                       └──▶ [storybook] (@repo/ui via Turborepo)
  [unit-tests] (Vitest + Supertest) ──────▶ параллельно Stage 1 (рядом с lint / typecheck)
  [security] (Compose + pnpm audit) ──────▶ независимый supply-chain шлюз (без node_modules)
```

| Job          | Назначение                                                    | Зависимости (`needs`)        | `fetch-depth`            | Установка deps         | Ключевая логика (PR vs `main`)                                                                |
| :----------- | :------------------------------------------------------------ | :--------------------------- | :----------------------- | :--------------------- | :-------------------------------------------------------------------------------------------- |
| `lint`       | Форматирование, `noImportCycles` (`Biome 2.6`) + `actionlint` | —                            | `'1'`                    | Да                     | `pnpm run lint` + валидация `.github/workflows/*.yml` через `actionlint`                      |
| `security`   | `docker compose config -q` + `pnpm audit`                     | —                            | `'1'`                    | **Нет**                | Валидация Compose и `pnpm audit --prod --audit-level=high` по `pnpm-lock.yaml`                |
| `typecheck`  | Строгий `tsc --noEmit` (с кодогенерацией)                     | —                            | PR: `'0'`, `main`: `'1'` | Да + `prepare-codegen` | PR: `TURBO_SCM_BASE=...base.sha` + `--affected`; `main`: `pnpm run typecheck`                 |
| `unit-tests` | Unit/Integration (`Vitest`) + API HTTP E2E                    | —                            | PR: `'0'`, `main`: `'1'` | Да + `prepare-codegen` | PR: `turbo run test --affected` + `@repo/api test:e2e`; `main`: полный `pnpm run test`        |
| `build`      | Продакшен-сборка через `Turborepo`                            | `lint`, `typecheck`          | PR: `'0'`, `main`: `'1'` | Да                     | PR: `TURBO_SCM_BASE=...base.sha` + `--affected`; `main`: полный билд + `.turbo`/`.next/cache` |
| `storybook`  | Сборка витрины UI-кита `@repo/ui` (`Storybook 10`)            | `lint`, `typecheck`          | PR: `'0'`, `main`: `'1'` | Да                     | PR: `TURBO_SCM_BASE=...base.sha` + `--affected`; `main`: `turbo run build-storybook`          |
| `e2e`        | Браузерный E2E (`Playwright` Chromium + WebServer)            | `lint`, `typecheck`, `build` | `'1'`                    | Да + Playwright Cache  | Поднимает собранный контур `api` + `web` и прогоняет `pnpm --filter @repo/web test:e2e`       |

### Почему выбран Multi-Job DAG, а не один объединённый «быстрый» job

Слияние всех шагов в один монолитный job экономит ~15–30 секунд на повторной инициализации VM-раннера (`checkout` + `setup-workspace`), но **осознанно отклонено** в пользу многоджобного DAG:

1. **Чёткая изоляция сигналов (Fail-Fast DX):** В UI GitHub PR Checks сразу видно, _что_ именно упало — стиль (`Biome`), уязвимость (`pnpm audit`), типы (`tsc`), прод-сборка (`Next.js`/`NestJS`) или `Storybook` — без пролистывания единого лога на тысячи строк. Кроме того, `build` и `storybook` (`needs: [ lint, typecheck ]`) даже не стартуют при сломанных типах или линтере.
2. **Разделение прав и профилей окружения:** `security` вообще не устанавливает `node_modules` и довольствуется `fetch-depth: 1`; `lint` не тратит время на Prisma/Next кодогенерацию; и только графовые джобы (`typecheck`, `build`, `storybook`) на PR берут полную историю `fetch-depth: 0` для `--affected`.
3. **Независимые Required Status Checks для Branch Protection:** Каждый job становится самостоятельной обязательной проверкой при настройке правил защиты ветки `main`.
4. **Прямая совместимость с будущими `Vitest` и `Playwright`:** Завтрашние unit-тесты (`Vitest`) добавляются параллельно Stage 1 (`lint` / `typecheck`), а послезавтрашний E2E (`Playwright` со своим кэшем браузеров Chromium и сервисом БД) вешается на `needs: [ lint, typecheck, build ]`, не утяжеляя `lint`, `security` и `storybook`.

---

## 3. Ключевые инженерные решения (Enterprise / Fintech Grade)

### 3.1. `concurrency`: изоляция PR и нулевые потери на `main`

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.run_id }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
```

- **На `pull_request`:** группа строится по номеру PR (`CI-42`). Разные PR **никогда** не мешают друг другу, а новый коммит в том же PR отменяет устаревший прогон.
- **На `main`:** используется уникальный `github.run_id` и `cancel-in-progress: false`. GitHub Actions в одной concurrency-группе держит максимум **1 активный + 1 ожидающий** прогон, поэтому статичная группа `main` при 3+ быстрых мерджах выбросила бы промежуточный коммит из очереди. С `run_id` каждый коммит в `main` гарантированно проходит аудит-прогон.

### 3.2. Динамический `fetch-depth` и граф `Turborepo --affected`

- **Почему не `paths:`-фильтры GitHub Actions:** пропуск job через `paths:` вешает обязательные проверки Branch Protection в состоянии _Waiting_ и рискует не перепроверить `apps/api` / `apps/web` при правке общего пакета `packages/shared-schemas`.
- **Как работает `--affected` на PR (`fetch-depth: '0'` + `TURBO_SCM_BASE`):**
  - В GitHub Actions число `0` в выражении `cond && 0 || 1` считается `falsy`, поэтому обязательно передаются строки: `fetch-depth: ${{ github.event_name == 'pull_request' && '0' || '1' }}`.
  - На `pull_request` `actions/checkout` забирает только `refs/pull/<n>/merge` в detached `HEAD` (без локального `main` и `origin/main`). Поэтому в PR-команды `typecheck`, `build` и `storybook` явно передаётся базовый SHA целевой ветки: `TURBO_SCM_BASE="${{ github.event.pull_request.base.sha }}"`.
  - Изменение только в `apps/api/**` → проверяется и собирается **только `@repo/api`** (`web` и `storybook` пропускаются с кодом `0`).
  - Изменение в `packages/shared-schemas/**` → Turborepo автоматически перепроверяет `@repo/shared-schemas`, `@repo/api`, `@repo/telemetry-ms` и `@repo/web`.
  - Изменение в `packages/ui/**` → пересобираются `@repo/ui` (`build-storybook`) и `@repo/web`.
  - Изменение `tsconfig.base.json` или `pnpm-workspace.yaml` → `globalDependencies` в `turbo.json` помечает все пакеты затронутыми.

### 3.3. Подготовка кодогенерации перед `typecheck` (`prepare-codegen: 'true'`)

- В `turbo.json` задача `typecheck` имеет `"dependsOn": ["^typecheck"]`, а не `^build`, чтобы пакеты проверялись параллельно.
- На чистом раннере после `checkout` отсутствуют `packages/shared-schemas/dist/index.d.ts`, сгенерированный `@prisma/client` и `.next/types/*` (который импортирует `apps/web/next-env.d.ts` после `next typegen`).
- Поэтому job `typecheck` передаёт `prepare-codegen: 'true'` в `setup-workspace`:
  1. `pnpm --filter @repo/shared-schemas build`
  2. `pnpm --filter @repo/api prisma:generate`
  3. `pnpm --filter @repo/web exec next typegen`
- Для `build` отдельный `prepare-codegen` не нужен: задача `build` в `turbo.json` сама идёт по `"dependsOn": ["^build"]` (сначала собирает `@repo/shared-schemas`, затем `@repo/api` запускает `"prisma generate && tsc -p tsconfig.build.json"`, затем собирается `@repo/web`).

### 3.4. `pnpm 12`, `allowBuilds`, кэши и `security`

- Используются актуальные мажорные версии экшенов с нативным рантаймом Node 24 (`actions/checkout@v6`, `actions/setup-node@v6`, `actions/cache@v5`, `pnpm/action-setup@v5`).
- `pnpm/action-setup@v5` ставится **до** `actions/setup-node@v6` (`cache: pnpm`) и считывает версию из `"packageManager": "pnpm@12.21.0"` в корневом `package.json`.
- `pnpm install --frozen-lockfile` запускается **без** `--ignore-scripts`, чтобы срабатывал белый список `allowBuilds` из `pnpm-workspace.yaml`, а переменная `LEFTHOOK: 0` отключает установку git-хуков в CI.
- **Слои кэша и защита от Cache Poisoning:** в `build` кэшируются `.turbo` и `apps/web/.next/cache` через `actions/cache@v5`. Благодаря политике изоляции кэшей GitHub Actions, PR могут _читать_ кэш `main` через `restore-keys`, но **не могут** перезаписывать кэш базовой ветки. (`storybook` пока не восстанавливает `.turbo` ради простоты конфига; при росте UI-кита туда легко добавить аналогичный шаг или перейти на Turborepo Remote Caching через `TURBO_TOKEN` + `TURBO_TEAM`.)
- **Порядок шагов в `security`:** сначала офлайн-валидация `docker compose config --quiet`, затем `pnpm audit --prod --audit-level=high` (аудит прод-графа по `pnpm-lock.yaml` без `node_modules` с высоким соотношением сигнал/шум).
- При блокировке `security` новой уязвимостью нужно обновить пакет в `pnpm-lock.yaml`; только как временный документированный компромисс для ложных/недостижимых срабатываний используется блок `audit.ignore` в `pnpm-workspace.yaml` (или `pnpm audit --ignore <GHSA>`).

---

## 4. Тестовые джобы (`Vitest`, `Playwright`), hardening и будущий CD

- **`unit-tests` (`Vitest` + `Supertest`):** работает в Stage 1 (параллельно с `lint`, `security` и `typecheck`) с `uses: ./.github/actions/setup-workspace`, `prepare-codegen: "true"` (для `@repo/shared-schemas` и Prisma-клиента), `fetch-depth: ${{ github.event_name == 'pull_request' && '0' || '1' }}` (строкой `'0'`, так как число `0` в выражениях GitHub Actions считается falsy!), `turbo run test --affected` на PR (полный `pnpm run test` на `main`) и прогоном `pnpm --filter @repo/api test:e2e`.
- **`e2e` (`Playwright`):** работает в Stage 2 (`needs: [ lint, typecheck, build ]`), восстанавливает `.turbo` кэш сборки (`pnpm turbo build`), кэширует бинарник Chromium по точной версии `@playwright/test` из `pnpm-lock.yaml` (`~/.cache/ms-playwright`), устанавливает системные зависимости `--with-deps chromium`, прогоняет `pnpm --filter @repo/web test:e2e` (с `webServer` для `@repo/api` + `@repo/web` и `NODE_OPTIONS` без IPv6 Happy Eyeballs) и загружает HTML-отчёт/трейсы через `actions/upload-artifact@v7` только при `if: failure()`.
- **Реализованный и планируемый hardening CI:**
  1. **`persist-credentials: false` на всех `actions/checkout@v6`:** внедрено для дополнительной Defense-in-Depth изоляции токена `.git/config` поверх `permissions: contents: read`.
  2. **Регулярный скан CVE (`security-audit.yml` + `dependabot.yml`):** еженедельный крон `pnpm audit --prod --audit-level=high` и Dependabot (`npm` + `github-actions`) отслеживают новые уязвимости даже в недели без коммитов.
  3. **`actionlint` + `Biome noImportCycles` в `lint`:** проверка синтаксиса `.github/workflows/*.yml` и отсутствие циклических runtime-импортов по всему монорепозиторию.
  4. **Pinning экшенов по commit SHA (опционально):** жёсткая фиксация SHA-хэшей сторонних экшенов в паре с Dependabot для максимальной supply-chain неизменяемости.
- **CD (деплой сервисов):** выносить отдельными workflow per-service (`web` на Vercel с Remote Cache, `api` и `telemetry-ms` через `docker/*.Dockerfile` с `turbo prune`), чтобы правка фронтенда или статей `.mdx` не перезапускала сборку Docker-образов бэкенда.
