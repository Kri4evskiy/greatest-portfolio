# 🔐 Фронтенд Security: Edge Proxy, RBAC UI и Микро-форма для Team Lead (`apps/web`)

Этот документ описывает защиту клиентских и серверных маршрутов в `apps/web` и UX получения гостевого доступа.

## 1. Защита роутов на уровне Next.js Edge Proxy (`src/proxy.ts`)

- Edge Proxy (`src/proxy.ts`) перехватывает все запросы к `/knowledge-base`, `/knowledge-base/:path*`, `/system-status` и `/system-status/:path*` (`isProtectedRoutePath`). Публичными и SEO-индексируемыми (`sitemap.ts`) остаются строго `/`, `/architecture` и `/cv`.
- **Правило `matcher` в `src/proxy.ts`:** регулярное выражение `matcher: ['/((?!api|search-index|icon|apple-icon|_next|_vercel|.*opengraph-image.*|.*\\..*).*)']` исключает статические файлы с точкой (`.*\\..*`: `/robots.txt`, `/sitemap.xml`) и специальные File-Based Metadata роуты Next.js 16 без расширения в URL (`icon`, `apple-icon`, `opengraph-image`). При добавлении любого нового мета-файла в `src/app/` (например, `manifest.ts`) его путь **обязательно** нужно добавить в `matcher`, иначе `next-intl` перехватит его как локаль.
- Проверяет наличие и структуру короткоживущей куки `kb_access_token` (`15m` `HttpOnly` HS256 JWT, выписанный бэкендом `apps/api`).
- Если куки нет или `15m` access-токен истёк:
  - **Gold-Standard Silent Refresh Bounce (если присутствует маркер `kb_has_refresh=1`):** делает редирект на `/?refresh=access&redirect=/knowledge-base/...` (или `/system-status`), где `GuestPassModalLoader` тихо вызывает `refreshSessionSingleFlight()` (`POST /api/auth/refresh`), обновляет `15m` куку и бесшовно возвращает пользователя на целевую страницу без открытия модалки (при провале refresh спустя `24h` или отзыве — открывает `GuestPassModal`).
  - **Для нового гостя (без `kb_has_refresh`):** делает безопасный редирект на `/?unlock=access&redirect=/knowledge-base/...` (или `/system-status`), автоматически открывая приветственную микро-модалку получения доступа.
- **Проактивное обновление и Single-Flight `401` (`api-client.ts` + `AuthCrossTabSyncBridge`):**
  - В `apps/web/src/shared/lib/api-client.ts` работает single-flight `401` interceptor поверх `navigator.locks` + временной метки `last_refreshed_at` (5s coalescing across tabs — исключает ложный Refresh Token Reuse при одновременном пробуждении нескольких вкладок).
  - `AuthCrossTabSyncBridge` проактивно обновляет `15m` access-токен каждые `12m` (и при возврате на спящую вкладку спустя `>= 10m`).

## 2. UX Микро-формы «Guest Pass в 1 клик» для Рекрутера / Team Lead

Мы не заставляем занятого тимлида придумывать пароли или подтверждать email. Микро-форма в хедере решает две задачи: защищает роут и демонстрирует инженерную связку в действии:

- В модалке выводится прозрачный инженерный дисклеймер:
  > _«Введи любое имя и выбери свою роль в 1 клик — это живое демо работы `React Hook Form` + `Zod` (`packages/shared-schemas`) + `NestJS JWT HttpOnly Cookies` + `Next.js Edge Proxy` + `RBAC` + `SSE Telemetry`.»_
- Поля формы:
  1. `Имя / Никнейм` (плюс кнопки быстрого заполнения в 1 клик: `Alex (Team Lead)`, `Maria (Tech Recruiter)`, `CTO Guest`).
  2. `Роль посетителя` (`TEAM_LEAD`, `RECRUITER`, `DEVELOPER`, `FOUNDER`).
  3. Скрывающийся спойлер `I am the owner (Admin Passcode)` для получения роли `ADMIN`.
- После успешного `POST /api/auth/guest-pass`:
  1. Бэкенд выставляет `Set-Cookie: kb_access_token=...; HttpOnly; SameSite=Lax` (`secure: isProduction && !isDemoMode`).
  2. Инвалидируется запрос `useVisitorProfile()`, вызывается `broadcastAuthSessionChange()` из `features/auth/lib/auth-cross-tab-sync.ts` (синхронизирующий все соседние вкладки через `BroadcastChannel`), и иконка замка в хедере плавно меняется с `🔒` на `🔓`.
  3. В SSE-стрим улетает событие о выдаче пропуска, а пользователь бесшовно переходит в `/knowledge-base`.
