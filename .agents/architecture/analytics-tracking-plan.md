# 📊 Analytics Tracking Plan & Event Taxonomy (`PostHog EU` + `Sentry v11`)

Внутренний рабочий стандарт проектирования и сопровождения продуктовой аналитики в монорепозитории (`packages/shared-schemas/src/analytics-events.ts`, `posthog-js`, `posthog-node`).

> **Контекст проекта:** это некоммерческое инженерное портфолио и обучающая база знаний (`$0/мес` EU Cloud). Цель аналитики — отвечать на 4 практических вопроса без оверинжиниринга и без замусоривания квот (`1 000 000` событий/мес и `5 000` Replay/мес в PostHog EU).
>
> **Инфраструктурные детали** (туннель `/ingest`, `ObservabilityIdentityBridge`, Sentry scrubbing, Telegram Ops и вебхуки) задокументированы в `.agents/architecture/observability.md`.

---

## 1. Правила и Best Practices (Event Governance)

Каждый разработчик и AI-агент обязан соблюдать эти правила перед добавлением или изменением любого события:

1. **Question-Driven Tracking (вопросы первичны, ивенты вторичны):**
   - Новый ивент добавляется **только** если он отвечает на конкретный вопрос (привлечение/SEO, отвалы в Auth/OAuth, реальное вовлечение в контент, конверсия в CV/контакты). Не трекаем ховеры, скроллы, ресайзы, высокочастотные стримы (`SSE` / `Storefront`) и декоративные клики.
2. **Single Source of Truth без magic strings:**
   - Все имена событий и типизированные payload живут **строго** в `packages/shared-schemas/src/analytics-events.ts` (`CLIENT_ANALYTICS_EVENTS`, `SERVER_ANALYTICS_EVENTS`, `ClientAnalyticsEventPayloads`). Прямые строковые литералы в `trackEvent(...)` или `PostHogService` запрещены.
3. **Нейминг `object_action` (`snake_case`, прошедшее время):**
   - Используем формат `<object>_<past_tense_verb>`: `article_read`, `cv_pdf_downloaded`, `auth_modal_opened`, `user_registered`, `user_login_failed`.
4. **`Properties > Event Explosion` (свойства вместо новых ивентов):**
   - Не плодим отдельные события под каждый вариант одного и того же действия. Пример: вместо `google_login_failed` / `github_login_failed` / `password_login_failed` используем **одно** событие `user_login_failed` со свойствами `{ method: 'password' | 'google' | 'github', reason }`.
5. **Чёткое разделение `Client (Intent)` vs `Server (Source of Truth)`:**
   - **Фронт (`CLIENT_ANALYTICS_EVENTS`):** UI-намерения и взаимодействия (`auth_modal_opened`, `auth_login_submitted`, `cv_pdf_downloaded`, `external_contact_clicked`).
   - **Бэк (`SERVER_ANALYTICS_EVENTS`):** авторитетные бизнес-факты (`user_registered`, `user_email_verified`, `user_login_succeeded`, `user_login_failed`, `onboarding_completed`), которые не режутся AdBlocker'ами и закрытой вкладкой.
   - Никогда не дублируем один и тот же факт одновременно с фронта и бэка.
6. **Не дублировать встроенные механизмы PostHog:**
   - `$pageview`, `$pageleave`, `$initial_referring_domain`, `$referring_domain`, UTM-метки (`$initial_utm_*`), устройство/браузер, Dead Clicks и Session Replay уже собираются автоматически.
   - Глобальные **Super Properties** (`locale`, `theme`, `palette`, `auth_state`) прикрепляются ко всем клиентским событиям через `posthog.register(...)` без расхода дополнительных событий.
7. **Zero-PII & Privacy-by-Design:**
   - Никогда не передавать `email`, токены, пароли или raw IP в свойствах событий.
   - Авторизованные пользователи идентифицируются строго по стабильному `UUID` (`profile.id`) — склейка клиентских и серверных событий в `People ➔ Persons` происходит автоматически.
   - Анонимные security/auth-события на сервере всегда идут через `captureAnonymous(...)` с `$process_person_profile: false` (не плодят мусорные профили и не тратят квоту Person Profiles).
8. **Граница ответственности `PostHog` vs `Sentry`:**
   - **PostHog** отвечает на вопрос _«что делал пользователь и где отвалился»_ (воронки, отказы, популярный контент, причины неуспешного входа `4xx`/OAuth).
   - **Sentry** отвечает на вопрос _«почему упал код (`5xx` / необработанные исключения)»_. Продуктовые ивенты и `4xx` в Sentry не шлём; допускаются только лёгкие `Sentry.addBreadcrumb(...)` / `tags`, которые отправляются исключительно при реальной ошибке.

---

## 2. Актуальный каталог событий (28 событий)

### Клиентские события (`CLIENT_ANALYTICS_EVENTS`, 14 шт.)

| Событие                            | Триггер (UI Intent)                                                            | Свойства                                                                             | Группа     |
| :--------------------------------- | :----------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- | :--------- |
| `auth_modal_opened`                | Открытие модалки входа/регистрации                                             | `source` (`hero_primary_cta`, `header_*`, `middleware_redirect`, `oauth_error`, ...) | Auth       |
| `auth_sign_up_submitted`           | Отправка формы Email+Password регистрации                                      | `locale`                                                                             | Auth       |
| `auth_login_submitted`             | Клик входа по паролю или кнопке Google/GitHub                                  | `mode`: `'password' \| 'google' \| 'github'`                                         | Auth       |
| `auth_password_reset_requested`    | Отправка формы сброса пароля                                                   | `locale`                                                                             | Auth       |
| `adr_popover_inspected`            | Просмотр карточки ADR в Tech Radar                                             | `adrNumber`, `name`                                                                  | Engagement |
| `article_read`                     | Прочтение статьи Базы знаний                                                   | `slug`, `category`                                                                   | Engagement |
| `article_helpful_clicked`          | Клик «Полезно» на статье                                                       | `slug`, `category`                                                                   | Engagement |
| `command_palette_article_selected` | Выбор результата в `Cmd+K`                                                     | `routePath`, `query`                                                                 | Engagement |
| `onboarding_milestone_reached`     | Достижение шага исследования сайта                                             | `step` (`ExplorationMilestone`)                                                      | Engagement |
| `cv_pdf_downloaded`                | Скачивание/открытие PDF CV _(матчится PostHog Webhook ➔ Telegram `#visitors`)_ | `source`, `fileName`                                                                 | Conversion |
| `external_contact_clicked`         | Клик по контакту (LinkedIn, GitHub, Telegram, Email, Copy)                     | `channel`, `source`                                                                  | Conversion |
| `language_switched`                | Переключение языка `EN / UK / RU`                                              | `from`, `to`, `pathname`                                                             | UX Context |
| `theme_toggled`                    | Переключение светлой/тёмной темы                                               | `theme`                                                                              | UX Context |
| `palette_changed`                  | Смена цветовой палитры                                                         | `palette`, `source?`                                                                 | UX Context |

### Серверные события (`SERVER_ANALYTICS_EVENTS`, 14 шт.)

| Событие                        | Триггер (Authoritative Fact)                                                  | Ключевые свойства                                                                                                                                                               | Тип / Профиль                                                                    |
| :----------------------------- | :---------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------- |
| `user_registered`              | Создан новый аккаунт (`email`, `google`, `github`)                            | `method`, `locale?`, `hasPreSignupOnboarding`                                                                                                                                   | Identified (`user.id`)                                                           |
| `user_email_verified`          | Подтверждён email (`email` OTP/link или новый `google`/`github`)              | `role`, `method`                                                                                                                                                                | Identified (`user.id`)                                                           |
| `email_verification_resent`    | Повторная отправка письма верификации                                         | `locale`                                                                                                                                                                        | Identified (`user.id`)                                                           |
| `user_login_succeeded`         | Успешная выдача сессии (`password`, `google`, `github`)                       | `role`, `method`                                                                                                                                                                | Identified (`user.id`)                                                           |
| `user_login_failed`            | Неуспешный вход или отвал OAuth (`password`, `google`, `github`)              | `method`, `reason` (`invalid_credentials`, `email_not_verified`, `oauth_cancelled`, `oauth_failed`, `oauth_email_unverified`, `oauth_account_conflict`, `oauth_not_configured`) | Identified (если user известен) или Anonymous (`$process_person_profile: false`) |
| `admin_login_succeeded`        | Успешный вход аккаунта `ADMIN`                                                | `method?`                                                                                                                                                                       | Identified (`user.id`)                                                           |
| `user_logged_out`              | Выход из текущей сессии                                                       | `{}`                                                                                                                                                                            | Identified (`user.id`)                                                           |
| `password_reset_requested`     | Создан токен сброса пароля                                                    | `locale`                                                                                                                                                                        | Identified (`user.id`)                                                           |
| `password_reset_completed`     | Пароль обновлён, все сессии отозваны                                          | `{}`                                                                                                                                                                            | Identified (`user.id`)                                                           |
| `all_sessions_revoked`         | Ручной `Logout All Devices`                                                   | `{}`                                                                                                                                                                            | Identified (`user.id`)                                                           |
| `onboarding_completed`         | Завершены все 6 шагов исследования                                            | `trigger` (`verify_email`, `login`, `oauth_*`, `sync`)                                                                                                                          | Identified (`user.id`)                                                           |
| `refresh_token_reuse_detected` | Обнаружен повторный replay refresh-токена _(также идёт в Telegram `#alerts`)_ | `sessionId`                                                                                                                                                                     | Identified (`user.id` / `sessionId`)                                             |
| `article_helpful_recorded`     | Голос «Полезно» зафиксирован в БД/Redis                                       | `slug`, `category`                                                                                                                                                              | Identified / Anonymous                                                           |
| `rate_limit_triggered`         | Сработал HTTP `429` Throttler                                                 | `path`, `method`                                                                                                                                                                | Anonymous (`$process_person_profile: false`)                                     |

---

## 3. Учебная шпаргалка: как собрать воронку в PostHog UI

В PostHog EU (`Product Analytics ➔ + New insight ➔ Funnels`) достаточно **1–2 простых воронок**, чтобы на практике увидеть, как работают продуктовые и SEO-срезы:

### Воронка №1 — Auth & OAuth Conversion (поиск отвалов)

- **Шаги:**
  1. `auth_modal_opened`
  2. `auth_login_submitted` _(или `auth_sign_up_submitted` — можно объединить через OR / Action)_
  3. `user_login_succeeded` _(или `user_registered` для новых аккаунтов)_
- **Breakdown by:** `mode` (на шаге 2) или `method` (на шаге 3) — сравнивает конверсию `password` vs `google` vs `github`.
- **Дополнительный график рядом (`Trends`):** событие `user_login_failed`, **Breakdown by** `reason` (и фильтр/разбивка по `method`) — сразу показывает, пользователи просто закрывают окно Google (`oauth_cancelled`) или реально падают в `oauth_failed` / `oauth_account_conflict`.

### Воронка №2 — SEO / Acquisition ➔ Target Action

- **Шаги:**
  1. `$pageview` _(встроенное событие)_
  2. `article_read` _(или `auth_modal_opened`)_
  3. `cv_pdf_downloaded` _(или `external_contact_clicked`)_
- **Breakdown by (Person property):** `$initial_referring_domain` (показывает разницу между Google-органикой, LinkedIn, GitHub и прямыми заходами) или Super Property `locale` (`en` / `ru` / `uk`).
- **Важно:** в настройках проекта PostHog уже включён фильтр `Filter out internal and test users` (`role ≠ ADMIN` и `$host` без `localhost`) — убедись, что тумблер **Filter out internal and test users** активен на инсайте, чтобы собственные тесты не искажали конверсию.

> **Заметка для будущей статьи Базы знаний (`production-monitoring-sentry-posthog-and-alerting-guide`):** в продакшен-командах этот Tracking Plan дополнительно синхронизируют с разделом **PostHog ➔ Data Management ➔ Events** (добавляют человекочитаемые описания событий, теги `Auth`/`Engagement`/`Conversion` и флаг `Verified`), чтобы продакт-аналитики и SEO-специалисты не читали исходный код репозитория. Для персонального портфолио это опционально.
