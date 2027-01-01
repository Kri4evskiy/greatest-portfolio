import { TECH_RADAR_COUNT } from '@repo/shared-schemas'

export type DiagramMode = 'mcp' | 'ai'

export interface LocalizedCopy {
  en: string
  uk: string
  ru: string
}

export interface DiagramNode {
  id: string
  step: string
  label: string
  sub: LocalizedCopy
  x: number
  y: number
  badge: string
  description: LocalizedCopy
}

export interface DiagramEdge {
  fromX: number
  toX: number
  label: string
}

export const UI_LABELS = {
  headerTitle: {
    en: 'Interactive Topology: @nestjs/mcp vs @nestjs/ai',
    uk: 'Інтерактивна топологія: @nestjs/mcp проти @nestjs/ai',
    ru: 'Интерактивная топология: @nestjs/mcp против @nestjs/ai',
  },
  clickHint: {
    en: 'Switch mode or click any node to inspect guardrails',
    uk: 'Перемикайте режим або клікайте на вузли схеми',
    ru: 'Переключайте режим или кликайте на любой узел схемы',
  },
  mcpTab: {
    en: '@nestjs/mcp ($0 Token Showcase)',
    uk: '@nestjs/mcp ($0 за токени)',
    ru: '@nestjs/mcp ($0 за токены)',
  },
  aiTab: {
    en: '@nestjs/ai (AiModule + Guarded LLM)',
    uk: '@nestjs/ai (AiModule + LLM агент)',
    ru: '@nestjs/ai (AiModule + LLM агент)',
  },
  mcpBanner: {
    en: 'INBOUND CONTEXT SERVER • $0 SERVER LLM COST • READ-ONLY + THROTTLED',
    uk: 'ВХІДНИЙ MCP-СЕРВЕР • $0 ВИТРАТ НА ТОКЕНИ • READ-ONLY + RATE LIMIT',
    ru: 'ВХОДЯЩИЙ MCP-СЕРВЕР • $0 НА ТОКЕНЫ СЕРВЕРА • READ-ONLY + RATE LIMIT',
  },
  aiBanner: {
    en: 'OUTBOUND LLM ORCHESTRATION • MAX TOKENS + ZOD TOOLS + AUTO-FALLBACK',
    uk: 'ВИХІДНА ОРКЕСТРАЦІЯ LLM • БЮДЖЕТ ТОКЕНІВ + ZOD СХЕМИ + ФОЛБЕК МОДЕЛЕЙ',
    ru: 'ИСХОДЯЩАЯ ОРКЕСТРАЦИЯ LLM • ЛИМИТ ТОКЕНОВ + ZOD СХЕМЫ + ФОЛБЭК МОДЕЛЕЙ',
  },
} as const

export const MCP_NODES: readonly DiagramNode[] = [
  {
    id: 'mcp-client',
    step: '01',
    label: 'Cursor / Claude',
    sub: {
      en: 'External IDE Agent',
      uk: 'Зовнішній IDE-клієнт',
      ru: 'Внешний IDE-клиент',
    },
    x: 85,
    y: 120,
    badge: 'Caller Pays LLM',
    description: {
      en: 'A CTO or tech lead connects Cursor, Claude Desktop, or VS Code to the portfolio MCP URL. All LLM token inference happens on the caller side — our server pays $0.',
      uk: 'Тімлід або CTO підключає Cursor чи Claude Desktop до MCP-ендпоінту портфоліо. Уся генерація LLM відбувається на боці клієнта — наш бекенд витрачає $0 на токени.',
      ru: 'Тимлид или CTO подключает Cursor или Claude Desktop к MCP-эндпоинту портфолио. Вся генерация токенов идёт на стороне клиента — наш сервер тратит ровно $0.',
    },
  },
  {
    id: 'mcp-guards',
    step: '02',
    label: 'Guards + Throttler',
    sub: {
      en: '20 req/min • Payload Cap',
      uk: '20 req/хв • Ліміт запиту',
      ru: '20 req/мин • Лимит запроса',
    },
    x: 270,
    y: 120,
    badge: 'Zero-Trust Gate',
    description: {
      en: 'Standard NestJS pipeline (@UseGuards, @nestjs/throttler, Zod pipes) caps request rate, enforces max query length, and blocks any write/admin operations.',
      uk: 'Стандартний конвеєр NestJS (@UseGuards, @nestjs/throttler, Zod-пайпи) обмежує частоту запитів, валідує розмір параметрів і блокує будь-які мутації.',
      ru: 'Стандартный конвейер NestJS (@UseGuards, @nestjs/throttler, Zod-пайпы) режет спам по IP, проверяет лимиты аргументов и гарантирует строго Read-Only доступ.',
    },
  },
  {
    id: 'mcp-server',
    step: '03',
    label: '@nestjs/mcp',
    sub: {
      en: 'Tools & Resources',
      uk: 'Ресурси та Інструменти',
      ru: 'Ресурсы и Инструменты',
    },
    x: 455,
    y: 120,
    badge: 'Streamable HTTP',
    description: {
      en: 'Exposes typed read-only capabilities (list_adrs, search_cv_experience, get_article_tldr) using shared Zod contracts from @repo/shared-schemas.',
      uk: 'Публікує типізовані Read-Only інструменти (list_adrs, search_cv_experience, get_article_tldr) напряму через спільні Zod-схеми з @repo/shared-schemas.',
      ru: 'Публикует типизированные Read-Only инструменты (list_adrs, search_cv_experience, get_article_tldr), переиспользуя единые Zod-контракты из @repo/shared-schemas.',
    },
  },
  {
    id: 'mcp-data',
    step: '04',
    label: `${TECH_RADAR_COUNT} ADRs • CV • MDX`,
    sub: {
      en: 'Public Snapshot (No NDA)',
      uk: 'Публічний зріз без NDA',
      ru: 'Публичный срез без NDA',
    },
    x: 635,
    y: 120,
    badge: 'Deterministic JSON',
    description: {
      en: 'Returns deterministic, structured facts from our ADR matrix, commercial CV timeline, and MDX frontmatter while keeping ADMIN-only NDA metrics isolated.',
      uk: `Повертає точні структуровані дані з матриці ${TECH_RADAR_COUNT} ADR, досвіду роботи та MDX-метаданих, ізолюючи закриті комерційні NDA-поля.`,
      ru: `Отдаёт детерминированные факты из матрицы ${TECH_RADAR_COUNT} ADR, коммерческого опыта CV и MDX-метаданных, строго изолируя закрытые NDA-метрики.`,
    },
  },
]

export const MCP_EDGES: readonly DiagramEdge[] = [
  { fromX: 155, toX: 200, label: 'HTTP / SSE' },
  { fromX: 340, toX: 385, label: 'Zod Guard' },
  { fromX: 525, toX: 565, label: 'Read-Only' },
]

export const AI_NODES: readonly DiagramNode[] = [
  {
    id: 'ai-controller',
    step: '01',
    label: 'Controller + Cookie',
    sub: {
      en: 'HttpOnly JWT Cookie',
      uk: 'HttpOnly JWT Cookie',
      ru: 'HttpOnly JWT Cookie',
    },
    x: 85,
    y: 120,
    badge: 'JwtRolesGuard',
    description: {
      en: 'Protected NestJS endpoint verifies the HttpOnly kb_access_token cookie first so anonymous bots cannot burn paid LLM tokens.',
      uk: 'Захищений контролер NestJS спершу перевіряє HttpOnly куку kb_access_token, щоб анонімні боти не могли витрачати платний баланс LLM.',
      ru: 'Защищённый контроллер NestJS проверяет HttpOnly куку kb_access_token до вызова нейросети, чтобы боты не сжигали платный баланс токенов.',
    },
  },
  {
    id: 'ai-module',
    step: '02',
    label: 'AiModule.forRoot',
    sub: {
      en: 'Timeout • Pricing • Cap',
      uk: 'Таймаут • Ціна • Ліміт',
      ru: 'Таймаут • Цена • Лимит',
    },
    x: 270,
    y: 120,
    badge: 'maxOutputTokens',
    description: {
      en: 'Centralizes model registry, hard maxOutputTokens ceilings, request timeouts (30s), retries, and real-time input/output token cost tracking.',
      uk: 'Централізує реєстр моделей, жорсткі стелі maxOutputTokens, таймаути (30s), ретраї та автоматичний підрахунок вартості вхідних/вихідних токенів.',
      ru: 'Централизует реестр моделей, жёсткий потолок maxOutputTokens, таймауты (30s), ретраи и подсчёт стоимости каждого запроса из коробки.',
    },
  },
  {
    id: 'ai-tools',
    step: '03',
    label: '@AgentFunction',
    sub: {
      en: 'inputSchema: Zod',
      uk: 'inputSchema: Zod',
      ru: 'inputSchema: Zod',
    },
    x: 455,
    y: 120,
    badge: 'Auto-Discovery',
    description: {
      en: 'Decorated NestJS provider methods are auto-discovered by AiModule and validated at runtime against Zod schemas before executing business logic.',
      uk: 'Методи сервісів із декоратором @AgentFunction автоматично знаходяться модулем AiModule і валідуються через Zod-схеми перед викликом.',
      ru: 'Методы сервисов с декоратором @AgentFunction автоматически обнаруживаются AiModule и валидируются через Zod-схемы перед выполнением.',
    },
  },
  {
    id: 'ai-providers',
    step: '04',
    label: 'Claude ➔ GPT',
    sub: {
      en: 'Primary + Auto-Fallback',
      uk: 'Основна + Фолбек LLM',
      ru: 'Основная + Фолбэк LLM',
    },
    x: 635,
    y: 120,
    badge: 'Paid API Stream',
    description: {
      en: 'Streams responses via pipeTextStreamToResponse() and transparently fails over from the primary model (Anthropic) to backup (OpenAI) on 5xx/rate-limit errors.',
      uk: 'Стрімить відповідь через pipeTextStreamToResponse() і прозоро перемикається з основної моделі (Anthropic) на резервну (OpenAI) при збоях 5xx.',
      ru: 'Стримит ответ через pipeTextStreamToResponse() и прозрачно переключается с основной модели (Anthropic) на резервную (OpenAI) при ошибках 5xx или 429.',
    },
  },
]

export const AI_EDGES: readonly DiagramEdge[] = [
  { fromX: 155, toX: 200, label: 'streamText()' },
  { fromX: 340, toX: 385, label: 'Tool Call' },
  { fromX: 525, toX: 565, label: 'Fallback' },
]
