# `apps/web/messages/` — i18n Domain Router

`next-intl` dictionaries are split by domain (`messages/<locale>/<domain>.json`) so agents edit small slices instead of a monolith. Merged on the server in `apps/web/src/shared/i18n/load-messages.ts` and loaded in `apps/web/src/shared/i18n/request.ts`.

## Domain Map (`en/`, `ru/`, `uk/`)

| File (`<locale>/<file>`) | Top-level namespaces (`useTranslations`)                                  | Used in                                                |
| :----------------------- | :------------------------------------------------------------------------ | :----------------------------------------------------- |
| `common.json`            | `Metadata`, `Header`, `Footer`, `NotFound`, `ErrorPage`                   | Root layout, Header, Footer, 404/Error                 |
| `home.json`              | `Hero`, `Experience`, `Endorsements`                                      | Home `/` (`WorkfolioHomePage`)                         |
| `architecture.json`      | `ArchitecturePage`, `LiveSystemBento`, `Projects`, `TechRadar`, `Roadmap` | `/architecture` (Case Studies, ADRs, Roadmap)          |
| `cv.json`                | `CvPage`                                                                  | `/cv` (PDF & ATS Resume)                               |
| `auth.json`              | `AuthModal`, `AuthPages`, `PrivacyPage`                                   | `AuthModal`, `/auth/*`, `/privacy`                     |
| `knowledge-base.json`    | `KnowledgeBase`                                                           | `/knowledge-base` and `/knowledge-base/[...slug]`      |
| `system-status.json`     | `SystemStatusPage`                                                        | `/system-status` (Telemetry, FinOps, Tables)           |
| `lab.json`               | `EngineeringLab`                                                          | `/lab` and `/lab/[slug]`                               |
| `ai-assistant.json`      | `AiAssistant`                                                             | Floating Workfolio AI widget (`features/ai-assistant`) |

## Rules

1. **Strict `en === ru === uk` parity:** Every added/removed key must match across all 3 locales (enforced by `apps/web/src/shared/i18n/__tests__/messages-parity.test.ts`).
2. **ICU MessageFormat:** Curly braces `{var}` are reserved for interpolation — never use unescaped `{...}` in literal text (use `[...]` or `'{'...'}'`).
3. **Adding a new domain:** Create `<domain>.json` in `en/`, `ru/`, `uk/`, register it in `apps/web/src/shared/i18n/load-messages.ts`, and update the table above.
