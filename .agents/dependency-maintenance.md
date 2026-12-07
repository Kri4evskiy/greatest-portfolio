# 🧹 Dependency Maintenance & Upstream Workarounds

Реестр временных патчей, `pnpm` security overrides и upstream-воркараундов, добавленных из-за ограничений сторонних пакетов.
Файл вынесен отдельно от `.agents/tech-debt-backlog.md`, чтобы не перегружать контекст продуктовых задач и проводить быструю плановую ревизию раз в **1–2 месяца**.

## 🔁 Протокол ежемесячной ревизии (Monthly AI Check Runbook)

Когда пользователь просит проверить этот файл:

1. Пройди по каждому пункту из раздела **Active Workarounds** и выполни его команды проверки.
2. **Никогда не удаляй workaround вслепую:** снимай его только после подтверждения, что upstream-версия установлена, `pnpm audit --prod --audit-level=high` чист, а `pnpm turbo typecheck` и целевые проверки проходят без ошибок/регрессий.
3. Если пункт больше не нужен — удали workaround из кода/конфига, перенеси запись в раздел **Retired** (в 1 строку с датой) и обнови дату `Last Reviewed` у оставшихся пунктов.

---

## 📌 Active Workarounds

### 1. `ws` Security Overrides (`CVE-2026-140009` / `GHSA-37g9-w4hg-h9qr`)

- **Добавлено:** `2026-12-02` · **Last Reviewed:** `2026-12-02`
- **Локация:** `pnpm-workspace.yaml` (блок `overrides`)

  ```yaml
  overrides:
    "ws@>=7.0.0 <7.5.14": "^7.5.14"
    "ws@>=8.0.0 <8.23.0": "^8.23.0"
  ```
- **Причина:** `webpack-bundle-analyzer@4.10.1` (через `@next/bundle-analyzer` в `apps/web`) тянет `ws@^7.5.x` (`7.5.13`), а `storybook@10.6.9` тянет `ws@8.22.0` — обе версии уязвимы к Memory Exhaustion DoS (unbounded automatic pong responses, `GHSA-37g9-w4hg-h9qr`), что ломает CI `pnpm audit --prod --audit-level=high`.
- **Как проверить, можно ли удалить:**
  1. Проверить актуальные версии `@next/bundle-analyzer` (и транзитивного `webpack-bundle-analyzer`) и `storybook` через `pnpm outdated`.
  2. Временно закомментировать блок `overrides` в `pnpm-workspace.yaml` и прогнать:

     ```bash
     pnpm install --lockfile-only
     pnpm why ws
     pnpm audit --audit-level=high
     ```
  3. **Критерий снятия:** все ветки `ws` в `pnpm why ws` имеют версии `>=7.5.14` (для `7.x`) и `>=8.23.0` (для `8.x`), а `pnpm audit --audit-level=high` возвращает `No known vulnerabilities found`.
- **Как удалить:** удалить блок `overrides` (и комментарии над ним) в `pnpm-workspace.yaml` + пересобрать `pnpm-lock.yaml` через `pnpm install`.

---

### 2. `@nestjs/throttler` CJS/ESM Dual-Package Workarounds (`Reflector` Bridge + `HttpException` Guard, `apps/api`)

- **Добавлено:** `2026-11-28` (дополнено `2026-12-07`) · **Last Reviewed:** `2026-12-07`
- **Локации:**
  1. `apps/api/src/app.module.ts` (`throttlerParamTypes`, `throttlerReflectorToken`, условный provider `{ provide: throttlerReflectorToken, useExisting: Reflector }`)
  2. `apps/api/src/common/filters/sentry-exception.filter.ts` (`HttpExceptionLike` + `isHttpExceptionLike()`)
  3. `apps/api/src/common/filters/__tests__/sentry-exception.filter.spec.ts` (тест `recognizes CJS/ESM dual-package ThrottlerException (429)...`)
  4. Документация: `apps/web/content/this-project/backend-architecture/nestjs-12-esm-prisma-7-sse-graceful-architecture.{ru,en,uk}.mdx` (упоминание `isHttpExceptionLike()` в TL;DR)
- **Причина:** `@nestjs/core@12.x` и `@nestjs/common@12.x` работают как нативный ESM (`"type": "module"`), тогда как `@nestjs/throttler@6.7.1` всё ещё публикуется как CommonJS. Из-за CJS/ESM dual-package hazard в Node.js и `tsx` проявлялись две проблемы:
  1. Внутренний `require('@nestjs/core')` внутри `@nestjs/throttler` резолвил другой класс `Reflector`, из-за чего `ThrottlerGuard` падал при DI-инъекции.
  2. `ThrottlerException` наследовался от CJS-класса `HttpException`, поэтому проверка `exception instanceof HttpException` в ESM-фильтре `SentryExceptionFilter` возвращала `false`, превращая каждый `429 Too Many Requests` в `500 Internal Server Error` (и отправляя его в Sentry).
- **Как проверить, можно ли удалить:**
  1. Проверить `package.json` установленного `@nestjs/throttler` (`node_modules/@nestjs/throttler/package.json`) на наличие `"type": "module"` или нативных ESM `exports` (`import`).
  2. Проверить, остались ли другие CJS-пакеты из экосистемы `@nestjs/*` в `apps/api/package.json` (если нет — безопасно убирать и `isHttpExceptionLike()`).
  3. Временно убрать `throttlerParamTypes` / `throttlerReflectorToken` и условный provider из `apps/api/src/app.module.ts`, а в `apps/api/src/common/filters/sentry-exception.filter.ts` заменить `isHttpExceptionLike(exception)` обратно на `exception instanceof HttpException`.
  4. Проверить в рантайме (и в `tsx` dev-режиме, и в собранном `dist/main.js`):
     - `pnpm --filter @repo/api test` и `pnpm --filter @repo/api test:e2e`;
     - реальный запрос с превышением лимита (например, 6+ запросов подряд на `POST /api/auth/login` или 16+ на `GET /api/telemetry/stream`) — убедиться, что ответ имеет статус **`429 Too Many Requests`** (а не `500`) и заголовок `Retry-After`.
- **Критерий снятия:** `@nestjs/throttler` перешёл на нативный ESM, `new ThrottlerException() instanceof HttpException === true`, DI работает без моста в `tsx` и `dist/main.js`, превышение лимита возвращает `429`, все API-тесты и Playwright E2E зелёные.
- **Как удалить (откатить назад):**
  1. В `apps/api/src/app.module.ts`: удалить `throttlerParamTypes`, `throttlerReflectorToken`, комментарий `NOTE / TODO` и условный провайдер (оставить только `APP_GUARD: ThrottlerGuard`).
  2. В `apps/api/src/common/filters/sentry-exception.filter.ts`: удалить `HttpExceptionLike` и `isHttpExceptionLike()` и вернуть прямую проверку `exception instanceof HttpException` (при условии, что в `apps/api/package.json` не осталось других CJS `@nestjs/*` пакетов, бросающих `HttpException`; если остались — `isHttpExceptionLike()` стоит оставить).
  3. В `apps/api/src/common/filters/__tests__/sentry-exception.filter.spec.ts`: заменить симуляцию `foreignThrottlerError` на тест с реальным `new ThrottlerException()` из `@nestjs/throttler` (проверяющий статус `429`, 0 вызовов Sentry и вызов `rate_limit_triggered`).
  4. Убрать упоминание `dual-package-safe isHttpExceptionLike()` из TL;DR в `apps/web/content/this-project/backend-architecture/nestjs-12-esm-prisma-7-sse-graceful-architecture.{ru,en,uk}.mdx`.

---

### 3. `next-themes` React 19 Dev Script Warning (`pacocoursey/next-themes#385`)

- **Добавлено:** `2026-11-20` · **Last Reviewed:** `2026-12-02`
- **Локация:** `apps/web/src/shared/providers/theme-provider.tsx` (закомментированный блок `console.error` override со ссылкой на `pacocoursey/next-themes/issues/385`)
- **Причина:** React 19 в `development`-режиме выдаёт предупреждение `Encountered a script tag while rendering React component` на inline `<script>` внутри клиентского `NextThemesProvider` (используется для предотвращения FOUC при SSR-гидратации).
- **Как проверить, можно ли удалить:**
  1. Проверить статус `https://github.com/pacocoursey/next-themes/issues/385` и установленную версию `next-themes` в `apps/web/package.json`.
  2. Запустить `pnpm --filter @repo/web dev`, открыть `/` в браузере и проверить консоль DevTools на отсутствие предупреждения `Encountered a script tag`.
- **Критерий снятия:** в новой версии `next-themes` (или после переезда на собственную FOUC-реализацию) предупреждение в React 19 dev-режиме больше не появляется.
- **Как удалить:** удалить закомментированный блок и комментарий (строки 8–20) в `apps/web/src/shared/providers/theme-provider.tsx`.

---

## ✅ Retired Workarounds

_(Пока пусто — сюда переносим закрытые пункты в формате `- YYYY-MM-DD — <название> (<причина закрытия>)`.)_
