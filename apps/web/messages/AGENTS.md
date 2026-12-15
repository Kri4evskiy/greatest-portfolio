# 🌐 `apps/web/messages/` — i18n Domain Router

Словари `next-intl` разбиты по доменам (`messages/<locale>/<domain>.json`), чтобы AI-агенты и разработчики читали и правили только нужный фрагмент, а не 1000-строчный монолит. На сервере домены собираются в единый словарь в `apps/web/src/shared/i18n/load-messages.ts` и передаются в `src/shared/i18n/request.ts`.

## 🗺️ Карта доменов (`en/`, `ru/`, `uk/`)

| Файл (`<locale>/<file>`) | Top-level неймспейсы (`useTranslations`)                | Где используется                                 |
| :----------------------- | :------------------------------------------------------ | :----------------------------------------------- |
| `common.json`            | `Metadata`, `Header`, `Footer`, `NotFound`, `ErrorPage` | Корневой layout, Header, Footer, 404/Error       |
| `home.json`              | `Hero`, `Experience`                                    | Главная страница `/` (`WorkfolioHomePage`)       |
| `architecture.json`      | `ArchitecturePage`, `Projects`, `TechRadar`, `Roadmap`  | `/architecture` (Case Studies, 17 ADRs, Roadmap) |
| `cv.json`                | `CvPage`                                                | `/cv` (PDF & ATS Resume)                         |
| `auth.json`              | `AuthModal`, `AuthPages`, `PrivacyPage`                 | `AuthModal`, `/auth/*`, `/privacy`               |
| `knowledge-base.json`    | `KnowledgeBase`                                         | `/knowledge-base` и `/knowledge-base/[...slug]`  |
| `system-status.json`     | `SystemStatusPage`                                      | `/system-status` (Telemetry, FinOps, Tables)     |
| `lab.json`               | `EngineeringLab`                                        | `/lab` и `/lab/[slug]`                           |

## ⚠️ Правила

1. **Строгий паритет `en === ru === uk`:** любой новый ключ обязан быть добавлен во все 3 локали (проверяется CI-тестом `src/shared/i18n/__tests__/messages-parity.test.ts`).
2. **ICU MessageFormat:** фигурные скобки `{var}` зарезервированы под переменные интерполяции — не используй неэкранированные `{...}` в обычном тексте.
3. **Добавление нового домена:** создай `<domain>.json` в `en/`, `ru/`, `uk/`, подключи его в `apps/web/src/shared/i18n/load-messages.ts` и обнови таблицу выше.
