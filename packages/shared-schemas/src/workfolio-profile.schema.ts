import { z } from 'zod'
import type { SupportedLocale } from './locale.schema.js'

export const LocalizedTextSchema = z.object({
  en: z.string(),
  uk: z.string(),
  ru: z.string(),
})
export type LocalizedText = z.infer<typeof LocalizedTextSchema>

export const AuthorContactsSchema = z.object({
  telegramUrl: z.url(),
  telegramHandle: z.string().min(1),
  linkedinUrl: z.url(),
  linkedinHandle: z.string().min(1),
  githubUrl: z.url(),
  githubHandle: z.string().min(1),
  repoUrl: z.url(),
  email: z.email(),
})
export type AuthorContacts = z.infer<typeof AuthorContactsSchema>

export const AUTHOR_CONTACTS = {
  telegramUrl: 'https://t.me/Kri4evskiy',
  telegramHandle: '@Kri4evskiy',
  linkedinUrl: 'https://linkedin.com/in/kri4evskiy',
  linkedinHandle: 'in/kri4evskiy',
  githubUrl: 'https://github.com/Kri4evskiy',
  githubHandle: 'github.com/Kri4evskiy',
  repoUrl: 'https://github.com/Kri4evskiy/greatest-portfolio',
  email: 'kri4evskiy@gmail.com',
} as const satisfies AuthorContacts

export const AuthorSkillGroupSchema = z.object({
  id: z.string().min(1),
  label: LocalizedTextSchema,
  skills: z.array(z.string().min(1)),
})
export interface AuthorSkillGroup {
  id: string
  label: LocalizedText
  skills: readonly string[]
}

export const CommercialExperienceItemSchema = z.object({
  id: z.string().min(1),
  company: z.string().min(1),
  domain: LocalizedTextSchema,
  engagement: LocalizedTextSchema,
  period: LocalizedTextSchema,
  projects: z.array(z.string().min(1)),
  featured: z.boolean(),
  highlights: z.object({
    en: z.array(z.string().min(1)),
    uk: z.array(z.string().min(1)),
    ru: z.array(z.string().min(1)),
  }),
  technologies: z.array(z.string().min(1)),
})
export interface CommercialExperienceItem {
  id: string
  company: string
  domain: LocalizedText
  engagement: LocalizedText
  period: LocalizedText
  projects: readonly string[]
  featured: boolean
  highlights: {
    en: readonly string[]
    uk: readonly string[]
    ru: readonly string[]
  }
  technologies: readonly string[]
}

export const PublicGuideSummarySchema = z.object({
  slug: z.string().min(1),
  routePath: z.string().min(1),
  title: z.string().min(1),
  topic: z.string().min(1),
  summary: z.string().min(1),
  tags: z.array(z.string().min(1)),
})
export interface PublicGuideSummary {
  slug: string
  routePath: string
  title: string
  topic: string
  summary: string
  tags: readonly string[]
}

export const AUTHOR_PROFILE = {
  initials: 'SK',
  handle: 'stanislav-krychevskyi',
  fullName: {
    en: 'Stanislav Krychevskyi',
    uk: 'Станіслав Кричевський',
    ru: 'Станислав Кричевский',
  } satisfies LocalizedText,
  roleTitle: {
    en: 'Senior Frontend / Fullstack Engineer',
    uk: 'Senior Frontend / Fullstack Engineer',
    ru: 'Senior Frontend / Fullstack Engineer',
  } satisfies LocalizedText,
  location: {
    en: 'Kyiv, Ukraine (Remote / Hybrid)',
    uk: 'Київ, Україна (Remote / Hybrid)',
    ru: 'Киев, Украина (Remote / Hybrid)',
  } satisfies LocalizedText,
  yearsOfExperience: '5+',
  contacts: AUTHOR_CONTACTS,
  education: {
    institution: {
      en: 'Kyiv International University (2006 – 2011)',
      uk: 'Київський міжнародний університет (2006 – 2011)',
      ru: 'Киевский международный университет (2006 – 2011)',
    } satisfies LocalizedText,
    degree: {
      en: "Master's Degree in International Relations",
      uk: 'Магістр міжнародних відносин',
      ru: 'Магистр международных отношений',
    } satisfies LocalizedText,
  },
  courses: [
    'Frontend Developer Course — Andersen Lab (Dec 2019 – Mar 2020)',
    'Frontend Developer Course — CyberBionic Systematic (Aug 2019 – Nov 2019)',
  ],
  spokenLanguages: {
    en: 'English — Upper-Intermediate (B2) • Ukrainian — Native',
    uk: 'English — Upper-Intermediate (B2) • Українська — Рідна',
    ru: 'English — Upper-Intermediate (B2) • Украинский — Родной',
  } satisfies LocalizedText,
} as const

export const AUTHOR_SKILL_GROUPS: readonly AuthorSkillGroup[] = [
  {
    id: 'core',
    label: {
      en: 'Languages & Runtimes',
      uk: 'Мови та Рантайми',
      ru: 'Языки и Рантаймы',
    },
    skills: ['TypeScript (Strict)', 'JavaScript (ESNext)', 'React.js 19', 'Next.js 16', 'Node.js', 'NestJS', 'Python'],
  },
  {
    id: 'state-viz',
    label: {
      en: 'State, Forms & Visualization',
      uk: 'Стейт, Форми та Візуалізація',
      ru: 'Стейт, Формы и Визуализация',
    },
    skills: [
      'TanStack Query / Table',
      'Zustand',
      'Effector',
      'Redux Toolkit',
      'React Hook Form + Zod',
      'XYFlow (React Flow)',
      'D3.js',
    ],
  },
  {
    id: 'backend-db',
    label: {
      en: 'Backend, APIs & Databases',
      uk: 'Бекенд, API та Бази даних',
      ru: 'Бэкенд, API и Базы данных',
    },
    skills: [
      'REST / WebSocket / SSE',
      'tRPC',
      'JWT / OAuth 2.0',
      'Stripe Embedded',
      'PostgreSQL',
      'Prisma ORM',
      'TypeORM',
      'MongoDB',
    ],
  },
  {
    id: 'quality-ai',
    label: {
      en: 'Quality, DevOps & AI Workflows',
      uk: 'Якість, DevOps та AI-інжиніринг',
      ru: 'Качество, DevOps и AI-инжиниринг',
    },
    skills: [
      'Playwright E2E',
      'Vitest / Jest',
      'Docker',
      'Sentry & PostHog',
      'Storybook',
      'Tailwind CSS v4 + Radix UI',
      'Cursor / Claude / LLM Workflows',
    ],
  },
]

export const COMMERCIAL_EXPERIENCE: readonly CommercialExperienceItem[] = [
  {
    id: 'superscript-systems',
    company: 'Superscript Systems',
    domain: {
      en: 'E-Commerce & Automation SaaS',
      uk: 'E-Commerce та Automation SaaS',
      ru: 'E-Commerce и Automation SaaS',
    },
    engagement: {
      en: 'Senior Frontend / Fullstack • Outstaff',
      uk: 'Senior Frontend / Fullstack • Outstaff',
      ru: 'Senior Frontend / Fullstack • Outstaff',
    },
    period: {
      en: 'Mar 2024 – Jul 2026',
      uk: 'Бер 2024 – Лип 2026',
      ru: 'Мар 2024 – Июл 2026',
    },
    projects: ['titlepool.com', 'firsttouch.com', 'wallet.niftybridge.io', 'superscriptsystems.com'],
    featured: true,
    highlights: {
      en: [
        'Spearheaded performance optimization, reducing LCP/TTI by 15–40% and cutting memory footprint via memoization and virtualization across 2 production platforms.',
        'Engineered interactive node-based visual automation builders using XYFlow (React Flow) with custom drag-and-drop, edge routing, and Zustand state syncing.',
        'Integrated Sentry + PostHog observability (accelerating production frontend diagnostics by 30%) and Stripe Embedded UI / Elements across 100% of checkout transactions.',
      ],
      uk: [
        'Очолив оптимізацію продуктивності: знизив LCP/TTI на 15–40% і суттєво зменшив споживання пам’яті через мемоїзацію та віртуалізацію на 2 продакшен-платформах.',
        'Спроєктував інтерактивні вузлові конструктори автоматизацій на базі XYFlow (React Flow) із кастомним drag-and-drop, маршрутизацією ребер та синхронізацією стейту в Zustand.',
        'Впровадив моніторинг Sentry + PostHog (прискоривши діагностику помилок у продакшені на 30%) та інтегрував Stripe Embedded UI / Elements для 100% транзакцій чекауту.',
      ],
      ru: [
        'Возглавил оптимизацию производительности: снизил LCP/TTI на 15–40% и существенно сократил потребление памяти за счёт мемоизации и виртуализации на 2 продакшен-платформах.',
        'Спроектировал интерактивные нодовые конструкторы визуальных автоматизаций на XYFlow (React Flow) с кастомным drag-and-drop, роутингом связей и синхронизацией стейта через Zustand.',
        'Внедрил наблюдаемость Sentry + PostHog (ускорив диагностику ошибок в продакшене на 30%) и интегрировал Stripe Embedded UI / Elements для 100% платёжных транзакций чекаута.',
      ],
    },
    technologies: [
      'Next.js',
      'React',
      'TypeScript',
      'Tailwind',
      'TanStack',
      'Effector',
      'Zustand',
      'XYFlow (React Flow)',
      'React Hook Form',
      'Zod',
      'Stripe Embedded',
      'Sentry',
      'PostHog',
      'NestJS',
    ],
  },
  {
    id: 'risesoft',
    company: 'Risesoft',
    domain: {
      en: 'Crypto • Real-World Asset (RWA) Tokenization',
      uk: 'Crypto • Токенізація реальних активів (RWA)',
      ru: 'Crypto • Токенизация реальных активов (RWA)',
    },
    engagement: {
      en: 'Fullstack / Frontend Engineer • Contract',
      uk: 'Fullstack / Frontend Engineer • Contract',
      ru: 'Fullstack / Frontend Engineer • Contract',
    },
    period: {
      en: 'Dec 2023 – Mar 2024',
      uk: 'Гру 2023 – Бер 2024',
      ru: 'Дек 2023 – Мар 2024',
    },
    projects: ['RWA Tokenization Platform'],
    featured: true,
    highlights: {
      en: [
        'Built end-to-end typesafe API layers using the T3 Stack (Next.js, tRPC, Prisma), eliminating runtime type errors and accelerating contract-to-UI delivery by ~15%.',
        'Developed 8+ interactive financial and analytical dashboards with D3.js and Tailwind for real-time visualization of asset tokenization, liquidity metrics, and portfolio performance.',
        'Established frontend engineering standards from scratch: strict TypeScript configs, linting rules, and architectural documentation for multi-developer scaling.',
      ],
      uk: [
        'Побудував наскрізний типобезпечний API-рівень на T3 Stack (Next.js, tRPC, Prisma), усунувши помилки типів у рантаймі та прискоривши доставку фіч приблизно на 15%.',
        'Розробив 8+ інтерактивних фінансових та аналітичних дашбордів на D3.js і Tailwind для real-time візуалізації токенізації активів і метрик ліквідності.',
        'Заклав інженерні стандарти фронтенду з нуля: суворі конфігурації TypeScript, правила лінтингу та документацію для масштабування команди.',
      ],
      ru: [
        'Построил сквозной типобезопасный API-слой на T3 Stack (Next.js, tRPC, Prisma), устранив ошибки типов в рантайме и ускорив поставку фич примерно на 15%.',
        'Разработал 8+ интерактивных финансовых и аналитических дашбордов на D3.js и Tailwind для real-time визуализации токенизации активов, ликвидности и доходности портфеля.',
        'Выстроил инженерные стандарты фронтенда с нуля: строгий TypeScript, правила линтинга и проектную документацию для масштабирования команды.',
      ],
    },
    technologies: [
      'T3 Stack',
      'Next.js',
      'TypeScript',
      'tRPC',
      'Prisma',
      'D3.js',
      'Tailwind',
      'NextAuth',
      'Redux',
      'Wagmi',
    ],
  },
  {
    id: 'brander',
    company: 'Brander',
    domain: {
      en: 'High-Load E-Commerce',
      uk: 'High-Load E-Commerce',
      ru: 'High-Load E-Commerce',
    },
    engagement: {
      en: 'Frontend Engineer • Outsource / Outstaff',
      uk: 'Frontend Engineer • Outsource / Outstaff',
      ru: 'Frontend Engineer • Outsource / Outstaff',
    },
    period: {
      en: 'Dec 2022 – Oct 2023',
      uk: 'Гру 2022 – Жов 2023',
      ru: 'Дек 2022 – Окт 2023',
    },
    projects: ['shop.kyivstar.ua', 'businessadmin.a1st.app'],
    featured: true,
    highlights: {
      en: [
        'Contributed to high-load e-commerce platforms (including shop.kyivstar.ua), building catalog, product, and checkout flows optimized for 50,000+ DAU and 10,000+ SKUs.',
        'Engineered real-time WebSocket + Redux Toolkit synchronizations powering instant order status updates and administrative dashboards (businessadmin.a1st.app).',
        'Delivered a production e-commerce MVP from scratch in 4 months (frontend architecture, state design, i18n) and mentored 2 junior developers to independent ownership.',
      ],
      uk: [
        'Розвивав високонавантажені e-commerce рішення (зокрема shop.kyivstar.ua): каталог, картки товарів та чекаут під 50 000+ DAU та каталог на 10 000+ SKU.',
        'Реалізував real-time синхронізацію даних через WebSocket і Redux Toolkit для миттєвого оновлення статусів замовлень в адмін-панелі (businessadmin.a1st.app).',
        'Випустив продакшен e-commerce MVP з нуля за 4 місяці (архітектура, стейт, i18n) та провів менторинг 2 junior-розробників до самостійної доставки фіч.',
      ],
      ru: [
        'Развивал высоконагруженные e-commerce решения (включая shop.kyivstar.ua): каталог, карточки товаров и чекаут, оптимизированные под 50 000+ DAU и 10 000+ SKU.',
        'Реализовал real-time синхронизацию через WebSocket и Redux Toolkit для мгновенного обновления статусов заказов и админ-дашбордов (businessadmin.a1st.app).',
        'Выпустил продакшен e-commerce MVP с нуля за 4 месяца (архитектура фронтенда, стейт, i18n) и курировал 2 junior-разработчиков до самостоятельного владения фичами.',
      ],
    },
    technologies: [
      'React',
      'Next.js',
      'TypeScript',
      'Redux Toolkit',
      'WebSocket',
      'Material UI',
      'Styled Components',
      'i18n',
    ],
  },
  {
    id: 'devsx',
    company: 'DevsX',
    domain: {
      en: 'E-Commerce & Well-Being',
      uk: 'E-Commerce та Well-Being',
      ru: 'E-Commerce и Well-Being',
    },
    engagement: {
      en: 'Frontend Engineer • Contract',
      uk: 'Frontend Engineer • Contract',
      ru: 'Frontend Engineer • Contract',
    },
    period: {
      en: 'Jul 2022 – Nov 2022',
      uk: 'Лип 2022 – Лис 2022',
      ru: 'Июл 2022 – Ноя 2022',
    },
    projects: ['happylemonusa.com', 'Fitness Web Platform'],
    featured: false,
    highlights: {
      en: [
        'Launched an MVP for a wellness/fitness platform, designing a library of 25+ reusable UI components with Next.js and Tailwind.',
        'Redesigned core user dashboard modules for happylemonusa.com, improving mobile responsiveness and cross-browser consistency.',
      ],
      uk: [
        'Запустив MVP для фітнес/велнес платформи, створивши бібліотеку з 25+ перевикористовуваних UI-компонентів на Next.js та Tailwind.',
        'Провів редизайн ключових модулів особистого кабінету для happylemonusa.com з фокусом на мобільну адаптивність.',
      ],
      ru: [
        'Запустил MVP для фитнес/велнес платформы, спроектировав библиотеку из 25+ переиспользуемых UI-компонентов на Next.js и Tailwind.',
        'Провёл редизайн ключевых модулей дашборда для happylemonusa.com, улучшив мобильную адаптивность и кроссбраузерную стабильность.',
      ],
    },
    technologies: ['React', 'Next.js', 'TypeScript', 'Redux', 'Tailwind', 'Styled Components'],
  },
  {
    id: 'aihelps',
    company: 'AIHelps',
    domain: {
      en: 'B2B E-Commerce Product',
      uk: 'B2B E-Commerce Продукт',
      ru: 'B2B E-Commerce Продукт',
    },
    engagement: {
      en: 'Frontend Engineer • Product',
      uk: 'Frontend Engineer • Product',
      ru: 'Frontend Engineer • Product',
    },
    period: {
      en: 'Feb 2021 – May 2022',
      uk: 'Лют 2021 – Тра 2022',
      ru: 'Фев 2021 – Май 2022',
    },
    projects: ['suplery.com'],
    featured: false,
    highlights: {
      en: [
        'Co-developed core frontend modules from scratch for B2B platform suplery.com using React, TypeScript, MobX (MST), and Ant Design (40+ Figma screens).',
        'Onboarded and mentored 3 frontend engineers and established structured Jira code review workflows.',
      ],
      uk: [
        'Співрозробляв ключові фронтенд-модулі з нуля для B2B-платформи suplery.com на React, TypeScript, MobX (MST) та Ant Design (40+ екранів Figma).',
        'Провів онбординг і менторинг 3 фронтенд-інженерів та вибудував процеси код-рев’ю в Jira.',
      ],
      ru: [
        'Соразрабатывал базовые фронтенд-модули с нуля для B2B-платформы suplery.com на React, TypeScript, MobX (MST) и Ant Design (40+ экранов Figma).',
        'Провёл онбординг и менторинг 3 фронтенд-инженеров и выстроил процессы код-ревью в Jira.',
      ],
    },
    technologies: ['React', 'TypeScript', 'MobX (MST)', 'Ant Design', 'Styled Components', 'i18n'],
  },
  {
    id: 'velas',
    company: 'Velas Network AG',
    domain: {
      en: 'Crypto / Blockchain Product',
      uk: 'Crypto / Blockchain Продукт',
      ru: 'Crypto / Blockchain Продукт',
    },
    engagement: {
      en: 'Frontend Developer • Product',
      uk: 'Frontend Developer • Product',
      ru: 'Frontend Developer • Product',
    },
    period: {
      en: 'May 2020 – Oct 2020',
      uk: 'Тра 2020 – Жов 2020',
      ru: 'Май 2020 – Окт 2020',
    },
    projects: ['velas.com'],
    featured: false,
    highlights: {
      en: ['Implemented responsive UI components and product pages for velas.com using React, Redux, and Material UI.'],
      uk: ['Реалізував адаптивні UI-компоненти та продуктові сторінки для velas.com на React, Redux та Material UI.'],
      ru: ['Реализовал адаптивные UI-компоненты и продуктовые страницы для velas.com на React, Redux и Material UI.'],
    },
    technologies: ['React', 'Redux', 'Material UI', 'Styled Components'],
  },
]

/**
 * Curated public catalog metadata summaries for `this-project/*` guides.
 * Strictly contains public route titles/summaries/tags (zero JWT-protected MDX body content)
 * so the backend AI Gateway stays grounded even under `turbo prune @repo/api --docker`.
 */
export const THIS_PROJECT_PUBLIC_GUIDES: readonly PublicGuideSummary[] = [
  {
    slug: 'nestjs-12-esm-prisma-7-sse-graceful-architecture',
    routePath: '/knowledge-base/this-project/backend-architecture/nestjs-12-esm-prisma-7-sse-graceful-architecture',
    title: 'NestJS 12 ESM Backend Architecture: 4-Tier Decomposition, Prisma 7 Wasm & Bounded SSE',
    topic: 'backend-architecture',
    summary:
      '4-tier modular backend structure in apps/api and apps/telemetry-ms, shared Zod v4 contracts, JSON-only 100kb limit, TRUST_PROXY_HOPS, Rust-free Prisma 7 with in-memory fallback, and graceful SSE shutdown.',
    tags: ['nestjs', 'prisma', 'backend', 'microservices', 'sse', 'security', 'architecture'],
  },
  {
    slug: 'redis-rate-limiting-cache-and-session-revocation',
    routePath: '/knowledge-base/this-project/backend-architecture/redis-rate-limiting-cache-and-session-revocation',
    title: 'Redis in Production: Atomic Lua Rate Limiting, Cache-Aside & 7d Rotating Refresh Auth',
    topic: 'backend-architecture',
    summary:
      'Centralized workfolio: key registry, atomic Lua throttling, Cache-Aside with ±10% TTL jitter, Sorted Sets leaderboard, BoundedTtlStore fallback, Postgres-first rotating refresh with reuse detection, and AOF/noeviction hardening.',
    tags: ['redis', 'ioredis', 'lua', 'security', 'jwt', 'caching', 'nestjs'],
  },
  {
    slug: 'multi-theme-tokens-tailwind-preset',
    routePath: '/knowledge-base/this-project/design-system/multi-theme-tokens-tailwind-preset',
    title: 'Multi-Theme CSS Token Matrix, Tailwind v4 @theme & @repo/ui Package Architecture',
    topic: 'design-system',
    summary:
      '2D semantic HSL token matrix (Light/Dark/System x Warm Paper/Graphite/Sepia) with zero-FOUC switching, Tailwind v4 cascade layers, RSC-safe @repo/ui primitives, zero-CLS fonts, and Storybook coverage.',
    tags: ['design-tokens', 'tailwind', 'ui-system', 'storybook', 'architecture'],
  },
  {
    slug: 'programmatic-scrollspy-section-nav',
    routePath: '/knowledge-base/this-project/design-system/programmatic-scrollspy-section-nav',
    title: 'Article TOC ScrollSpy, Deterministic #hash Navigation & Suspense-Safe IntersectionObserver',
    topic: 'design-system',
    summary:
      'In-page navigation blueprint covering IntersectionObserver reading-band tracking, Suspense heading discovery, deterministic smooth hash scrolling, and Cmd+K fragment preservation.',
    tags: ['navigation', 'scrollspy', 'intersection-observer', 'nextjs', 'ux', 'performance'],
  },
  {
    slug: 'rsc-locale-slicing-client-islands',
    routePath: '/knowledge-base/this-project/frontend-architecture/rsc-locale-slicing-client-islands',
    title: 'Next.js 16 RSC Architecture: Locale Slicing, FSD-Modular DI Slots & Lazy Islands',
    topic: 'frontend-architecture',
    summary:
      'Minimizing client JS and serialized HTML payloads via pickIntlMessages() namespace slicing, FSD-Modular dependency inversion slots, dynamic loaders, visibility-aware SSE, and IndexedDB allowlists.',
    tags: ['rsc', 'nextjs', 'react-compiler', 'i18n', 'performance', 'zustand', 'sse'],
  },
  {
    slug: 'edge-web-crypto-jwt-proxy',
    routePath: '/knowledge-base/this-project/frontend-architecture/edge-web-crypto-jwt-proxy',
    title: 'Edge Cryptographic Protection: 15m HS256 JWT Verification via Web Crypto API',
    topic: 'frontend-architecture',
    summary:
      'Next.js 16 proxy.ts perimeter using native crypto.subtle HS256 verification (alg, exp, nbf, sub, sid, role), fail-closed secret resolution, kb_has_refresh=1 silent refresh bounce, and two-tier revocation.',
    tags: ['security', 'jwt', 'edge-runtime', 'web-crypto', 'nextjs'],
  },
  {
    slug: 'react-compiler-config-boundaries',
    routePath: '/knowledge-base/this-project/frontend-architecture/react-compiler-config-boundaries',
    title: 'React 19 Compiler in Production: Next.js 16 Config, <Activity> Tabs & Mutability Boundaries',
    topic: 'frontend-architecture',
    summary:
      'Production React 19 Compiler playbook with compilationMode infer, panicThreshold none, leaf useWatch isolation, React 19 <Activity>, TanStack Table v9 use no memo boundaries, and atomic Zustand hooks.',
    tags: ['react-compiler', 'react-19', 'nextjs', 'tanstack-table', 'react-hook-form', 'zustand', 'performance'],
  },
  {
    slug: 'production-seo-i18n-sitemap-architecture',
    routePath: '/knowledge-base/this-project/frontend-architecture/production-seo-i18n-sitemap-architecture',
    title: 'Production SEO in Next.js 16: Strict Edge Auth Sitemap, Hreflang Matrix & OpenGraph',
    topic: 'frontend-architecture',
    summary:
      'Multilingual SEO under strict Edge auth: LOCALE_METADATA SSoT, zero-307 public sitemap/robots, native next/root-params i18n, XSS-safe JSON-LD, Inter TTF OpenGraph cards, and /llms.txt.',
    tags: ['seo', 'nextjs', 'i18n', 'ssg', 'sitemap', 'architecture'],
  },
  {
    slug: 'server-mdx-ast-dual-theme-shiki',
    routePath: '/knowledge-base/this-project/knowledge-engine/server-mdx-ast-dual-theme-shiki',
    title: 'Server MDX Engine: [locale]/[...slug] Routing, Zero-Eval HAST & Dual-Theme Shiki',
    topic: 'knowledge-engine',
    summary:
      'Multilingual MDX catch-all routing with dynamicParams = false, primitive-keyed React.cache, zero-eval HAST & link sanitization, FIFO-cached Shiki v4 highlighting (0 KB JS), and dynamic D3 widgets.',
    tags: ['mdx', 'nextjs', 'remark', 'shiki', 'routing', 'ssg', 'd3'],
  },
  {
    slug: 'static-search-index-cmdk-palette',
    routePath: '/knowledge-base/this-project/knowledge-engine/static-search-index-cmdk-palette',
    title: 'Global Cmd+K Search: Edge-Gated Index, MiniSearch & WAI-ARIA Combobox',
    topic: 'knowledge-engine',
    summary:
      'Fast Cmd+K search with zero initial HTML/JS bloat: JWT-aware /search-index/[locale] trimming summary & headings for guests, MiniSearch ranking, IME-safe WAI-ARIA combobox, and Docs-as-Code ADRs.',
    tags: ['cmdk', 'search', 'minisearch', 'zod', 'nextjs', 'ssg', 'performance', 'adr'],
  },
  {
    slug: 'pnpm-turborepo-tsconfig-biome',
    routePath: '/knowledge-base/this-project/monorepo-docker/pnpm-turborepo-tsconfig-biome',
    title: 'Monorepo Blueprint: pnpm 12, Turborepo 2, TypeScript 7, Biome & Hardened Docker/CI',
    topic: 'monorepo-docker',
    summary:
      'pnpm workspace hygiene (allowBuilds and overrides in pnpm-workspace.yaml), Turborepo task DAG, strict TypeScript 7 cascade, single-binary Biome with noImportCycles, and hardened Compose.',
    tags: ['monorepo', 'pnpm-12', 'turborepo', 'typescript', 'biome'],
  },
  {
    slug: 'multi-stage-buildkit-docker',
    routePath: '/knowledge-base/this-project/monorepo-docker/multi-stage-buildkit-docker',
    title: 'Multi-Stage Docker in a Monorepo: BuildKit Cache Mounts, Standalone Tracing & Prisma 7',
    topic: 'monorepo-docker',
    summary:
      '3-stage Docker builds (pruner -> builder -> runner) on node:24-alpine using turbo prune --docker, shared BuildKit pnpm store cache mounts, Rust-free Prisma 7 runtime, and hardened prod Compose.',
    tags: ['docker', 'buildkit', 'pnpm-12', 'prisma', 'devops'],
  },
  {
    slug: 'github-actions-ci-pipeline',
    routePath: '/knowledge-base/this-project/monorepo-docker/github-actions-ci-pipeline',
    title: 'GitHub Actions CI/CD in a pnpm + Turborepo Monorepo: DAG, Caching & Security',
    topic: 'monorepo-docker',
    summary:
      'Modular 7-job CI DAG running Biome lint, actionlint, security checks, typecheck, Vitest/Supertest, build, Storybook, and Playwright E2E in parallel with audit-safe concurrency.',
    tags: ['github-actions', 'ci-cd', 'turborepo', 'storybook', 'biome', 'security'],
  },
  {
    slug: 'sentry-modern-ui-and-fullstack-tracing',
    routePath: '/knowledge-base/this-project/observability/sentry-modern-ui-and-fullstack-tracing',
    title: 'Sentry Production Playbook: AdBlock Tunneling, Quota Defense & Full-Stack Tracing',
    topic: 'observability',
    summary:
      'Free Developer plan serving workfolio-web and workfolio-api via two DSNs, same-origin /monitoring tunnel, ESM --import instrument.ts, 5xx-only filter, secret scrubbing, and signed Telegram webhooks.',
    tags: ['sentry', 'observability', 'nextjs', 'nestjs', 'security', 'performance', 'tracing'],
  },
  {
    slug: 'posthog-modern-ui-identification-and-replays',
    routePath: '/knowledge-base/this-project/observability/posthog-modern-ui-identification-and-replays',
    title: 'PostHog Production Playbook: User Identification, /ingest Proxy & Session Replays',
    topic: 'observability',
    summary:
      'PostHog EU free tier quota math, /ingest reverse proxy, before_send redaction, hardened ObservabilityIdentityBridge, posthog-node graceful shutdown, and signed Telegram webhook alerts.',
    tags: ['posthog', 'observability', 'analytics', 'nextjs', 'nestjs', 'privacy', 'session-replay', 'security'],
  },
  {
    slug: 'production-security-hardening-csp-helmet-throttler',
    routePath: '/knowledge-base/this-project/security/production-security-hardening-csp-helmet-throttler',
    title: 'Production Security Hardening: CSP, Helmet, CsrfOriginMiddleware & Fail-Closed Edge Crypto',
    topic: 'security',
    summary:
      'End-to-end defense across Next.js CSP/HSTS, fail-closed Edge Web Crypto, NestJS Helmet and JSON-only CsrfOriginMiddleware, shared log sanitization, webhook replay protection, and hardened containers.',
    tags: ['security', 'auth', 'csp', 'csrf', 'helmet', 'throttler', 'rate-limiting', 'nextjs', 'nestjs'],
  },
  {
    slug: 'production-auth-scrypt-dual-token-otp',
    routePath: '/knowledge-base/this-project/security/production-auth-scrypt-dual-token-otp',
    title: 'Production Authentication: async scrypt, Dual-Token JWT, OTP & Rotating Refresh',
    topic: 'security',
    summary:
      'Native-free async crypto.scrypt hashing with timingSafeEqual, 6-digit OTP verification via HTTPS Brevo MailModule, 15m Access / 7d Rotating Refresh with Lua Reuse Detection, and Cache-Control: no-store.',
    tags: ['security', 'auth', 'jwt', 'scrypt', 'nestjs', 'redis', 'tanstack-query', 'sentry'],
  },
  {
    slug: 'compliance-reality-check-gdpr-soc2-owasp-finops',
    routePath: '/knowledge-base/this-project/security/compliance-reality-check-gdpr-soc2-owasp-finops',
    title: 'Compliance Reality Check: GDPR, OWASP ASVS, SOC 2 & $0 FinOps Trade-Offs',
    topic: 'security',
    summary:
      'Honest comparison of Workfolio controls against OWASP ASVS, GDPR, and SOC 2 / ISO 27001, documenting $0 infrastructure divergences, Neon checklist items, and steps toward commercial compliance.',
    tags: ['security', 'compliance', 'gdpr', 'soc2', 'owasp', 'finops', 'neon', 'architecture'],
  },
  {
    slug: 'vitest-playwright-enterprise-testing-pyramid',
    routePath: '/knowledge-base/this-project/testing-qa/vitest-playwright-enterprise-testing-pyramid',
    title: 'Enterprise Testing Pyramid: Vitest, SWC, MSW, Supertest, Live Integration & Playwright',
    topic: 'testing-qa',
    summary:
      '4-tier automated testing architecture: multi-workspace Vitest unit/component suites, Supertest HTTP E2E sharing configureApp(), live PostgreSQL + Redis CI integration, and Playwright POM E2E.',
    tags: ['vitest', 'playwright', 'testing-pyramid', 'swc', 'msw', 'supertest', 'ci-cd'],
  },
  {
    slug: 'provider-agnostic-ai-gateway-architecture-and-security',
    routePath: '/knowledge-base/this-project/ai-gateway/provider-agnostic-ai-gateway-architecture-and-security',
    title: 'Provider-Agnostic AI Gateway: $0 Free-Tier Multi-LLM Failover, Anti-VPN & SSE Streaming',
    topic: 'ai-gateway',
    summary:
      'Zero-dependency Strategy Pattern AI Gateway across Groq, OpenRouter, Cloudflare Workers AI, NVIDIA NIM, and local fallback with Turnstile, kb_ai_guest_id, 6-key Lua quota, MiniSearch BM25 grounding, Off-Topic Scope Guard, sessionStorage memory, and SSE lifecycle.',
    tags: ['ai-gateway', 'llm', 'nestjs', 'sse', 'security', 'redis', 'turnstile', 'finops', 'owasp-llm', 'minisearch'],
  },
]

export function pickLocalized(text: LocalizedText, locale: SupportedLocale): string {
  return text[locale] ?? text.en
}
