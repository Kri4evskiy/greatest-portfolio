import { type SupportedLocale, TECH_RADAR_COUNT } from '@repo/shared-schemas'
import { type LocalizedText, pickLocalized } from '@/entities/workfolio-profile/author-profile'

/**
 * ENGINEERING BACKLOG, TECH DEBT & ARCHITECTURAL TRADE-OFFS REGISTRY
 *
 * Sync invariant: keep aligned with `.agents/tech-debt-backlog.md` whenever major
 * features ship, priorities shift, or new architectural initiatives are added.
 * - `status`:
 *    - 'planned'    -> Next up in active Priority #1 queue
 *    - 'evaluating' -> Idea under ROI / design evaluation
 *    - 'deferred'   -> Consciously deferred with explicit trade-off rationale
 *    - 'shipped'    -> Delivered in the current production baseline
 * - `kind`: 'ui-ux' | 'tech-debt' | 'architecture' | 'idea' | 'devops'
 * - `priority`: 'P1' | 'P2' | 'P3'
 * - `effort`: 'S' | 'M' | 'L'
 */

export type RoadmapItemStatus = 'planned' | 'evaluating' | 'deferred' | 'shipped'
export type RoadmapItemKind = 'ui-ux' | 'tech-debt' | 'architecture' | 'idea' | 'devops'
export type RoadmapPriority = 'P1' | 'P2' | 'P3'
export type RoadmapEffort = 'S' | 'M' | 'L'

export interface EngineeringRoadmapItem {
  id: string
  status: RoadmapItemStatus
  kind: RoadmapItemKind
  priority: RoadmapPriority
  effort: RoadmapEffort
  title: LocalizedText
  summary: LocalizedText
  rationale: LocalizedText
  pros: {
    en: readonly string[]
    uk: readonly string[]
    ru: readonly string[]
  }
  constraints: {
    en: readonly string[]
    uk: readonly string[]
    ru: readonly string[]
  }
}

export const ENGINEERING_ROADMAP_ITEMS: readonly EngineeringRoadmapItem[] = [
  // =========================================================================
  // PLANNED (Priority #1 Active Queue)
  // =========================================================================
  {
    id: 'self-verifying-docs-code-ref',
    status: 'planned',
    kind: 'devops',
    priority: 'P1',
    effort: 'M',
    title: {
      en: 'Self-Verifying Docs-as-Code (Build-Time ::code-ref Directive & AST Truth Check)',
      uk: 'Self-Verifying Docs-as-Code (Build-Time директива ::code-ref і AST-перевірка)',
      ru: 'Self-Verifying Docs-as-Code (Build-Time директива ::code-ref и AST-проверка)',
    },
    summary: {
      en: 'Extend the Zero-Eval MDX pipeline with a server-side ::code-ref{file="..." symbol="..."} directive (0 KB client JS) and add a CI Vitest guard (docs-truth-check.test.ts) that verifies every referenced file path and exported symbol in this-project/**/*.en.mdx.',
      uk: 'Розширити Zero-Eval MDX-пайплайн серверною директивою ::code-ref{file="..." symbol="..."} (0 КБ клієнтського JS) та додати CI Vitest-гард (docs-truth-check.test.ts), що перевіряє існування кожного згаданого файлу й експортованого символу в this-project/**/*.en.mdx.',
      ru: 'Расширить Zero-Eval MDX-пайплайн серверной директивой ::code-ref{file="..." symbol="..."} (0 КБ клиентского JS) и добавить CI Vitest-гард (docs-truth-check.test.ts), проверяющий существование каждого упомянутого пути и экспорта в this-project/**/*.en.mdx.',
    },
    rationale: {
      en: 'Extends our existing AGENTS.md hygiene guard straight into technical articles so architecture deep-dives never drift silently from refactored TypeScript source code.',
      uk: 'Розширює наш поточний AGENTS.md guard прямо на технічні статті, щоб архітектурні розбори ніколи непомітно не розходилися з актуальним кодом.',
      ru: 'Переносит наш существующий AGENTS.md guard прямо на технические статьи, чтобы архитектурные разборы никогда не устаревали после рефакторинга.',
    },
    pros: {
      en: [
        '0 KB client JS overhead: Shiki highlights live source snippets at RSC/build time with exact file/line links',
        'Fails PRs automatically when a documented file path or symbol is renamed or removed',
      ],
      uk: [
        '0 КБ клієнтського JS: Shiki підсвічує живі фрагменти коду на RSC/build-time із посиланням на файл і рядок',
        'Автоматично блокує PR при перейменуванні або видаленні задокументованого файлу чи символу',
      ],
      ru: [
        '0 КБ клиентского JS: Shiki подсвечивает живые фрагменты кода на RSC/build-time со ссылкой на файл и строку',
        'Автоматически роняет PR при переименовании или удалении задокументированного пути или символа',
      ],
    },
    constraints: {
      en: [
        'Requires strict path allowlisting inside mdx-ast-parser.ts so directives can only read approved repository source roots',
      ],
      uk: [
        'Потребує суворого allowlist шляхів у mdx-ast-parser.ts, щоб директива могла читати лише дозволені директорії репозиторію',
      ],
      ru: [
        'Требует строгого allowlist путей в mdx-ast-parser.ts, чтобы директива могла читать только разрешённые директории монорепо',
      ],
    },
  },
  {
    id: 's3-r2-storage-module',
    status: 'planned',
    kind: 'architecture',
    priority: 'P1',
    effort: 'M',
    title: {
      en: 'S3-Compatible StorageModule (Cloudflare R2 + Local MinIO & Presigned URLs)',
      uk: 'S3-сумісний StorageModule (Cloudflare R2 + локальний MinIO і Presigned URLs)',
      ru: 'S3-совместимый StorageModule (Cloudflare R2 + локальный MinIO и Presigned URLs)',
    },
    summary: {
      en: 'Add a ConfigurableModuleBuilder-based StorageModule (@aws-sdk/client-s3) with least-privilege IAM, MIME/size guards, presigned download URLs for PDF resumes (/cv/*.pdf), and local MinIO parity in docker-compose.',
      uk: 'Додати StorageModule на базі ConfigurableModuleBuilder (@aws-sdk/client-s3) із least-privilege IAM, перевіркою MIME/розміру, presigned URL для PDF-резюме (/cv/*.pdf) та локальним паритетом MinIO у docker-compose.',
      ru: 'Добавить StorageModule на ConfigurableModuleBuilder (@aws-sdk/client-s3) с least-privilege IAM, проверкой MIME/размера, presigned URL для PDF-резюме (/cv/*.pdf) и локальным MinIO в docker-compose.',
    },
    rationale: {
      en: 'Decouples downloadable binary artifacts from frontend container builds while preserving 100% graceful fallback to public/cv/*.pdf for zero-config air-gapped demos.',
      uk: 'Відокремлює бінарні артефакти від збірки фронтенд-контейнера зі збереженням 100% graceful fallback на public/cv/*.pdf для локальних демо без ключів.',
      ru: 'Отделяет бинарные артефакты от пересборки фронтенд-контейнера при сохранении 100% graceful fallback на public/cv/*.pdf для демо без внешних ключей.',
    },
    pros: {
      en: [
        'Activates the s3ObjectStorage flag on /system-status with real Cloudflare R2 (0 egress) in EU production',
        'Cleanly mirrors our existing PrismaModule, RedisModule, and MailModule adapter conventions',
      ],
      uk: [
        'Активує індикатор s3ObjectStorage на /system-status із реальним Cloudflare R2 ($0 за egress) у EU-продакшені',
        'Повністю відповідає архітектурним конвенціям наших модулів PrismaModule, RedisModule та MailModule',
      ],
      ru: [
        'Включает индикатор s3ObjectStorage на /system-status с реальным Cloudflare R2 ($0 за egress) в EU-проде',
        'Напрямую повторяет конвенции наших глобальных адаптеров PrismaModule, RedisModule и MailModule',
      ],
    },
    constraints: {
      en: [
        'Must keep local public/cv/*.pdf fallback active when R2 credentials are unset so CI and Docker demo builds stay green',
      ],
      uk: [
        'Обов’язковий fallback на локальний public/cv/*.pdf за відсутності ключів R2, щоб CI та Docker-демо лишалися зеленими',
      ],
      ru: [
        'Обязателен fallback на локальный public/cv/*.pdf без ключей R2, чтобы CI и Docker-демо оставались зелёными',
      ],
    },
  },
  {
    id: 'active-sessions-sse-force-revoke',
    status: 'planned',
    kind: 'architecture',
    priority: 'P1',
    effort: 'M',
    title: {
      en: 'Multi-Device Active Sessions Control Center (/[locale]/account/security) & SSE Force-Revoke',
      uk: 'Центр керування активними сесіями (/[locale]/account/security) та миттєвий SSE Force-Revoke',
      ru: 'Центр управления активными сессиями (/[locale]/account/security) и мгновенный SSE Force-Revoke',
    },
    summary: {
      en: 'Build GET /api/auth/sessions and DELETE /api/auth/sessions/:id on top of the existing AuthSession Prisma model and Redis auth:revoked:<sid> markers, pushing instant (<100ms) session.revoked events over SSE to sign out revoked browser tabs.',
      uk: 'Реалізувати GET /api/auth/sessions та DELETE /api/auth/sessions/:id поверх наявної моделі AuthSession у Prisma та Redis-міток auth:revoked:<sid> із миттєвою (<100 мс) доставкою session.revoked через SSE на відкликані вкладки.',
      ru: 'Реализовать GET /api/auth/sessions и DELETE /api/auth/sessions/:id поверх существующей модели AuthSession в Prisma и Redis-меток auth:revoked:<sid> с мгновенным (<100 мс) пушем session.revoked по SSE для выхода на отозванных устройствах.',
    },
    rationale: {
      en: 'Replaces the Settings · Soon placeholder in HeaderSessionPopover with a tangible Zero-Trust security control center showcasing real ownership checks, masked IPs, and cross-device revocation.',
      uk: 'Замінює заглушку Settings · Soon у HeaderSessionPopover на реальний Zero-Trust центр безпеки з перевіркою власника, маскованими IP та відкликанням сесій між пристроями.',
      ru: 'Заменяет заглушку Settings · Soon в HeaderSessionPopover на полноценный Zero-Trust центр безопасности с проверкой владельца, маскированными IP и мгновенным отзывом сессий.',
    },
    pros: {
      en: [
        'Reuses existing AuthSession schema and Zero-SQL Redis revocation with zero new tables required',
        'Immediate (<100ms) cross-device logout UX via authenticated SSE without waiting for the 15m JWT expiry',
      ],
      uk: [
        'Перевикористовує наявну схему AuthSession та Zero-SQL відкликання в Redis без нових таблиць у БД',
        'Миттєвий (<100 мс) вихід на іншому пристрої через SSE без очікування закінчення 15-хвилинного JWT',
      ],
      ru: [
        'Переиспользует готовую таблицу AuthSession и Zero-SQL отзыв в Redis без миграций БД',
        'Мгновенный (<100 мс) разлогин на другом устройстве по SSE без ожидания истечения 15-минутного JWT',
      ],
    },
    constraints: {
      en: [
        'Requires strict userId ownership checks to prevent IDOR and a zero-dep User-Agent parser (browser/OS only, no raw PII exposure)',
      ],
      uk: [
        'Вимагає суворої перевірки userId проти IDOR та zero-dep парсера User-Agent (лише браузер/ОС без зайвих PII)',
      ],
      ru: [
        'Требует строгой проверки userId против IDOR и zero-dep парсера User-Agent (только браузер/ОС без утечки лишних данных)',
      ],
    },
  },
  {
    id: 'multi-cloud-event-driven-worker',
    status: 'planned',
    kind: 'architecture',
    priority: 'P2',
    effort: 'L',
    title: {
      en: 'Multi-Cloud Event-Driven Microservices ($0/mo: Cloudflare Workers + Upstash Redis Streams)',
      uk: 'Multi-Cloud Event-Driven мікросервіси ($0/міс: Cloudflare Workers + Upstash Redis Streams)',
      ru: 'Multi-Cloud Event-Driven микросервисы ($0/мес: Cloudflare Workers + Upstash Redis Streams)',
    },
    summary: {
      en: 'Extend our single-container Render Free backend with a distributed Cloudflare Workers consumer (100k req/day free, 0ms cold start) fed by Upstash Redis Streams, adding Last-Event-ID SSE time-travel replay, HMAC-SHA256 inter-service auth, Circuit Breaker, idempotency keys, and DLQ.',
      uk: 'Розширити одноконтейнерний бекенд Render Free розподіленим воркером Cloudflare Workers (100k req/день безкоштовно, 0 мс cold start) поверх Upstash Redis Streams із реплеєм SSE за Last-Event-ID, HMAC-SHA256 підписом, Circuit Breaker, ідемпотентністю та DLQ.',
      ru: 'Расширить одноконтейнерный бэкенд Render Free распределённым воркером Cloudflare Workers (100k req/день бесплатно, 0 мс cold start) поверх Upstash Redis Streams с реплеем SSE по Last-Event-ID, HMAC-SHA256 подписью, Circuit Breaker, идемпотентностью и DLQ.',
    },
    rationale: {
      en: 'Adds a real ToS-clean multi-cloud distributed node at $0/mo without risking a second Render account or paying for VPS hosting until full TCP/gRPC/Grafana persistence is needed.',
      uk: 'Додає справжній ToS-чистий розподілений вузол у другому облаку за $0/міс без ризику бана за другий акаунт Render і без витрат на VPS.',
      ru: 'Добавляет реальный распределённый узел в другом облаке за $0/мес с полным соблюдением ToS — без риска бана за второй аккаунт Render и без аренды VPS.',
    },
    pros: {
      en: [
        'Enterprise reliability patterns in live production: XADD/XRANGE SSE replay, HMAC anti-replay, retries, and DLQ',
        'Same Zod event contracts migrate cleanly to a €4/mo Hetzner VPS compose stack if TCP/RabbitMQ is ever needed',
      ],
      uk: [
        'Бойові enterprise-патерни надійності: XADD/XRANGE SSE replay, HMAC anti-replay, retries та DLQ',
        'Ті самі Zod-контракти подій легко переносяться на Hetzner VPS (€4/міс), якщо знадобиться постійний TCP/RabbitMQ',
      ],
      ru: [
        'Боевые enterprise-паттерны надёжности: XADD/XRANGE SSE replay, HMAC anti-replay, retries и DLQ',
        'Те же Zod-контракты событий бесшовно переезжают на Hetzner VPS (€4/мес), если понадобятся постоянный TCP/RabbitMQ',
      ],
    },
    constraints: {
      en: [
        'Must avoid infinite XREAD BLOCK polling on Upstash Free — live delivery stays on the local RxJS Subject while XRANGE handles reconnect replay',
      ],
      uk: [
        'Не використовувати нескінченний XREAD BLOCK polling на Upstash Free — жива доставка йде через локальний RxJS Subject, а XRANGE обслуговує реплей при реконекті',
      ],
      ru: [
        'Нельзя запускать бесконечный XREAD BLOCK polling на Upstash Free — live-доставка остаётся на локальном RxJS Subject, а XRANGE работает только для replay при реконнекте',
      ],
    },
  },

  // =========================================================================
  // EVALUATING (Under ROI / Design Evaluation)
  // =========================================================================
  {
    id: 'telegram-bot-auth-knowledge-base',
    status: 'evaluating',
    kind: 'architecture',
    priority: 'P2',
    effort: 'M',
    title: {
      en: 'Telegram Bot Passwordless Deep Link Auth & Personal Session Recap (@GreatestWorkfolioBot)',
      uk: 'Безпарольний вхід і персональне саммарі через Telegram-бота (@GreatestWorkfolioBot)',
      ru: 'Беспарольный вход и персональное саммари через Telegram-бота (@GreatestWorkfolioBot)',
    },
    summary: {
      en: 'Extend our already-shipped Email OTP and Google/GitHub OAuth PKCE authentication with a Telegram Bot Deep Link flow (/start auth_<nonce>) triggering instant SSE tab unlock, plus opt-in PDF CV and session-recap delivery.',
      uk: 'Розширити вже реалізовану Email OTP та Google/GitHub OAuth PKCE автентифікацію входом через Telegram Bot Deep Link (/start auth_<nonce>) із миттєвим розблокуванням вкладки через SSE та опційною доставкою PDF CV і саммарі візиту.',
      ru: 'Расширить уже работающую Email OTP и Google/GitHub OAuth PKCE аутентификацию беспарольным входом через Telegram Bot Deep Link (/start auth_<nonce>) с мгновенным открытием вкладки по SSE и доставкой PDF CV / саммари визита.',
    },
    rationale: {
      en: 'Reuses the live @GreatestWorkfolioBot infrastructure from Telegram Admin Ops to showcase cryptographic single-use nonce hashing, timing-safe webhook verification, and cross-channel SSE login.',
      uk: 'Перевикористовує наявну інфраструктуру @GreatestWorkfolioBot із Telegram Admin Ops для демонстрації криптографічного хешування одноразових nonce, timing-safe перевірки webhook та крос-канального входу через SSE.',
      ru: 'Переиспользует уже подключённого бота @GreatestWorkfolioBot из Telegram Admin Ops для демонстрации одноразовых хэшированных nonce-токенов, timing-safe проверки webhook и бесшовного входа по SSE.',
    },
    pros: {
      en: [
        'Demonstrates real-world webhook security (X-Telegram-Bot-Api-Secret-Token via timingSafeEqual) + hashed DB nonces',
        'Natural opt-in channel for sending recruiters the PDF CV and explored architecture recap in one click',
      ],
      uk: [
        'Практична демонстрація безпеки webhook (X-Telegram-Bot-Api-Secret-Token через timingSafeEqual) та хешованих nonce у БД',
        'Зручний opt-in канал для миттєвої доставки рекрутеру PDF CV та списку досліджених систем',
      ],
      ru: [
        'Практическая демонстрация защиты webhook (X-Telegram-Bot-Api-Secret-Token через timingSafeEqual) и хэшированных nonce в БД',
        'Удобный opt-in канал для доставки рекрутеру PDF CV и отчёта по изученным подсистемам в 1 клик',
      ],
    },
    constraints: {
      en: [
        'Telegram API forbids bots from messaging uninitiated users by phone — requires Deep Link click or QR scan on desktop',
        'Must remain capability-gated when TELEGRAM_BOT_TOKEN is unset in local demos',
      ],
      uk: [
        'Telegram API забороняє боту писати першим за номером телефону — потрібен перехід за Deep Link або QR-код на десктопі',
        'Має лишатися capability-gated за відсутності TELEGRAM_BOT_TOKEN у локальних демо',
      ],
      ru: [
        'Telegram API запрещает боту писать первым по телефону — нужен переход по Deep Link или QR-код на десктопе',
        'Должен оставаться capability-gated при отсутствии TELEGRAM_BOT_TOKEN в локальных демо',
      ],
    },
  },
  {
    id: 'nestjs-mcp-zero-cost-server',
    status: 'evaluating',
    kind: 'architecture',
    priority: 'P2',
    effort: 'S',
    title: {
      en: 'Read-Only @nestjs/mcp Portfolio Context Server ($0 Token Cost)',
      uk: 'Read-Only MCP-сервер портфоліо на @nestjs/mcp ($0 за токени)',
      ru: 'Read-Only MCP-сервер портфолио на @nestjs/mcp ($0 за токены)',
    },
    summary: {
      en: `Expose the ${TECH_RADAR_COUNT} ADRs, commercial CV timeline, and public this-project MDX summaries via @nestjs/mcp (Streamable HTTP) in apps/api so reviewing CTOs can connect Cursor or Claude Desktop directly to the API.`,
      uk: `Відкрити ${TECH_RADAR_COUNT} ADR, комерційний досвід із CV та публічні резюме this-project як MCP-ресурси через @nestjs/mcp (Streamable HTTP), щоб CTO міг підключити Cursor або Claude прямо до нашого API.`,
      ru: `Отдавать ${TECH_RADAR_COUNT} ADR, коммерческий опыт из CV и публичные резюме this-project как MCP-ресурсы через @nestjs/mcp (Streamable HTTP), чтобы тимлид мог подключить Cursor или Claude к нашему API.`,
    },
    rationale: {
      en: 'Unlike a hosted LLM endpoint, @nestjs/mcp costs $0 in server inference tokens (generation runs inside the reviewer client) and directly reuses our @repo/shared-schemas Zod contracts and live Redis Lua rate limiter.',
      uk: 'На відміну від серверного LLM-ендпоінта, @nestjs/mcp коштує $0 серверних токенів (генерацію оплачує клієнт рев’юера) та напряму перевикористовує наші Zod-контракти й живий Redis Lua rate limiter.',
      ru: 'В отличие от серверного LLM-эндпоинта, @nestjs/mcp стоит $0 серверных токенов (генерацию выполняет сам Cursor/Claude ревьюера) и напрямую переиспользует наши Zod-контракты и готовый Redis Lua rate limiter.',
    },
    pros: {
      en: [
        '$0 ongoing LLM API cost — zero server inference keys required',
        'Demonstrates cutting-edge NestJS 12 MCP ecosystem mastery in live technical interviews',
      ],
      uk: [
        '$0 витрат на LLM API — сервер взагалі не потребує ключів моделей',
        'Наочна демонстрація володіння сучасною екосистемою NestJS 12 MCP на співбесіді',
      ],
      ru: [
        '$0 расходов на LLM API — серверу вообще не нужны ключи моделей',
        'Яркая демонстрация владения современной экосистемой NestJS 12 MCP для техлида/CTO',
      ],
    },
    constraints: {
      en: [
        `Protected by our existing Redis Lua @nestjs/throttler with hard per-IP quotas (20 req/min), bounded Zod limits (limit <= ${TECH_RADAR_COUNT}), and strict isolation of protected KB notes and ADMIN-only data.`,
      ],
      uk: [
        `Захищено наявним Redis Lua @nestjs/throttler із жорсткими лімітами за IP (20 req/хв), верхніми межами в Zod (limit <= ${TECH_RADAR_COUNT}) та ізоляцією захищених статей БЗ й ADMIN-даних.`,
      ],
      ru: [
        `Защищён готовым Redis Lua @nestjs/throttler с жёсткими лимитами по IP (20 req/мин), границами в Zod (limit <= ${TECH_RADAR_COUNT}) и изоляцией закрытых статей БЗ и ADMIN-данных.`,
      ],
    },
  },

  // =========================================================================
  // DEFERRED (Conscious Engineering Trade-offs)
  // =========================================================================
  {
    id: 'headless-cms-vs-git-mdx',
    status: 'deferred',
    kind: 'architecture',
    priority: 'P3',
    effort: 'L',
    title: {
      en: 'DB-Backed Knowledge Base CMS (PostgreSQL tsvector / R2) vs Git + Zero-Eval HAST SSG',
      uk: 'CMS-бекенд Бази Знань (PostgreSQL tsvector / R2) проти Git + Zero-Eval HAST SSG',
      ru: 'CMS-бэкенд Базы Знаний (PostgreSQL tsvector / R2) против Git + Zero-Eval HAST SSG',
    },
    summary: {
      en: 'Consciously deferred migrating article storage from Git-tracked .mdx files (~430 KB per locale) to PostgreSQL metadata entities + R2 storage until the catalog scales past 500–1,000 notes.',
      uk: 'Свідомо відкладено перенесення статей із Git-файлів .mdx (~430 КБ на локаль) у PostgreSQL + R2 до зростання каталогу понад 500–1 000 нотаток.',
      ru: 'Осознанно отложен перенос хранения статей из Git-файлов .mdx (~430 КБ на локаль) в PostgreSQL + R2 до роста каталога свыше 500–1 000 заметок.',
    },
    rationale: {
      en: 'Git + Zero-Eval HAST SSG currently delivers 0ms TTFB, atomic PR code reviews, zero Neon Scale-to-Zero wakeups, and $0 infra cost. Re-scoped DB indexing (Postgres tsvector + GIN) only becomes worthwhile for paragraph-level RBAC search at scale.',
      uk: 'Git + Zero-Eval HAST SSG зараз дає 0 мс TTFB, атомарні PR-рев’ю, нуль пробуджень Neon Scale-to-Zero і $0 інфраструктурної вартості. БД-індекс (tsvector + GIN) виправданий лише при пошуку за абзацами на масштабі.',
      ru: 'Git + Zero-Eval HAST SSG сейчас даёт 0 мс TTFB, атомарные PR-ревью, ноль пробуждений Neon Scale-to-Zero и $0 стоимости. Индекс в БД (tsvector + GIN) оправдан только для полнотекстового поиска с RBAC на большом масштабе.',
    },
    pros: {
      en: [
        'Unlocks Fullstack SQL pagination (useInfiniteQuery -> NestJS 12 -> Prisma 7) and publishing without web rebuilds',
        'Natural fit once notes exceed 500+ files or require multi-author editorial workflows',
      ],
      uk: [
        'Відкриває Fullstack SQL-пагінацію (useInfiniteQuery -> NestJS 12 -> Prisma 7) та публікацію без перезбірки фронтенду',
        'Оптимальний крок після 500+ статей або при появі кількох авторів',
      ],
      ru: [
        'Открывает Fullstack SQL-пагинацию (useInfiniteQuery -> NestJS 12 -> Prisma 7) и публикацию без пересборки фронтенда',
        'Рациональный шаг при росте базы свыше 500+ файлов или работе нескольких авторов',
      ],
    },
    constraints: {
      en: [
        'Adds Neon DB wakeups, HAST cache invalidation complexity, and migration overhead for ~430 KB/locale of static content',
        'First intermediate step at scale would be On-Demand ISR before moving bodies out of Git',
      ],
      uk: [
        'Додає зайві пробудження Neon DB, складність інвалідації HAST-кешу й міграцій для ~430 КБ/локаль статики',
        'Першим проміжним кроком при масштабуванні стане On-Demand ISR, а не відмова від Git',
      ],
      ru: [
        'Добавляет пробуждения Neon DB, сложность инвалидации HAST-кэша и миграции ради ~430 КБ/локаль статики',
        'Первым промежуточным шагом при росте станет On-Demand ISR до выноса текстов из Git',
      ],
    },
  },
  {
    id: 'ai-rag-chat-vs-cmdk',
    status: 'deferred',
    kind: 'idea',
    priority: 'P3',
    effort: 'L',
    title: {
      en: 'Paid @nestjs/ai Agent ("Ask My CV / Second Brain" with Tool Calling) vs Free-Tier Gateway',
      uk: 'Платний агент на @nestjs/ai («Запитай моє CV» із Tool Calling) проти Free-Tier шлюзу',
      ru: 'Платный агент на @nestjs/ai («Спроси моё CV» с Tool Calling) против Free-Tier шлюза',
    },
    summary: {
      en: 'Conversational LLM agent built on @nestjs/ai (AiModule.forRoot, @AgentFunction + Zod, proprietary model fallbacks) consciously deferred beyond our shipped $0/mo read-only AI Gateway.',
      uk: 'Діалоговий LLM-агент на базі @nestjs/ai (AiModule.forRoot, @AgentFunction + Zod, платні моделі) свідомо відкладено поверх уже реалізованого $0/міс read-only AI-шлюзу.',
      ru: 'Диалоговый LLM-агент на базе @nestjs/ai (AiModule.forRoot, @AgentFunction + Zod, платные модели) осознанно отложен поверх уже реализованного $0/мес read-only AI-шлюза.',
    },
    rationale: {
      en: 'The public $0/mo read-only concierge is shipped via zero-dep Native fetch, whereas paid @nestjs/ai agents (generateObject curation pipelines, @AgentFunction RBAC tools, proprietary APIs) remain deferred until a commercial product warrants recurring token spend (blueprint: nestjs/ai-mcp/nestjs-ai-enterprise-blueprint).',
      uk: 'Публічний $0/міс read-only консьєрж уже реалізовано на zero-dep Native fetch, а платні агенти на @nestjs/ai (generateObject пайплайни, @AgentFunction RBAC-інструменти, комерційні API) відкладено до продуктового сценарію (blueprint: nestjs/ai-mcp/nestjs-ai-enterprise-blueprint).',
      ru: 'Публичный $0/мес read-only консьерж уже реализован на zero-dep Native fetch, а платные агенты на @nestjs/ai (generateObject пайплайны, @AgentFunction RBAC-инструменты, платные API) отложены до коммерческого сценария (blueprint: nestjs/ai-mcp/nestjs-ai-enterprise-blueprint).',
    },
    pros: {
      en: [
        'AiModule natively enforces maxOutputTokens, pricing tracking, and multi-vendor proprietary fallbacks',
        'Structured Output curation unlocks automated news/digest pipelines when budgets allow',
      ],
      uk: [
        'AiModule із коробки контролює maxOutputTokens, вартість запиту та фолбеки пропрієтарних моделей',
        'Structured Output відкриває пайплайни автокурації новин і дайджестів при наявності бюджету',
      ],
      ru: [
        'AiModule из коробки даёт контроль maxOutputTokens, подсчёт цены и фолбэки проприетарных моделей',
        'Structured Output открывает пайплайны автокурации новостей и дайджестов при наличии бюджета',
      ],
    },
    constraints: {
      en: [
        'Requires recurring paid LLM token budget, stricter prompt-injection defenses for tool calling, and adds SDK churn',
      ],
      uk: [
        'Вимагає постійного бюджету на платні токени LLM, жорсткого захисту від prompt-injection для tool calling та додає SDK churn',
      ],
      ru: [
        'Требует постоянного бюджета на платные токены LLM, жёсткой защиты от prompt-injection для tool calling и добавляет SDK churn',
      ],
    },
  },

  // =========================================================================
  // SHIPPED FOUNDATION (Live in Production Baseline v1.2.0)
  // =========================================================================
  {
    id: 'interactive-engineering-lab',
    status: 'shipped',
    kind: 'architecture',
    priority: 'P1',
    effort: 'L',
    title: {
      en: 'Interactive Engineering Lab (/[locale]/lab — 5 Live Sandboxes incl. XYFlow Architecture DAG)',
      uk: 'Інтерактивна Engineering Lab (/[locale]/lab — 5 живих пісочниць, включно з XYFlow DAG)',
      ru: 'Интерактивная Engineering Lab (/[locale]/lab — 5 живых песочниц, включая XYFlow DAG)',
    },
    summary: {
      en: 'Dedicated Edge-protected lab workspace (0 KB leaked into /knowledge-base) housing 5 isolated sandboxes: XYFlow Architecture DAG, Redis Playground, High-Load Storefront (Web Worker + Transferable Int32Array + virtual table + Single-Flight Stampede probe), RWA On-Chain D3.js Explorer, and React 19 Compiler simulator with bidirectional KB ↔ Lab sync.',
      uk: 'Виділений захищений простір лабораторії (0 КБ у /knowledge-base) із 5 ізольованими пісочницями: XYFlow Architecture DAG, Redis Playground, High-Load Storefront (Web Worker + Transferable Int32Array + віртуальна таблиця + Single-Flight Stampede probe), RWA On-Chain D3.js Explorer та симулятор React 19 Compiler зі зв’язком KB ↔ Lab.',
      ru: 'Выделенное защищённое пространство лаборатории (0 КБ утечек в /knowledge-base) с 5 изолированными песочницами: XYFlow Architecture DAG, Redis Playground, High-Load Storefront (Web Worker + Transferable Int32Array + виртуальная таблица + Single-Flight Stampede probe), RWA On-Chain D3.js Explorer и симулятор React 19 Compiler со связью KB ↔ Lab.',
    },
    rationale: {
      en: 'Directly proves commercial experience in XYFlow, D3.js, high-load catalogs, and backend caching in isolated lazy-loaded sandboxes while keeping public pages and MDX articles ultra-fast.',
      uk: 'Напряму підтверджує комерційний досвід з XYFlow, D3.js, високонавантаженими каталогами та бекенд-кешуванням в ізольованих lazy-пісочницях без уповільнення публічних сторінок і статей.',
      ru: 'Напрямую подтверждает коммерческий опыт с XYFlow, D3.js, высоконагруженными каталогами и бэкенд-кэшированием в изолированных lazy-песочницах без утяжеления публичных страниц и статей.',
    },
    pros: {
      en: [
        'FSD Slice Group isolation (features/interactive-labs/<slug>/), Zero-JS <LabGuideAccordion />, and verified KB ↔ Lab cross-links',
        'Heavy canvases (@xyflow/react, D3.js) load strictly via next/dynamic({ ssr: false }) inside each sandbox route',
      ],
      uk: [
        'Вертикальна ізоляція FSD Slice Group, Zero-JS <LabGuideAccordion /> та тестовані зв’язки KB ↔ Lab',
        'Важкі полотна (@xyflow/react, D3.js) вантажаться суворо через next/dynamic({ ssr: false }) усередині маршруту стенду',
      ],
      ru: [
        'Вертикальная изоляция FSD Slice Group, Zero-JS <LabGuideAccordion /> и тестируемые связи KB ↔ Lab',
        'Тяжёлые холсты (@xyflow/react, D3.js) грузятся строго через next/dynamic({ ssr: false }) внутри маршрута стенда',
      ],
    },
    constraints: {
      en: [
        'Gated behind Edge Web Crypto JWT authentication to protect live backend benchmark endpoints (/api/lab/*) from anonymous load',
      ],
      uk: [
        'Закрито за Edge Web Crypto JWT для захисту живих бекенд-бенчмарків (/api/lab/*) від анонімного навантаження',
      ],
      ru: ['Закрыто за Edge Web Crypto JWT для защиты живых бэкенд-бенчмарков (/api/lab/*) от анонимной нагрузки'],
    },
  },
  {
    id: 'provider-agnostic-ai-assistant',
    status: 'shipped',
    kind: 'architecture',
    priority: 'P1',
    effort: 'L',
    title: {
      en: 'Provider-Agnostic Free-Tier Workfolio AI Assistant ($0/mo, 4 Cloud Waves + Anti-VPN)',
      uk: 'Провайдер-незалежний Free-Tier AI-асистент Workfolio ($0/міс, 4 хмарні хвилі + Anti-VPN)',
      ru: 'Провайдер-независимый Free-Tier AI-ассистент Workfolio ($0/мес, 4 облачные волны + Anti-VPN)',
    },
    summary: {
      en: 'Zero-dependency Strategy Pattern AI Gateway across Groq, OpenRouter :free, Cloudflare Workers AI, NVIDIA NIM (all 4 cloud waves live in production), and LocalFallbackAdapter with KV-prefix MiniSearch BM25 grounding, 3-tier caching, 6-key Lua anti-VPN quotas, Turnstile, and minimalist non-modal UI.',
      uk: 'Zero-dependency Strategy Pattern AI Gateway поверх Groq, OpenRouter :free, Cloudflare Workers AI, NVIDIA NIM (усі 4 хмарні хвилі активні в проді) та LocalFallbackAdapter із KV-prefix MiniSearch BM25 grounding, 3-рівневим кешем, 6-ключовим Lua anti-VPN, Turnstile та мінімалістичним UI.',
      ru: 'Zero-dependency Strategy Pattern AI Gateway поверх Groq, OpenRouter :free, Cloudflare Workers AI, NVIDIA NIM (все 4 облачные волны активны в проде) и LocalFallbackAdapter с KV-prefix MiniSearch BM25 grounding, 3-уровневым кэшем, 6-ключевым Lua anti-VPN, Turnstile и минималистичным UI.',
    },
    rationale: {
      en: 'Delivers natural-language Q&A on public routes with strictly $0/mo card-free cloud math while isolating protected KB content and avoiding @nestjs/ai dependency churn for a read-only OpenAI-compatible surface.',
      uk: 'Дає відповіді природною мовою на публічних маршрутах зі строгою математикою $0/міс без карток, ізолюючи закриті статті БЗ та уникаючи зайвого SDK churn для read-only OpenAI-сумісного шлюзу.',
      ru: 'Даёт ответы естественным языком на публичных маршрутах со строгой математикой $0/мес без привязанных карт, изолируя закрытые статьи БЗ и избегая лишнего SDK churn для read-only OpenAI-совместимого шлюза.',
    },
    pros: {
      en: [
        'Zero credit cards attached + hard 180/day global circuit breaker + Tier 0 curated starters at 0 tokens',
        '4-layer anti-VPN (HttpOnly kb_ai_guest_id cookie, capability-gated Turnstile, OTP/OAuth +7 bonus, 25/day IP umbrella)',
      ],
      uk: [
        'Нуль прив’язаних карток + глобальний вимикач 180/день + готові відповіді Tier 0 за 0 токенів',
        '4-шаровий anti-VPN (HttpOnly кука kb_ai_guest_id, capability-gated Turnstile, OTP/OAuth +7 бонус, 25/день на IP)',
      ],
      ru: [
        'Ноль привязанных карт + глобальный выключатель 180/день + готовые ответы Tier 0 за 0 токенів',
        '4-слойный anti-VPN (HttpOnly кука kb_ai_guest_id, capability-gated Turnstile, OTP/OAuth +7 бонус, 25/день на IP)',
      ],
    },
    constraints: {
      en: [
        'Strictly read-only public CV/ADR grounding — never exposes JWT-protected MDX notes or executes tool calls',
        'Upstream free-tier RPM/non-commercial quotas are shielded by per-provider circuit breakers (60s transient / 15m fatal) with automatic failover to LocalDeterministicAdapter',
      ],
      uk: [
        'Суворо read-only grounding по публічних CV/ADR — не розкриває захищені MDX-нотатки й не виконує tool calling',
        'Ліміти безкоштовних тарифів (RPM / некомерційні квоти) захищено circuit breaker (60с тимчасові / 15хв фатальні) з авто-фолбеком до LocalDeterministicAdapter',
      ],
      ru: [
        'Строго read-only grounding по публичным CV/ADR — не раскрывает защищённые MDX-заметки и не выполняет tool calling',
        'Лимиты бесплатных тарифов (RPM / некоммерческие квоты) прикрыты circuit breaker (60с временные / 15м фатальные) с авто-фолбэком на LocalDeterministicAdapter',
      ],
    },
  },
  {
    id: 'jwt-access-refresh-rotation',
    status: 'shipped',
    kind: 'architecture',
    priority: 'P1',
    effort: 'M',
    title: {
      en: 'Full Auth: scrypt + OTP, Dual-Token JWT Rotation & Google / GitHub OAuth PKCE',
      uk: 'Full Auth: scrypt + OTP, ротація Dual-Token JWT та Google / GitHub OAuth PKCE',
      ru: 'Full Auth: scrypt + OTP, ротация Dual-Token JWT и Google / GitHub OAuth PKCE',
    },
    summary: {
      en: 'Shipped complete production auth combining async scrypt, 6-digit OTP verification (HTTPS Brevo MailModule), server-side Google OIDC & GitHub OAuth (PKCE S256 + Safe Account Linking), 15m zero-PII Access JWT verified at the Edge, and atomic Lua-rotated 7d HttpOnly Refresh tokens with Reuse Detection.',
      uk: 'Реалізовано повну продакшен-автентифікацію: async scrypt, 6-значний OTP (HTTPS Brevo MailModule), серверні Google OIDC та GitHub OAuth (PKCE S256 + Safe Account Linking), 15m zero-PII Access JWT на Edge та атомарну Lua-ротацію 7d HttpOnly Refresh-токенів із Reuse Detection.',
      ru: 'Реализована полная продакшен-аутентификация: async scrypt, 6-значный OTP (HTTPS Brevo MailModule), серверные Google OIDC и GitHub OAuth (PKCE S256 + Safe Account Linking), 15m zero-PII Access JWT на Edge и атомарную Lua-ротацию 7d HttpOnly Refresh-токенов с Reuse Detection.',
    },
    rationale: {
      en: 'Stateless 15m Access JWTs verify in <1ms at the Edge without DB latency, while path-scoped (/api/auth) 7d Refresh rotation with Reuse Detection, Edge Proxy Silent Refresh, and Zero-SQL Redis revocation markers enable instant logout and account-compromise defense.',
      uk: 'Короткоживучий 15m Access JWT перевіряється на Edge за <1 мс без запитів до БД, а ротація 7d Refresh (/api/auth) із Reuse Detection, Edge Proxy Silent Refresh та Zero-SQL мітками в Redis забезпечує миттєве відкликання сесій.',
      ru: 'Короткоживущий 15m Access JWT проверяется на Edge за <1 мс без походов в БД, а ротация 7d Refresh (/api/auth) с Reuse Detection, Edge Proxy Silent Refresh и Zero-SQL метками в Redis обеспечивает мгновенный отзыв сессий.',
    },
    pros: {
      en: [
        '1-click Google & GitHub OAuth PKCE S256 + single-use Redis GETDEL state + Safe Account Linking',
        'Sub-millisecond Edge checks + single-flight navigator.locks silent refresh + instant server-side revocation',
      ],
      uk: [
        'Вхід в 1 клік Google & GitHub OAuth PKCE S256 + одноразовий Redis GETDEL state + Safe Account Linking',
        'Субмілісекундна перевірка на Edge + single-flight navigator.locks silent refresh + миттєве відкликання сесій',
      ],
      ru: [
        'Вход в 1 клик Google & GitHub OAuth PKCE S256 + одноразовый Redis GETDEL state + Safe Account Linking',
        'Субмиллисекундная проверка на Edge + single-flight navigator.locks silent refresh + мгновенный отзыв сессий',
      ],
    },
    constraints: {
      en: [
        'Edge Proxy verifies HS256 signature & expiry locally (up to a 15m window for RSC shells), while protected API calls check Redis revocation immediately',
      ],
      uk: [
        'Edge Proxy перевіряє підпис HS256 і exp локально (вікно до 15 хв для RSC-сторінок), тоді як захищені API-виклики одразу перевіряють відкликання в Redis',
      ],
      ru: [
        'Edge Proxy проверяет подпись HS256 и exp локально (окно до 15 мин для RSC-страниц), тогда как защищённые API-вызовы мгновенно проверяют отзыв в Redis',
      ],
    },
  },
  {
    id: 'playwright-vitest-ci',
    status: 'shipped',
    kind: 'devops',
    priority: 'P1',
    effort: 'M',
    title: {
      en: '4-Tier Testing Pyramid (Vitest + MSW + Supertest + Live DB + Playwright E2E) in CI',
      uk: '4-рівнева піраміда тестування (Vitest + MSW + Supertest + Live DB + Playwright E2E) у CI',
      ru: '4-уровневая пирамида тестирования (Vitest + MSW + Supertest + Live DB + Playwright E2E) в CI',
    },
    summary: {
      en: 'Shipped full automated QA across the monorepo: Vitest unit & MSW v3 integration tests (all workspaces, SWC ESM for NestJS), NestJS Supertest HTTP E2E, live PostgreSQL 16 + Redis 7 db-integration suite, and Playwright POM E2E against production builds.',
      uk: 'Впроваджено автоматизовану піраміду QA у монорепозиторії: unit та MSW v3 integration-тести на Vitest (усі воркспейси, SWC ESM для NestJS), NestJS Supertest HTTP E2E, живий db-integration набір PostgreSQL 16 + Redis 7 та Playwright POM E2E проти prod-збірок.',
      ru: 'Внедрена автоматизированная пирамида QA в монорепозитории: unit- и MSW v3 integration-тесты на Vitest (все воркспейсы, SWC ESM для NestJS), NestJS Supertest HTTP E2E, живой db-integration набор PostgreSQL 16 + Redis 7 и Playwright POM E2E против prod-сборок.',
    },
    rationale: {
      en: 'Replaces Jest/ts-jest (incompatible with TypeScript 7 & NestJS 12 ESM) with Vitest + unplugin-swc, pairs network-boundary MSW mocking with real Supertest & live Postgres/Redis checks, and locks in RBAC Auth Gate & /system-status pagination via Playwright.',
      uk: 'Замінює Jest/ts-jest (несумісні з TypeScript 7 та NestJS 12 ESM) на Vitest + unplugin-swc, поєднує MSW з живими Supertest та Postgres/Redis перевірками й фіксує RBAC Auth Gate та пагінацію через Playwright.',
      ru: 'Заменяет Jest/ts-jest (несовместимые с TypeScript 7 и NestJS 12 ESM) на связку Vitest + unplugin-swc, соединяет MSW с реальными Supertest и Postgres/Redis проверками и защищает RBAC Auth Gate и пагинацию через Playwright.',
    },
    pros: {
      en: [
        '4 automated tiers wired into GitHub Actions CI (--affected on PR) plus V8 coverage and Vitest UI (:5124)',
        'Includes automated guard tests for @repo/ui hygiene, AGENTS.md budget/paths, i18n key parity, and KB ↔ Lab sync',
      ],
      uk: [
        '4 автоматизовані рівні у GitHub Actions CI (--affected на PR), V8 coverage та Vitest UI (:5124)',
        'Включає автоматичні guard-тести для гігієни @repo/ui, AGENTS.md, паритету i18n і зв’язків KB ↔ Lab',
      ],
      ru: [
        '4 автоматизированных уровня в GitHub Actions CI (--affected на PR), V8 coverage и Vitest UI (:5124)',
        'Включает автоматические guard-тесты гигиены @repo/ui, AGENTS.md, паритета i18n и связей KB ↔ Lab',
      ],
    },
    constraints: {
      en: [
        'Live db-integration suite runs against dedicated PostgreSQL 16 & Redis 7 services in CI (and locally via Docker)',
      ],
      uk: [
        'Живий набір db-integration виконується проти виділених сервісів PostgreSQL 16 та Redis 7 у CI (і локально через Docker)',
      ],
      ru: [
        'Живой набор db-integration выполняется против выделенных сервисов PostgreSQL 16 и Redis 7 в CI (и локально через Docker)',
      ],
    },
  },
  {
    id: 'editorial-visual-redesign',
    status: 'shipped',
    kind: 'ui-ux',
    priority: 'P1',
    effort: 'M',
    title: {
      en: 'Editorial Mobile-First Visual Design System (19/19 @repo/ui + Storybook 11)',
      uk: 'Авторська Mobile-First редакційна дизайн-система (19/19 @repo/ui + Storybook 11)',
      ru: 'Авторская Mobile-First редакционная дизайн-система (19/19 @repo/ui + Storybook 11)',
    },
    summary: {
      en: 'Shipped a cohesive editorial visual identity and calm hairline layout rhythm on top of Tailwind v4 2D token palettes, self-hosted Lora + Inter + JetBrains Mono typography, WCAG AA brand accent tokens, and 19/19 @repo/ui primitives with 100% Storybook 11 coverage.',
      uk: 'Реалізовано авторську редакційну візуальну мову та спокійний hairline-ритм поверх 2D-палітр Tailwind v4, self-hosted шрифтів Lora + Inter + JetBrains Mono, WCAG AA токенів акценту та 19/19 примітивів @repo/ui зі 100% покриттям Storybook 11.',
      ru: 'Реализован авторский редакционный визуальный язык и спокойный hairline-ритм поверх 2D-палитр Tailwind v4, self-hosted шрифтов Lora + Inter + JetBrains Mono, WCAG AA токенов акцента и 19/19 примитивов @repo/ui со 100% покрытием Storybook 11.',
    },
    rationale: {
      en: 'Built on top of Tailwind v4, CSS-first palettes, Storybook 11 (100% coverage, 19/19 primitives), and isolated MDX/Auth primitives so visual craft, hierarchy, and mobile ergonomics evolve cleanly without touching state or routing.',
      uk: 'Побудовано поверх Tailwind v4, 2D-палітр, Storybook 11 (100% покриття, 19/19 примітивів) та ізольованого ядра MDX/Auth, завдяки чому візуальна якість і мобільна ергономіка розвиваються без переписування бізнес-логіки.',
      ru: 'Построено поверх Tailwind v4, 2D-палитр, Storybook 11 (100% покрытие, 19/19 примитивов) и изолированного ядра MDX/Auth, благодаря чему визуальный вкус и мобильная эргономика развиваются без правок бизнес-логики.',
    },
    pros: {
      en: [
        'Original editorial craftsmanship instead of generic template cards',
        'Zero risk of breaking routing, i18n, or MDX rendering because business logic is already isolated',
      ],
      uk: [
        'Оригінальний авторський дизайн замість шаблонних карток',
        'Нульовий ризик зламати роутинг, i18n чи MDX-парсер завдяки вже ізольованій логіці',
      ],
      ru: [
        'Самобытный авторский дизайн вместо типовых шаблонных карточек',
        'Нулевой риск сломать роутинг, i18n или MDX-движок благодаря уже изолированной бизнес-логике',
      ],
    },
    constraints: {
      en: [
        'Requires strict contrast tuning across all 6 Light/Dark x Warm Paper/Graphite/Sepia combinations',
        'Interactive D3.js and TanStack Table views must remain scannable on 360px smartphones',
      ],
      uk: [
        'Потребує ретельного калібрування контрасту для всіх 6 комбінацій Light/Dark x Warm Paper/Graphite/Sepia',
        'Графи D3.js і таблиця TanStack Table мають лишатися зручними на екранах 360px',
      ],
      ru: [
        'Требует калибровки контраста сразу для всех 6 комбинаций Light/Dark x Warm Paper/Graphite/Sepia',
        'Интерактивные графы D3.js и таблица TanStack Table должны оставаться читаемыми на смартфонах 360px',
      ],
    },
  },
  {
    id: 'redis-upstash-lua-layer',
    status: 'shipped',
    kind: 'architecture',
    priority: 'P1',
    effort: 'M',
    title: {
      en: 'Production Redis Layer (Upstash EU + ioredis: Atomic Lua, Cache-Aside & Zero-SQL Revocation)',
      uk: 'Продакшен-шар Redis (Upstash EU + ioredis: атомарний Lua, Cache-Aside і Zero-SQL відкликання)',
      ru: 'Продакшен-слой Redis (Upstash EU + ioredis: атомарный Lua, Cache-Aside и Zero-SQL отзыв)',
    },
    summary: {
      en: 'Global RedisModule built with ConfigurableModuleBuilder over TLS rediss:// (enableOfflineQueue: false) delivering atomic Lua RedisThrottlerStorage, Cache-Aside (±10% TTL jitter + O(1) versioned invalidation), SET NX dedup, Sorted Sets Leaderboard, Zero-SQL session revocation, and bounded In-Memory fallback.',
      uk: 'Глобальний RedisModule на ConfigurableModuleBuilder поверх TLS rediss:// (enableOfflineQueue: false): атомарний Lua RedisThrottlerStorage, Cache-Aside (±10% TTL jitter + O(1) versioned invalidation), SET NX дедуплікація, Sorted Sets лідерборд, Zero-SQL відкликання сесій та обмежений In-Memory fallback.',
      ru: 'Глобальный RedisModule на ConfigurableModuleBuilder поверх TLS rediss:// (enableOfflineQueue: false): атомарный Lua RedisThrottlerStorage, Cache-Aside (±10% TTL jitter + O(1) versioned invalidation), SET NX дедупликация, Sorted Sets лидерборд, Zero-SQL отзыв сессий и ограниченный In-Memory fallback.',
    },
    rationale: {
      en: 'Native ioredis over RESP TCP/TLS avoids vendor lock-in between local Docker redis:7-alpine and Upstash EU while executing rate-limit and token-rotation Lua scripts atomically in 1 RTT without TOCTOU races.',
      uk: 'Нативний ioredis по RESP TCP/TLS прибирає vendor lock-in між локальним Docker redis:7-alpine та Upstash EU і виконує Lua-скрипти лімітів та ротації токенів атомарно за 1 RTT без гонок TOCTOU.',
      ru: 'Нативный ioredis по RESP TCP/TLS убирает vendor lock-in между локальным Docker redis:7-alpine и Upstash EU и исполняет Lua-скрипты лимитов и ротации токенов атомарно за 1 RTT без гонок TOCTOU.',
    },
    pros: {
      en: [
        'Atomic 1-RTT Lua rate limiting, refresh-token rotation with Reuse Detection, and single-use OAuth PKCE state (GETDEL)',
        'Fail-fast degradation to bounded In-Memory stores keeps the API healthy even when Redis is unreachable',
      ],
      uk: [
        'Атомарні 1-RTT Lua ліміти, ротація refresh-токенів із Reuse Detection та одноразовий OAuth PKCE state (GETDEL)',
        'Fail-fast деградація в обмежені In-Memory сховища зберігає працездатність API навіть без Redis',
      ],
      ru: [
        'Атомарные 1-RTT Lua лимиты, ротация refresh-токенов с Reuse Detection и одноразовый OAuth PKCE state (GETDEL)',
        'Fail-fast деградация в ограниченные In-Memory хранилища сохраняет работу API даже без Redis',
      ],
    },
    constraints: {
      en: [
        'Anti-cache-flooding guard limits cached knowledge pagination to offset <= 200 to protect Upstash Free memory and command quotas',
      ],
      uk: [
        'Захист від Cache Flooding обмежує кешовану пагінацію статей межею offset <= 200 для економії квот Upstash Free',
      ],
      ru: [
        'Защита от Cache Flooding ограничивает кэшируемую пагинацию статей пределом offset <= 200 ради экономии квот Upstash Free',
      ],
    },
  },
  {
    id: 'fullstack-observability-zero-dollar-cloud',
    status: 'shipped',
    kind: 'devops',
    priority: 'P1',
    effort: 'M',
    title: {
      en: 'Fullstack Production Observability (Sentry v11 + PostHog EU + Telegram Ops) & $0/mo EU Cloud',
      uk: 'Fullstack Observability (Sentry v11 + PostHog EU + Telegram Ops) і $0/міс EU Cloud',
      ru: 'Fullstack Observability (Sentry v11 + PostHog EU + Telegram Ops) и $0/мес EU Cloud',
    },
    summary: {
      en: 'Shipped same-origin AdBlock tunnels (/monitoring & /ingest), dual-layer PII/secret scrubbing, signed HMAC-SHA256 webhooks (/api/webhooks/{sentry,posthog}) routing to Telegram Admin Ops, and the live $0/mo EU Frankfurt cloud stack (Vercel Hobby + Render Free + Neon Postgres 18 + Upstash EU) with 0 SQL / 0 Redis @SkipThrottle() /api/health keep-alive.',
      uk: 'Впроваджено same-origin тунелі проти AdBlock (/monitoring і /ingest), двошарове очищення PII/секретів, підписані HMAC-SHA256 вебхуки (/api/webhooks/{sentry,posthog}) у Telegram Admin Ops та живий $0/міс EU Frankfurt стек (Vercel Hobby + Render Free + Neon Postgres 18 + Upstash EU) із 0 SQL / 0 Redis @SkipThrottle() /api/health.',
      ru: 'Внедрены same-origin туннели против AdBlock (/monitoring и /ingest), двухслойная очистка PII/секретов, подписанные HMAC-SHA256 вебхуки (/api/webhooks/{sentry,posthog}) в Telegram Admin Ops и живой $0/мес EU Frankfurt стек (Vercel Hobby + Render Free + Neon Postgres 18 + Upstash EU) с 0 SQL / 0 Redis @SkipThrottle() /api/health.',
    },
    rationale: {
      en: 'Provides full production error tracing, session replays, and instant Telegram incident alerts strictly within $0/mo card-free cloud quotas while avoiding telemetry loss to ad blockers.',
      uk: 'Забезпечує трасування помилок, session replays та миттєві сповіщення про інциденти в Telegram строго в межах $0/міс без прив’язаних карток і без втрати телеметрії через AdBlock.',
      ru: 'Даёт полноценный трейсинг ошибок, session replays и мгновенные алерты об инцидентах в Telegram строго в рамках $0/мес без привязанных карт и без потерь телеметрии из-за AdBlock.',
    },
    pros: {
      en: [
        '5xx-only Sentry filtering with bare API-key prefix scrubbing + PostHog Session Replay cross-links',
        'GET /api/health executes 0 SQL and 0 Redis commands so 10m keep-alive probes burn zero Neon/Upstash quotas',
      ],
      uk: [
        'Фільтрація Sentry лише для 5xx із очищенням префіксів API-ключів та посиланнями на PostHog Session Replay',
        'GET /api/health виконує 0 SQL і 0 Redis запитів — пінги кожні 10 хв не витрачають квоти Neon та Upstash',
      ],
      ru: [
        'Фильтрация Sentry только для 5xx с очисткой префиксов API-ключей и ссылками на PostHog Session Replay',
        'GET /api/health делает 0 SQL и 0 Redis запросов — пинги каждые 10 мин не тратят квоты Neon и Upstash',
      ],
    },
    constraints: {
      en: [
        'Render Free allows 1 always-on container (750h/mo), so telemetry-ms runs in intentional in-process-fallback mode in cloud prod (full TCP stack boots via Docker Compose)',
      ],
      uk: [
        'Render Free дозволяє 1 цілодобовий контейнер (750 год/міс), тому telemetry-ms у хмарі працює в режимі in-process-fallback (повний TCP-стек запускається через Docker Compose)',
      ],
      ru: [
        'Render Free даёт 1 круглосуточный контейнер (750 ч/мес), поэтому telemetry-ms в облаке работает в режиме in-process-fallback (полный TCP-стек поднимается через Docker Compose)',
      ],
    },
  },
  {
    id: 'system-observability-api-inspector',
    status: 'shipped',
    kind: 'architecture',
    priority: 'P1',
    effort: 'S',
    title: {
      en: 'Live System Observability Page (/system-status), Cursor/Offset API Inspector & Capability Matrix',
      uk: 'Сторінка System Observability (/system-status), Cursor/Offset API інспектор і матриця інтеграцій',
      ru: 'Страница System Observability (/system-status), Cursor/Offset API-инспектор и матрица интеграций',
    },
    summary: {
      en: 'Dedicated /system-status page (linked from the footer SSE LIVE indicator) showcasing real Cursor pagination (GET /api/telemetry/events), Offset pagination (GET /api/knowledge/metrics/paginated), TCP microservice stats, Admin Cloud FinOps, and the GET /api/capabilities matrix.',
      uk: 'Виділена сторінка /system-status (відкривається кліком по футеру SSE LIVE), що демонструє живу Cursor-пагінацію (/api/telemetry/events), Offset-пагінацію (/api/knowledge/metrics/paginated), статистику TCP-мікросервісу, Admin Cloud FinOps та матрицю /api/capabilities.',
      ru: 'Выделенная страница /system-status (открывается по клику на пульс SSE LIVE в футере), демонстрирующая живую Cursor-пагинацию (/api/telemetry/events), Offset-пагинацию (/api/knowledge/metrics/paginated), статы TCP-микросервиса, Admin Cloud FinOps и матрицу /api/capabilities.',
    },
    rationale: {
      en: 'Immediately surfaces our NestJS 12 pagination, FinOps, and microservice endpoints in the UI while establishing the SystemCapabilitiesSchema contract used by Redis, AI Gateway, S3/R2, and Telegram Bot capability gating.',
      uk: 'Миттєво виводить у інтерфейс ендпоінти Cursor/Offset пагінації, FinOps і TCP-телеметрії NestJS 12 та закладає контракт SystemCapabilitiesSchema для Redis, AI Gateway, S3/R2 і Telegram-бота.',
      ru: 'Мгновенно выводит в UI эндпоинты Cursor/Offset пагинации, FinOps и TCP-телеметрии NestJS 12, одновременно закладывая контракт SystemCapabilitiesSchema для Redis, AI Gateway, S3/R2 и Telegram-бота.',
    },
    pros: {
      en: [
        'Zero wasted backend code: reviewers inspect real Cursor (useInfiniteQuery) and Offset pagination in DevTools Network Tab',
        'Single source of truth (/api/capabilities) for active vs. fallback infrastructure modes without leaking secrets',
      ],
      uk: [
        'Жодного «мертвого» коду на бекенді: рев’юер бачить живу Cursor (useInfiniteQuery) та Offset пагінацію прямо в Network Tab',
        'Єдиний безпечний контракт (/api/capabilities) для індикації активних сервісів та In-Memory фолбеків без витоку ключів',
      ],
      ru: [
        'Никакого «спящего» кода на API: тимлид видит живую Cursor (useInfiniteQuery) и Offset пагинацию прямо в Network Tab',
        'Единый безопасный контракт (/api/capabilities) для отображения активных сервисов и In-Memory фолбэков без утечки ключей',
      ],
    },
    constraints: {
      en: [
        'Page shell must remain SSG-compatible for Docker/CI builds while hydrating live pagination & SSE streams on the client',
      ],
      uk: [
        'Оболонка сторінки має залишатися SSG-сумісною для збірки в Docker/CI, підвантажуючи живу пагінацію та SSE на клієнті',
      ],
      ru: [
        'Оболочка страницы должна оставаться SSG-совместимой для сборки в Docker/CI, подгружая живую пагинацию и SSE на клиенте',
      ],
    },
  },
  {
    id: 'seo-og-error-boundaries',
    status: 'shipped',
    kind: 'ui-ux',
    priority: 'P1',
    effort: 'S',
    title: {
      en: 'Production SEO (Sitemap / Robots / llms.txt), Localized Error Boundaries & Docker Demo',
      uk: 'Production SEO (Sitemap / Robots / llms.txt), локалізовані Error Boundaries і Docker Demo',
      ru: 'Production SEO (Sitemap / Robots / llms.txt), локализованные Error Boundaries и Docker Demo',
    },
    summary: {
      en: 'Shipped sitemap.ts (all localized SSG routes with hreflang), robots.ts, /llms.txt AI manifest, Obsidian Editorial Dark opengraph-image.tsx (1200x630) & terminal >_ icon.tsx, localized [locale]/not-found.tsx & error.tsx, and clean separation between 1-command Docker demo and strict production secrets.',
      uk: 'Додано sitemap.ts (усі локалізовані SSG-маршрути з hreflang), robots.ts, AI-маніфест /llms.txt, Obsidian Editorial Dark opengraph-image.tsx (1200x630) та іконки >_ icon.tsx, локалізовані not-found.tsx / error.tsx та розділено 1-командне Docker Demo і суворі прод-секрети.',
      ru: 'Добавлены sitemap.ts (все локализованные SSG-роуты с hreflang), robots.ts, AI-манифест /llms.txt, карточки Obsidian Editorial Dark opengraph-image.tsx (1200x630) и иконки >_ icon.tsx, локализованные not-found.tsx / error.tsx и разделены 1-командное Docker Demo и строгие прод-секреты.',
    },
    rationale: {
      en: 'Delivers full EN/UA/RU search indexing, branded 1200x630 social preview cards, localized 404/Error recovery, and effortless docker compose up --build without API keys while keeping strict fail-fast validation in docker-compose.prod.yml.',
      uk: 'Забезпечує EN/UA/RU пошукову індексацію, брендовані 1200x630 картки-прев’ю, локалізовані 404/Error-сторінки та безшовний docker compose up --build без API-ключів при жорсткому fail-fast у docker-compose.prod.yml.',
      ru: 'Обеспечивает EN/UA/RU индексацию, брендированные 1200x630 карточки-превью, локализованные 404/Error-страницы и лёгкий запуск docker compose up --build без API-ключей при строгой защите в docker-compose.prod.yml.',
    },
    pros: {
      en: [
        'Full EN/UA/RU SEO sitemap coverage + branded 1200x630 OpenGraph cards & terminal >_ favicons via next/og',
        '1-command Docker onboarding for reviewers with zero manual .env edits while docker-compose.prod.yml enforces strict secrets',
      ],
      uk: [
        'Повне EN/UA/RU SEO-покриття + брендовані 1200x630 OpenGraph-картки та іконки >_ через next/og',
        'Запуск через Docker однією командою без ручного налаштування .env при суворому захисті docker-compose.prod.yml',
      ],
      ru: [
        'Полная EN/UA/RU индексация + брендированные 1200x630 OpenGraph-карточки и фавиконки >_ через next/og',
        'Запуск в Docker одной командой без ручного создания .env при строгой защите в docker-compose.prod.yml',
      ],
    },
    constraints: {
      en: [
        'Uses the built-in offline Satori font buffer so social preview cards build deterministically in air-gapped Docker/CI environments',
      ],
      uk: [
        'Використовує вбудований офлайн-буфер шрифту Satori, щоб картки стабільно збиралися в ізольованих Docker/CI середовищах',
      ],
      ru: [
        'Использует встроенный офлайн-буфер шрифта Satori, чтобы карточки гарантированно собирались в изолированных Docker/CI контейнерах',
      ],
    },
  },
]

export interface LocalizedRoadmapItem {
  id: string
  status: RoadmapItemStatus
  kind: RoadmapItemKind
  priority: RoadmapPriority
  effort: RoadmapEffort
  title: string
  summary: string
  rationale: string
  pros: readonly string[]
  constraints: readonly string[]
}

export function getLocalizedRoadmapItems(locale: SupportedLocale): LocalizedRoadmapItem[] {
  return ENGINEERING_ROADMAP_ITEMS.map((item) => ({
    id: item.id,
    status: item.status,
    kind: item.kind,
    priority: item.priority,
    effort: item.effort,
    title: pickLocalized(item.title, locale),
    summary: pickLocalized(item.summary, locale),
    rationale: pickLocalized(item.rationale, locale),
    pros: item.pros[locale] ?? item.pros.en,
    constraints: item.constraints[locale] ?? item.constraints.en,
  }))
}
