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
  linkedinRecommendationsUrl: z.url(),
  linkedinCertificationsUrl: z.url(),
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
  linkedinRecommendationsUrl: 'https://www.linkedin.com/in/kri4evskiy/details/recommendations/?detailScreenTabIndex=0',
  linkedinCertificationsUrl: 'https://www.linkedin.com/in/kri4evskiy/details/certifications/',
  githubUrl: 'https://github.com/Kri4evskiy',
  githubHandle: 'github.com/Kri4evskiy',
  repoUrl: 'https://github.com/Kri4evskiy/greatest-portfolio',
  email: 'kri4evskiy@gmail.com',
} as const satisfies AuthorContacts

export const AuthorImpactMetricSchema = z.object({
  id: z.string().min(1),
  value: z.string().min(1),
  label: LocalizedTextSchema,
  context: LocalizedTextSchema,
})
export type AuthorImpactMetric = z.infer<typeof AuthorImpactMetricSchema>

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

export const ExperienceDomainGroupEnum = z.enum(['saas-automation', 'crypto-rwa', 'ecommerce', 'b2b-product'])
export type ExperienceDomainGroup = z.infer<typeof ExperienceDomainGroupEnum>

export const CommercialExperienceItemSchema = z.object({
  id: z.string().min(1),
  company: z.string().min(1),
  domain: LocalizedTextSchema,
  domainGroup: ExperienceDomainGroupEnum,
  engagement: LocalizedTextSchema,
  period: LocalizedTextSchema,
  startMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  endMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  projects: z.array(z.string().min(1)),
  featured: z.boolean(),
  impactOutcome: LocalizedTextSchema.optional(),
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
  domainGroup: ExperienceDomainGroup
  engagement: LocalizedText
  period: LocalizedText
  startMonth: string
  endMonth: string
  projects: readonly string[]
  featured: boolean
  impactOutcome?: LocalizedText | undefined
  highlights: {
    en: readonly string[]
    uk: readonly string[]
    ru: readonly string[]
  }
  technologies: readonly string[]
}

export const RecommendationRelationshipEnum = z.enum(['direct_manager', 'same_team'])
export type RecommendationRelationship = z.infer<typeof RecommendationRelationshipEnum>

export const AuthorRecommendationSchema = z.object({
  id: z.string().min(1),
  authorName: z.string().min(1),
  authorRole: z.string().min(1),
  company: z.string().min(1).optional(),
  relationship: RecommendationRelationshipEnum,
  issuedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dateLabel: LocalizedTextSchema,
  featured: z.boolean(),
  avatarPath: z
    .string()
    .regex(/^\/avatars\/[a-z0-9-]+\.(?:webp|png|jpg)$/)
    .optional(),
  quote: z.string().min(1),
})
export interface AuthorRecommendation {
  id: string
  authorName: string
  authorRole: string
  company?: string | undefined
  relationship: RecommendationRelationship
  issuedAt: string
  dateLabel: LocalizedText
  featured: boolean
  avatarPath?: string | undefined
  quote: string
}

export const CertificationCategoryEnum = z.enum(['backend', 'ai', 'devops'])
export type CertificationCategory = z.infer<typeof CertificationCategoryEnum>

export const AuthorCertificationSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  issuer: z.string().min(1),
  category: CertificationCategoryEnum,
  issuedAt: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  dateLabel: LocalizedTextSchema,
  credentialId: z.string().min(1),
  verifyUrl: z.url().optional(),
  previewImagePath: z
    .string()
    .regex(/^\/certificates\/[a-z0-9-]+\.(?:webp|png|jpg)$/)
    .optional(),
})
export interface AuthorCertification {
  id: string
  title: string
  issuer: string
  category: CertificationCategory
  issuedAt: string
  dateLabel: LocalizedText
  credentialId: string
  verifyUrl?: string | undefined
  previewImagePath?: string | undefined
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
    en: 'Senior Fullstack Engineer · Frontend-Heavy',
    uk: 'Senior Fullstack Engineer · Frontend-Heavy',
    ru: 'Senior Fullstack Engineer · Frontend-Heavy',
  } satisfies LocalizedText,
  location: {
    en: 'Kyiv, Ukraine (Remote / Hybrid)',
    uk: 'Київ, Україна (Remote / Hybrid)',
    ru: 'Киев, Украина (Remote / Hybrid)',
  } satisfies LocalizedText,
  yearsOfExperience: '6+',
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

export const AUTHOR_IMPACT_METRICS: readonly AuthorImpactMetric[] = [
  {
    id: 'years-production',
    value: '6+',
    label: {
      en: 'Years in Production',
      uk: 'Років у продакшені',
      ru: 'Лет в продакшене',
    },
    context: {
      en: 'React · Next.js · TypeScript · NestJS',
      uk: 'React · Next.js · TypeScript · NestJS',
      ru: 'React · Next.js · TypeScript · NestJS',
    },
  },
  {
    id: 'perf-gains',
    value: '-15–40%',
    label: {
      en: 'LCP / TTI Improvement',
      uk: 'Прискорення LCP / TTI',
      ru: 'Ускорение LCP / TTI',
    },
    context: {
      en: 'Memory & render optimization',
      uk: 'Оптимізація пам’яті та рендеру',
      ru: 'Оптимизация памяти и рендера',
    },
  },
  {
    id: 'high-load-scale',
    value: '50k+',
    label: {
      en: 'Daily Active Users',
      uk: 'Щоденна аудиторія (DAU)',
      ru: 'Ежедневная аудитория (DAU)',
    },
    context: {
      en: 'High-load e-commerce · 10k+ SKUs',
      uk: 'High-load e-commerce · 10k+ SKU',
      ru: 'High-load e-commerce · 10k+ SKU',
    },
  },
  {
    id: 'visual-systems',
    value: '8+',
    label: {
      en: 'Interactive Visual UIs',
      uk: 'Інтерактивні візуальні UI',
      ru: 'Интерактивные визуальные UI',
    },
    context: {
      en: 'XYFlow builders, D3.js & Stripe',
      uk: 'XYFlow-білдери, D3.js і Stripe',
      ru: 'XYFlow-билдеры, D3.js и Stripe',
    },
  },
]

export const AUTHOR_SKILL_GROUPS: readonly AuthorSkillGroup[] = [
  {
    id: 'core',
    label: {
      en: 'Languages & Frameworks',
      uk: 'Мови та Фреймворки',
      ru: 'Языки и Фреймворки',
    },
    skills: [
      'TypeScript (Strict)',
      'JavaScript (ESNext)',
      'React.js 19',
      'Next.js 16',
      'Gatsby.js',
      'Node.js',
      'NestJS',
      'Python',
    ],
  },
  {
    id: 'state-viz',
    label: {
      en: 'State, UI & Visualization',
      uk: 'Стейт, UI та Візуалізація',
      ru: 'Стейт, UI и Визуализация',
    },
    skills: [
      'TanStack Query / Table',
      'Zustand',
      'Effector',
      'Redux Toolkit',
      'React Hook Form + Zod',
      'Tailwind CSS v4',
      'Shadcn (Radix UI)',
      'MUI / Ant Design',
      'XYFlow (React Flow)',
      'D3.js / Chart.js',
      'Matplotlib',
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
      'REST / GraphQL / tRPC',
      'WebSocket / SSE',
      'Swagger (OpenAPI)',
      'JWT / OAuth 2.0',
      'Stripe Embedded',
      'PostgreSQL',
      'Redis',
      'Prisma ORM / TypeORM',
      'MongoDB',
    ],
  },
  {
    id: 'quality-ai',
    label: {
      en: 'Quality, DevOps & AI-Native Workflows',
      uk: 'Якість, DevOps та AI-Native процеси',
      ru: 'Качество, DevOps и AI-Native процессы',
    },
    skills: [
      'Playwright E2E',
      'Vitest / Jest / Testing Library',
      'Docker',
      'GitHub Actions / Turborepo / Vercel',
      'Sentry & PostHog',
      'Storybook',
      'Claude Code / Cursor / OpenCode',
      'Spec-Driven & Agentic Workflows',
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
    domainGroup: 'saas-automation',
    engagement: {
      en: 'Senior Fullstack Engineer (Frontend Lead)',
      uk: 'Senior Fullstack Engineer (Frontend Lead)',
      ru: 'Senior Fullstack Engineer (Frontend Lead)',
    },
    period: {
      en: 'Mar 2024 – Jul 2026',
      uk: 'Бер 2024 – Лип 2026',
      ru: 'Мар 2024 – Июл 2026',
    },
    startMonth: '2024-03',
    endMonth: '2026-07',
    projects: ['titlepool.com', 'firsttouch.com', 'wallet.niftybridge.io', 'superscriptsystems.com'],
    featured: true,
    impactOutcome: {
      en: 'Cut LCP/TTI by 15–40%, sped up frontend incident triage by 30%, and powered 100% of checkout payments via Stripe Embedded.',
      uk: 'Знизив LCP/TTI на 15–40%, прискорив діагностику продакшен-помилок на 30% і забезпечив 100% чекаут-транзакцій через Stripe Embedded.',
      ru: 'Снизил LCP/TTI на 15–40%, ускорил диагностику продакшен-ошибок на 30% и обеспечил 100% чекаут-транзакций через Stripe Embedded.',
    },
    highlights: {
      en: [
        'Spearheaded performance optimization, reducing LCP/TTI by 15–40% and cutting memory footprint via memoization and virtualization across 2 production platforms.',
        'Engineered interactive node-based visual automation workflows using XYFlow (React Flow) with ~20 custom node types, drag-and-drop, edge routing, and Zustand state syncing.',
        'Integrated Sentry + PostHog observability, accelerating production frontend error diagnostics by 30%.',
        'Implemented Stripe Embedded UI and Elements for onboarding and payment flows across 100% of checkout transactions.',
      ],
      uk: [
        'Очолив оптимізацію продуктивності: знизив LCP/TTI на 15–40% і суттєво зменшив споживання пам’яті через мемоїзацію та віртуалізацію на 2 продакшен-платформах.',
        'Спроєктував інтерактивні вузлові конструктори візуальних автоматизацій на XYFlow (React Flow) із ~20 кастомними типами нод, drag-and-drop, маршрутизацією ребер та синхронізацією стейту в Zustand.',
        'Впровадив моніторинг Sentry + PostHog, прискоривши діагностику фронтенд-помилок у продакшені на 30%.',
        'Реалізував Stripe Embedded UI та Elements для онбордингу й платіжних сценаріїв для 100% транзакцій чекауту.',
      ],
      ru: [
        'Возглавил оптимизацию производительности: снизил LCP/TTI на 15–40% и существенно сократил потребление памяти за счёт мемоизации и виртуализации на 2 продакшен-платформах.',
        'Спроектировал интерактивные нодовые конструкторы визуальных автоматизаций на XYFlow (React Flow) с ~20 кастомными типами нод, drag-and-drop, роутингом связей и синхронизацией стейта через Zustand.',
        'Внедрил наблюдаемость Sentry + PostHog, ускорив диагностику фронтенд-ошибок в продакшене на 30%.',
        'Реализовал Stripe Embedded UI и Elements для онбординга и платёжных сценариев для 100% транзакций чекаута.',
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
      'GraphQL',
      'Node.js',
      'NestJS',
      'PostgreSQL',
      'Redis',
      'XYFlow (React Flow)',
      'React Hook Form',
      'Zod',
      'Stripe Embedded',
      'Sentry',
      'PostHog',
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
    domainGroup: 'crypto-rwa',
    engagement: {
      en: 'Middle Fullstack Engineer',
      uk: 'Middle Fullstack Engineer',
      ru: 'Middle Fullstack Engineer',
    },
    period: {
      en: 'Dec 2023 – Mar 2024',
      uk: 'Гру 2023 – Бер 2024',
      ru: 'Дек 2023 – Мар 2024',
    },
    startMonth: '2023-12',
    endMonth: '2024-03',
    projects: ['RWA Tokenization Platform'],
    featured: true,
    impactOutcome: {
      en: 'Accelerated contract-to-UI delivery by ~15% via end-to-end T3 type safety and shipped 8+ real-time D3.js financial dashboards.',
      uk: 'Прискорив доставку фіч приблизно на 15% завдяки наскрізній типізації T3 Stack і випустив 8+ real-time фінансових дашбордів на D3.js.',
      ru: 'Ускорил поставку фич примерно на 15% за счёт сквозной типизации T3 Stack и выпустил 8+ real-time финансовых дашбордов на D3.js.',
    },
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
      'Next.js',
      'TypeScript',
      'tRPC',
      'Prisma',
      'PostgreSQL',
      'Tailwind',
      'NextAuth',
      'Redux',
      'D3.js',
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
    domainGroup: 'ecommerce',
    engagement: {
      en: 'Middle Frontend Developer',
      uk: 'Middle Frontend Developer',
      ru: 'Middle Frontend Developer',
    },
    period: {
      en: 'Dec 2022 – Oct 2023',
      uk: 'Гру 2022 – Жов 2023',
      ru: 'Дек 2022 – Окт 2023',
    },
    startMonth: '2022-12',
    endMonth: '2023-10',
    projects: ['shop.kyivstar.ua', 'businessadmin.a1st.app'],
    featured: true,
    impactOutcome: {
      en: 'Scaled storefront flows for 50,000+ DAU / 10,000+ SKUs, shipped an e-commerce MVP in 4 months, and mentored 2 engineers.',
      uk: 'Масштабував вітрину під 50 000+ DAU / 10 000+ SKU, випустив e-commerce MVP за 4 місяці та провів менторинг 2 інженерів.',
      ru: 'Масштабировал витрину под 50 000+ DAU / 10 000+ SKU, выпустил e-commerce MVP за 4 месяца и вырастил 2 junior-разработчиков.',
    },
    highlights: {
      en: [
        'Contributed to high-load e-commerce platforms (including shop.kyivstar.ua), building catalog, product, and checkout flows optimized for 50,000+ DAU and 10,000+ SKUs.',
        'Engineered real-time WebSocket + Redux Toolkit synchronizations powering instant order status updates and administrative dashboards (businessadmin.a1st.app).',
        'Delivered a production e-commerce MVP from scratch in 4 months (frontend architecture, state design, i18n).',
        'Mentored 2 junior developers through code reviews and pairing to independent feature ownership.',
      ],
      uk: [
        'Розвивав високонавантажені e-commerce рішення (зокрема shop.kyivstar.ua): каталог, картки товарів та чекаут під 50 000+ DAU та каталог на 10 000+ SKU.',
        'Реалізував real-time синхронізацію даних через WebSocket і Redux Toolkit для миттєвого оновлення статусів замовлень в адмін-панелі (businessadmin.a1st.app).',
        'Випустив продакшен e-commerce MVP з нуля за 4 місяці (архітектура фронтенду, стейт, i18n).',
        'Провів менторинг 2 junior-розробників через код-рев’ю та парне програмування до самостійної доставки фіч.',
      ],
      ru: [
        'Развивал высоконагруженные e-commerce решения (включая shop.kyivstar.ua): каталог, карточки товаров и чекаут, оптимизированные под 50 000+ DAU и 10 000+ SKU.',
        'Реализовал real-time синхронизацию через WebSocket и Redux Toolkit для мгновенного обновления статусов заказов и админ-дашбордов (businessadmin.a1st.app).',
        'Выпустил продакшен e-commerce MVP с нуля за 4 месяца (архитектура фронтенда, стейт, i18n).',
        'Курировал 2 junior-разработчиков через код-ревью и парное программирование до самостоятельного владения фичами.',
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
      'Scrum',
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
    domainGroup: 'ecommerce',
    engagement: {
      en: 'Middle Frontend Developer',
      uk: 'Middle Frontend Developer',
      ru: 'Middle Frontend Developer',
    },
    period: {
      en: 'Jul 2022 – Nov 2022',
      uk: 'Лип 2022 – Лис 2022',
      ru: 'Июл 2022 – Ноя 2022',
    },
    startMonth: '2022-07',
    endMonth: '2022-11',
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
    technologies: ['React', 'Next.js', 'TypeScript', 'Redux', 'Tailwind'],
  },
  {
    id: 'aihelps',
    company: 'AIHelps',
    domain: {
      en: 'B2B E-Commerce',
      uk: 'B2B E-Commerce',
      ru: 'B2B E-Commerce',
    },
    domainGroup: 'b2b-product',
    engagement: {
      en: 'Frontend Developer',
      uk: 'Frontend Developer',
      ru: 'Frontend Developer',
    },
    period: {
      en: 'Feb 2021 – May 2022',
      uk: 'Лют 2021 – Тра 2022',
      ru: 'Фев 2021 – Май 2022',
    },
    startMonth: '2021-02',
    endMonth: '2022-05',
    projects: ['suplery.com'],
    featured: false,
    highlights: {
      en: [
        'Co-developed core frontend modules from scratch for B2B platform suplery.com using React, TypeScript, MobX (MST), and Ant Design.',
        'Translated 40+ Figma screen mockups into pixel-perfect, reusable UI components.',
        'Onboarded and mentored 3 frontend engineers and established structured Jira code review workflows.',
      ],
      uk: [
        'Співрозробляв ключові фронтенд-модулі з нуля для B2B-платформи suplery.com на React, TypeScript, MobX (MST) та Ant Design.',
        'Переніс 40+ макетів екранів із Figma у pixel-perfect перевикористовувані UI-компоненти.',
        'Провів онбординг і менторинг 3 фронтенд-інженерів та вибудував процеси код-рев’ю в Jira.',
      ],
      ru: [
        'Соразрабатывал базовые фронтенд-модули с нуля для B2B-платформы suplery.com на React, TypeScript, MobX (MST) и Ant Design.',
        'Перенёс 40+ макетов экранов из Figma в pixel-perfect переиспользуемые UI-компоненты.',
        'Провёл онбординг и менторинг 3 фронтенд-инженеров и выстроил процессы код-ревью в Jira.',
      ],
    },
    technologies: ['React', 'TypeScript', 'MobX (MST)', 'Ant Design', 'Styled Components', 'i18n'],
  },
  {
    id: 'velas',
    company: 'Velas Network AG',
    domain: {
      en: 'Crypto / Blockchain',
      uk: 'Crypto / Blockchain',
      ru: 'Crypto / Blockchain',
    },
    domainGroup: 'crypto-rwa',
    engagement: {
      en: 'Frontend Developer',
      uk: 'Frontend Developer',
      ru: 'Frontend Developer',
    },
    period: {
      en: 'May 2020 – Oct 2020',
      uk: 'Тра 2020 – Жов 2020',
      ru: 'Май 2020 – Окт 2020',
    },
    startMonth: '2020-05',
    endMonth: '2020-10',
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
 * Verbatim English LinkedIn recommendations for authentic social proof.
 * Only chrome/labels and dates are localized; quotes stay in original English.
 */
export const AUTHOR_RECOMMENDATIONS: readonly AuthorRecommendation[] = [
  {
    id: 'michael-shmulevich',
    authorName: 'Michael Shmulevich',
    authorRole: 'CEO, Superscript Systems | CTO & Co-Founder, FirstTouch',
    company: 'Superscript Systems',
    relationship: 'direct_manager',
    issuedAt: '2026-05-22',
    dateLabel: {
      en: 'May 2026',
      uk: 'Травень 2026',
      ru: 'Май 2026',
    },
    featured: true,
    avatarPath: '/avatars/michael-shmulevich.webp',
    quote:
      'Really enjoyed working with Stanislav. Beyond being a strong developer, he is someone the team could always rely on. Dedicated, professional, and easy to work with, he consistently brought a positive attitude and genuine commitment to getting things done right. He cared not only about the technical side of the work, but also about supporting the people around. Any team would be lucky to have Stanislav.',
  },
  {
    id: 'dmitry-mazurenko',
    authorName: 'Dmitry Mazurenko',
    authorRole: 'QA Engineer (Manual & Automation) | QA Lead',
    company: 'Superscript Systems',
    relationship: 'same_team',
    issuedAt: '2025-12-04',
    dateLabel: {
      en: 'Dec 2025',
      uk: 'Грудень 2025',
      ru: 'Декабрь 2025',
    },
    featured: true,
    avatarPath: '/avatars/dmitry-mazurenko.webp',
    quote:
      'I worked with Stanislav at Superscript Systems for about a year and a half, and throughout this time he proved himself as a very strong frontend developer and a reliable team player.\n\nFrom a QA perspective, I especially appreciate his quality-first mindset: Stanislav pays close attention to details, quickly identifies the root cause of issues, stays calm and constructive during bug discussions, and always delivers clean, polished results. He knows how to balance development speed with product stability — it’s easy to build a transparent workflow with him from reproducing a problem to fixing it and validating the solution.\n\nI’d also like to highlight his communication skills: Stanislav explains solutions clearly, assesses risks realistically, suggests improvements, and helps the team move forward. I confidently recommend Stanislav as a frontend engineer who is both a pleasure and highly effective to work with.',
  },
  {
    id: 'yurii-potsipukh',
    authorName: 'Yurii Potsipukh',
    authorRole: 'IT Project Manager',
    relationship: 'direct_manager',
    issuedAt: '2022-11-11',
    dateLabel: {
      en: 'Nov 2022',
      uk: 'Листопад 2022',
      ru: 'Ноябрь 2022',
    },
    featured: true,
    avatarPath: '/avatars/yurii-potsipukh.webp',
    quote:
      'It was a pleasure to work with Stas. He was one of the important parts of the successful functioning of the entire team, not only as a productive employee but also as the soul of the team. On the one hand, he is a developer who can complete the assigned tasks with high quality and on time, on the other hand, he is an open, kind person who is always ready to help his colleagues. During the joint work, Stas grew a lot as a specialist and performed tasks that required in-depth knowledge. Stas also had no problems learning new instruments.\n\nI highly recommend such a specialist, and if there is an opportunity to work in the same team, I will be very happy.',
  },
  {
    id: 'alexander-prokaziuk',
    authorName: 'Alexander Prokaziuk',
    authorRole: 'Frontend Engineer | React, TypeScript, Redux, MobX',
    relationship: 'same_team',
    issuedAt: '2024-02-28',
    dateLabel: {
      en: 'Feb 2024',
      uk: 'Лютий 2024',
      ru: 'Февраль 2024',
    },
    featured: false,
    avatarPath: '/avatars/alexander-prokaziuk.webp',
    quote:
      'For almost two years, I worked alongside Stanislav, who is one of the best frontend developers I have ever encountered. We were involved in different projects, but sometimes we had to step in for each other or offer mutual assistance. Stanislav was always willing to lend a hand and share his insights and experience. He has superb communication skills and can easily build rapport with colleagues and clients.\n\nStanislav exhibits a high level of professionalism and proficiency in his field. He is meticulous, writes neat and efficient code, uses state-of-the-art technologies and best practices. He is also adept at solving complex problems and working under pressure of deadlines. He contributed significantly to the success of our projects and the quality of our products.\n\nI respect Stanislav as a specialist and as a person. He is a dependable, responsible and amiable colleague, who creates a positive and cozy work atmosphere. I am certain that he will be a benefit for any company that is looking for a talented and experienced frontend developer.',
  },
  {
    id: 'kostya-kravtsov',
    authorName: 'Kostya Kravtsov',
    authorRole: 'Senior Quality Assurance Engineer',
    relationship: 'same_team',
    issuedAt: '2023-08-10',
    dateLabel: {
      en: 'Aug 2023',
      uk: 'Серпень 2023',
      ru: 'Август 2023',
    },
    featured: false,
    avatarPath: '/avatars/kostya-kravtsov.webp',
    quote:
      "I am pleased to provide a positive recommendation for our Front-End React developer, Stanislav. He has proven himself to be an exceptional professional and a valuable member of our team.\n\nStanislav possesses a deep understanding of Front-End, React, and modern web technologies. His ability to create complex user interfaces through effective utilization of components and hooks is impressive. He consistently finds elegant and efficient solutions to technical challenges.\n\nOne of the key aspects that makes Stanislav outstanding is his ability to collaborate effectively within the team. He actively exchanges ideas, proposes constructive solutions, and is always ready to support colleagues. His communication skills contribute to improving the development process and further the team's overall goals.\n\nI would also like to highlight Stanislav's quick adaptation to new technologies and changes in the industry. His commitment to self-improvement and exploration of new approaches makes him an invaluable asset to our team.",
  },
  {
    id: 'oleksandr-levkin',
    authorName: 'Oleksandr Levkin',
    authorRole: 'Software Engineer',
    relationship: 'same_team',
    issuedAt: '2023-08-11',
    dateLabel: {
      en: 'Aug 2023',
      uk: 'Серпень 2023',
      ru: 'Август 2023',
    },
    featured: false,
    avatarPath: '/avatars/oleksandr-levkin.webp',
    quote:
      'I worked with Stanislav together and have a good experience. Api discussion, solving issues was easy and not boring. He is always ready to help. Create features quickly and robust. Despite the fact that the project is very complex. I recommend this guy!',
  },
  {
    id: 'volodymyr-tymoshenko',
    authorName: 'Volodymyr Tymoshenko',
    authorRole: 'Back-end Developer | PHP/Symfony | Occasional Full-Stack / QA Automation',
    relationship: 'same_team',
    issuedAt: '2023-08-06',
    dateLabel: {
      en: 'Aug 2023',
      uk: 'Серпень 2023',
      ru: 'Август 2023',
    },
    featured: false,
    avatarPath: '/avatars/volodymyr-tymoshenko.webp',
    quote:
      "Stanislav one of most friendly member of a team I've ever meet! It was nice to work with him side by side.\nHe is attentive to details and business requirements. Performs tasks quickly, treats criticism adequately, works conscientiously.",
  },
  {
    id: 'andrey-hantya',
    authorName: 'Andrey Hantya',
    authorRole: 'Front End Developer (React)',
    relationship: 'same_team',
    issuedAt: '2023-08-06',
    dateLabel: {
      en: 'Aug 2023',
      uk: 'Серпень 2023',
      ru: 'Август 2023',
    },
    featured: false,
    avatarPath: '/avatars/andrey-hantya.webp',
    quote:
      "I am delighted to provide a heartfelt recommendation for Stanislav, who has been an outstanding Middle Frontend Developer. Throughout our time working together, I have witnessed firsthand his dedication, diligence, and exceptional communication skills.\n\nStanislav is an incredibly hardworking individual, always going the extra mile to deliver high-quality results. His passion for web development is evident in every project he undertakes. He has a natural talent for mentoring and guiding others, making him an invaluable asset to the team. As a mentor, he is patient, encouraging, and always eager to share his knowledge and expertise.\n\nOne of Stanislav's most impressive qualities is his genuine interest in professional growth. He consistently seeks opportunities to learn and stay updated with the latest trends and technologies in the frontend development field. His willingness to explore new concepts and tackle challenges head-on sets him apart as a true enthusiast in his craft.\n\nFurthermore, Stanislav has a positive attitude that fosters a collaborative and motivating work environment. He is always approachable and open to feedback, making him a pleasure to work with.\n\nIn conclusion, I wholeheartedly recommend Stanislav as a Strong Developer. His enthusiasm, work ethic, and mentoring abilities make him an invaluable asset to any team. I am confident that he will continue to excel in his career and achieve remarkable heights in the field of frontend development.",
  },
]

/**
 * Curated high-signal Licenses & Certifications ranked by engineering relevance.
 * All 5 credentials include optimized local WebP previews for instant modal inspection;
 * Anthropic, Google/Coursera, and Udemy Docker also link straight to official verification URLs.
 */
export const AUTHOR_CERTIFICATIONS: readonly AuthorCertification[] = [
  {
    id: 'nestjs-advanced-concepts',
    title: 'NestJS Advanced Concepts',
    issuer: 'NestJS (Official)',
    category: 'backend',
    issuedAt: '2026-10',
    dateLabel: {
      en: 'Oct 2026',
      uk: 'Жовтень 2026',
      ru: 'Октябрь 2026',
    },
    credentialId: 'cert_1t688m7q',
    previewImagePath: '/certificates/nestjs-advanced-concepts.webp',
  },
  {
    id: 'nestjs-fundamentals',
    title: 'NestJS Fundamentals',
    issuer: 'NestJS (Official)',
    category: 'backend',
    issuedAt: '2026-09',
    dateLabel: {
      en: 'Sep 2026',
      uk: 'Вересень 2026',
      ru: 'Сентябрь 2026',
    },
    credentialId: 'cert_3mrs4nn5',
    previewImagePath: '/certificates/nestjs-fundamentals.webp',
  },
  {
    id: 'anthropic-claude-code',
    title: 'Claude Code in Action',
    issuer: 'Anthropic',
    category: 'ai',
    issuedAt: '2026-07',
    dateLabel: {
      en: 'Jul 2026',
      uk: 'Липень 2026',
      ru: 'Июль 2026',
    },
    credentialId: 'cirfruw735en',
    verifyUrl: 'https://verify.skilljar.com/c/cirfruw735en',
    previewImagePath: '/certificates/anthropic-claude-code.webp',
  },
  {
    id: 'google-ai-app-building',
    title: 'AI for App Building',
    issuer: 'Google (via Coursera)',
    category: 'ai',
    issuedAt: '2026-06',
    dateLabel: {
      en: 'Jun 2026',
      uk: 'Червень 2026',
      ru: 'Июнь 2026',
    },
    credentialId: '9YSSAPK599B5',
    verifyUrl: 'https://www.coursera.org/account/accomplishments/verify/9YSSAPK599B5',
    previewImagePath: '/certificates/google-ai-app-building.webp',
  },
  {
    id: 'udemy-docker-complete',
    title: 'Docker — Complete Docker Course',
    issuer: 'Udemy',
    category: 'devops',
    issuedAt: '2026-09',
    dateLabel: {
      en: 'Sep 2026',
      uk: 'Вересень 2026',
      ru: 'Сентябрь 2026',
    },
    credentialId: 'UC-12f95ff9-ca00-4264-b556-a2feeb673294',
    verifyUrl: 'https://ude.my/UC-12f95ff9-ca00-4264-b556-a2feeb673294',
    previewImagePath: '/certificates/udemy-docker-complete.webp',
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
