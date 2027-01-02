<div align="center">

<h1>Workfolio &amp; Engineering Knowledge Base</h1>

<p>
  Production-grade Full-Stack TypeScript monorepo uniting an <strong>Editorial Workfolio CV</strong>, a JWT-protected <strong>Engineering Knowledge Base</strong>, <strong>5 Interactive Labs</strong>, and a <strong>Provider-Agnostic <code>$0/mo</code> AI Concierge</strong>.
</p>

<p>
  <a href="https://greatest-workfolio.vercel.app"><strong>Live Production App</strong></a>
  &nbsp;·&nbsp;
  <a href="https://greatest-workfolio.vercel.app/architecture">Architecture &amp; 19 ADRs</a>
  &nbsp;·&nbsp;
  <a href="https://greatest-workfolio.vercel.app/cv">Interactive CV</a>
  &nbsp;·&nbsp;
  <a href="https://greatest-workfolio.vercel.app/llms.txt"><code>/llms.txt</code></a>
  &nbsp;·&nbsp;
  <a href="https://greatest-workfolio.vercel.app/llms-full.txt"><code>/llms-full.txt</code></a>
  &nbsp;·&nbsp;
  <a href="https://greatest-workfolio.vercel.app/api/capabilities"><code>/api/capabilities</code></a>
</p>

<p>
  <a href="https://greatest-workfolio.vercel.app"><img src="https://img.shields.io/badge/Live-greatest--workfolio.vercel.app-10B981?style=flat-square&logo=vercel&logoColor=white" alt="Live Production" /></a>
  <a href="https://github.com/Kri4evskiy/greatest-portfolio/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Kri4evskiy/greatest-portfolio/ci.yml?style=flat-square&logo=github&label=CI" alt="CI" /></a>
  <img src="https://img.shields.io/badge/Cloud_Cost-$0%2Fmo_EU-0F172A?style=flat-square" alt="Zero Dollar Cloud" />
  <img src="https://img.shields.io/badge/Node.js-24_LTS-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 24 LTS" />
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
  <img src="https://img.shields.io/badge/NestJS-12_ESM-E0234E?style=flat-square&logo=nestjs&logoColor=white" alt="NestJS 12 ESM" />
  <img src="https://img.shields.io/badge/TypeScript-7.1-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 7.1" />
  <img src="https://img.shields.io/badge/Prisma-7-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma 7" />
  <img src="https://img.shields.io/badge/Turborepo-Monorepo-EF4444?style=flat-square&logo=turborepo&logoColor=white" alt="Turborepo" />
  <img src="https://img.shields.io/badge/Biome-2.6-60A5FA?style=flat-square&logo=biome&logoColor=white" alt="Biome 2.6" />
  <img src="https://img.shields.io/badge/Docker-Multi--Stage-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
</p>

</div>

| Layer                   | Live Production (`$0/mo` EU Frankfurt)                                                                                                                        |
| :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Web & Edge**          | **Vercel Hobby (`fra1`)** — Next.js 16 App Router (SSG/RSC), React 19 Compiler, Edge Web Crypto JWT Proxy, `A+` CSP/HSTS                                      |
| **API & AI Gateway**    | **Render Free (EU)** — NestJS 12 Native ESM, `Prisma 7`, Strategy-Pattern AI Gateway (`Groq` / `OpenRouter` / `Cloudflare AI` / `NIM` / `LocalFallback`), SSE |
| **Database & Cache**    | **Neon.tech** (`PostgreSQL 18`, Scale-to-Zero) + **Upstash Redis EU** (TLS `rediss://`, Lua Rate Limiting, Cache-Aside, `ZSET`, Rotating Refresh Auth)        |
| **Observability & Ops** | **Sentry v11** (`/monitoring` tunnel + API scrubbing) · **PostHog EU** (`/ingest` proxy + replays) · **Telegram Admin Ops** (signed webhooks)                 |

---

## 🤖 Spec-Driven & AI-Native Engineering Workflow

This repository intentionally ships [`AGENTS.md`](./AGENTS.md) and domain-scoped specifications under [`.agents/`](./.agents/) as part of a disciplined **Spec-Driven, AI-Native Engineering Workflow**:

- **Human Architect Ownership:** All architectural decisions (19 ADRs), `FSD-Modular` & 4-tier `NestJS` boundaries, Zero-Trust security invariants, `$0/mo` EU FinOps capacity limits, and release verifications are designed, reviewed, and owned by the author.
- **Bounded Context Routing:** Instead of ad-hoc prompting, [`AGENTS.md`](./AGENTS.md) routes AI agents to narrow domain specs (`.agents/{frontend,backend,architecture,testing}/*`), preventing architectural drift, circular imports, and token waste.
- **Mechanical Quality Gates:** Every change is enforced by strict `TypeScript 7` (`noUncheckedIndexedAccess`), `Biome.js` (`noImportCycles: error`), `Lefthook` pre-commit hooks, `actionlint`, and a 4-tier automated test pyramid (`Vitest` + `Supertest` + live Postgres/Redis `db-integration` + `Playwright`) in GitHub Actions.

---

## 🏗️ Architecture Topology

```mermaid
flowchart LR
    subgraph Client["Client Tier"]
        Browser["Next.js 16 Web (RSC / SSG + AI Widget)"]
    end

    subgraph Edge["Edge Security & Gateway"]
        Proxy["Edge Proxy (src/proxy.ts)"]
    end

    subgraph Services["Core Backend Services"]
        API["NestJS 12 API (apps/api)"]
        Telemetry["Telemetry Microservice (TCP :4001)"]
    end

    subgraph ExternalAI["Optional $0 AI & Bot Defense"]
        LLMs["Free-Tier LLMs (Groq / OpenRouter / CF / NIM)"]
        Turnstile["Cloudflare Turnstile"]
    end

    subgraph Data["Persistence & Contracts"]
        DB[("PostgreSQL (Neon / Docker)")]
        Redis[("Redis (Upstash TLS / Docker)")]
        Schemas["@repo/shared-schemas (Zod v4)"]
    end

    Browser -->|HTTP Requests| Proxy
    Proxy -->|"Validated JWT & /api/*"| API
    API -->|Prisma ORM| DB
    API -->|"ioredis Lua / Cache / AI Quotas"| Redis
    API <-->|TCP Events & Stats| Telemetry
    API -.->|HTTPS SSE + 60s Circuit Breaker| LLMs
    API -.->|siteverify| Turnstile
    API -.->|"Live SSE · Telemetry & AI Chat"| Browser
    Schemas -.->|Shared DTOs & SSoT| Browser & API & Telemetry
```

---

## ⚡ Quick Start (Onboarding in 3 Commands)

The project is built as a unified monorepo powered by **`pnpm workspaces`** ([`pnpm-workspace.yaml`](./pnpm-workspace.yaml)) and **`Turborepo`** ([`turbo.json`](./turbo.json)).
**You do NOT need to navigate into nested directories (`apps/*`, `packages/*`) or install dependencies manually** — a single root command bootstraps all packages across the workspace.

### Prerequisites

- **Node.js:** `>= 24.0.0`
- **pnpm:** `>= 12.x` (`pnpm@12.29.0`, activate via `corepack enable` or `npm install -g pnpm@latest`)

### Option 1: Instant Local Run (Zero Database or Docker Setup Required)

The backend features a resilient `PrismaService` fallback layer: if a local PostgreSQL instance is unavailable, the API automatically falls back to an in-memory store while preserving all `Prisma` contracts, `JWT HttpOnly Cookies`, and real-time `SSE` streaming.

```bash
# 1. Clone the repository
git clone https://github.com/Kri4evskiy/greatest-portfolio.git
cd greatest-portfolio

# 2. Install workspace dependencies in a single step
pnpm install

# (Optional) Explicitly run the setup script (creates .env, builds @repo/shared-schemas, and generates Prisma Client):
# pnpm run setup

# 3. Start all services in parallel (Next.js 16 + NestJS 12 API + Telemetry Microservice)
pnpm run dev
# (The adaptive runner scripts/dev-runner.mjs runs Turborepo, and seamlessly falls back
# to pnpm workspaces if native binaries are blocked, e.g. by Windows Smart App Control)
```

Once running, open in your browser:

- 🌐 **Frontend (Workfolio CV & Knowledge Base):** [http://localhost:3000](http://localhost:3000)
- ⚙️ **Backend API Healthcheck:** [http://localhost:4000/api/health](http://localhost:4000/api/health)
- 📡 **Live SSE Telemetry Stream:** [http://localhost:4000/api/telemetry/stream](http://localhost:4000/api/telemetry/stream)
- 🎨 **UI Kit Storybook (optional standalone command):** `pnpm --filter @repo/ui storybook` ([http://localhost:6006](http://localhost:6006))

---

### Option 2: Full Docker Stack (PostgreSQL 16 + Redis 7 + Microservice + API + Web)

We provide two distinct Docker Compose configurations separating **1-Command Local Reviewer Demo** from **Strict Production Deployment**:

#### 2A. Local Reviewer Demo (`docker-compose.yml` — Zero `.env` Required)

Spins up the entire containerized topology (`postgres:16-alpine` + `redis:7-alpine` + `telemetry-ms` + `api` + `web`) with `WORKFOLIO_DEMO_MODE=true` and pre-aligned reviewer demo credentials so any Team Lead or CTO can evaluate the full stack in one command:

```bash
docker compose up --build -d
```

#### 2B. Strict Production (`docker-compose.prod.yml` — Fail-Fast Secrets & Isolated DB/Redis)

Enforces non-default secrets (`JWT_SECRET >= 32` chars, `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `WEB_ORIGIN`, `NEXT_PUBLIC_SITE_URL`, optional `BREVO_API_KEY` + `MAIL_FROM`, configurable `TRUST_PROXY_HOPS`) at both Docker Compose parse time (`${VAR:?error}`) and NestJS startup (`WORKFOLIO_DEMO_MODE` disabled), applies container hardening (`no-new-privileges`, `cap_drop: ALL`, `read_only` + `tmpfs`, `pids_limit`, healthchecks), and completely unpublishes PostgreSQL (`5432`) and Redis (`6379`) ports from the host machine:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up --build -d
```

---

## 🔑 Local Dev / Demo Accounts & Testing RBAC (for Team Leads / Recruiters)

Public routes (`/`, `/architecture`, `/cv`, `/privacy`) open immediately with zero auth friction, while the **Engineering Knowledge Base** (`/knowledge-base**`), **Interactive Engineering Lab** (`/lab**`), and **System Observability Inspector** (`/system-status`) are strictly guarded behind **Production JWT Authentication** (`Email + Password` with async `scrypt`, strict email verification via 6-digit OTP / magic link, Google & GitHub OAuth 2.0 PKCE, `15m` HS256 `HttpOnly` Access JWT + `7d` rotating Refresh Token, and Edge Proxy Silent Refresh).

When running locally (`pnpm run dev` or `docker compose up --build -d` with `WORKFOLIO_DEMO_MODE=true`), the backend automatically seeds two pre-verified accounts (both in PostgreSQL and In-Memory fallback) so reviewers can test all RBAC tiers immediately without setting up an email provider:

| Role        | Email                 | Password              | Access Scope                                                                                                                                                             |
| :---------- | :-------------------- | :-------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`USER`**  | `demo@workfolio.dev`  | `WorkfolioDemo2026!`  | Full Knowledge Base (`/knowledge-base**`), Interactive Engineering Lab (`/lab**`), article reactions, multi-device onboarding sync, and public `/system-status` modules. |
| **`ADMIN`** | `admin@workfolio.dev` | `WorkfolioAdmin2026!` | Everything in `USER` **plus** Admin-Only Diagnostics (`/api/telemetry/admin-diagnostics`) and the Cloud FinOps Control Plane (`@Roles('ADMIN')`).                        |

> [!NOTE]
> **Strict Production Isolation:** Local demo accounts, quick-fill buttons inside `AuthModal`, and `[DEV MAIL]` console OTP printing are **strictly disabled in cloud production** (`NODE_ENV=production` without `WORKFOLIO_DEMO_MODE=true`). In production, new accounts verify via HTTPS transactional email (**Brevo**), and the owner `ADMIN` account is provisioned out-of-band via `ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm --filter @repo/api seed:admin`.

<details>
<summary><strong>Testing New Account Sign-Up Locally (Zero SMTP Required)</strong></summary>

1. Open [http://localhost:3000](http://localhost:3000) and click **`Base of Knowledge`** (or **`Live Status`**) in the header — Edge Proxy redirects to `/?unlock=access&redirect=...` and opens the minimalist Privacy-First **`AuthModal`**.
2. Either sign in instantly using the local dev quick-fill buttons / table credentials above, **or** switch to **`Sign Up`**, enter any email + password (`>= 5` chars with live 4-bar strength meter), and submit.
3. Without `BREVO_API_KEY` (or when `MAIL_ENABLE_IN_DEV` is `false`, the local dev / Docker demo default), `MailModule` prints the **6-digit verification OTP** and **single-use verification URL** directly into the `apps/api` terminal (`[DEV MAIL]`). Enter the 6-digit code in the modal (or open the link) to verify, receive `HttpOnly` JWT cookies, and land on your requested route.

</details>

---

## 🛠️ Monorepo Commands & Quality Gates

| Command                            | Description                                                                                                          |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------------- |
| `pnpm install`                     | Installs all `apps/*` and `packages/*` dependencies                                                                  |
| `pnpm run dev`                     | Starts all services in parallel (Turborepo with automatic fallback to `pnpm workspaces`)                             |
| `pnpm run build`                   | Production build across all packages and apps via `Turborepo`                                                        |
| `pnpm run lint` / `lint:fix`       | Fast linting & formatting via `Biome.js` (Rust)                                                                      |
| `pnpm run typecheck`               | Strict TypeScript 7 validation (`tsc --noEmit`) across all workspaces                                                |
| `pnpm run test`                    | Runs all `Vitest` unit & integration suites (`@repo/shared-schemas`, `@repo/web`, `@repo/api`, `@repo/telemetry-ms`) |
| `pnpm --filter @repo/api test:e2e` | Runs full `AppModule` + `Supertest` HTTP E2E integration tests in `apps/api/test/`                                   |
| `pnpm --filter @repo/web test:e2e` | Runs `Playwright` POM browser E2E against compiled production `@repo/api` + `@repo/web` servers                      |
| `pnpm --filter @repo/ui storybook` | Starts the interactive **Storybook 11** component showcase on port `6006`                                            |

<details>
<summary><strong>Full CLI Reference, Coverage & E2E Runbook</strong></summary>

All unit and HTTP E2E suites run locally in-memory without external PostgreSQL, Redis, or Docker setup (powered by `PrismaService` In-Memory fallback and `WORKFOLIO_DEMO_MODE=true`):

```bash
# Bootstrap .env, @repo/shared-schemas build & Prisma Client
pnpm run setup

# Direct pnpm workspace runners (bypassing turbo.exe if needed)
pnpm run dev:pnpm
pnpm run build:pnpm
pnpm run typecheck:pnpm
pnpm run clean-cache      # prunes .turbo/cache + removes coverage/playwright/tsbuildinfo (--all, --keep=N)
pnpm run clean-cache:next # same as clean-cache + clears apps/*/.next caches

# Code Coverage via V8 (per-package or unified report -> coverage/index.html) + Vitest UI (:5124)
pnpm run test:coverage
pnpm exec vitest run --coverage
pnpm run test:ui

# Full-Stack Browser E2E (Playwright Chromium against compiled prod servers)
pnpm --filter @repo/web exec playwright install chromium
pnpm run build && pnpm run test:e2e
```

> [!TIP]
> **IDE Testing Explorer:** [vitest.config.mts](./vitest.config.mts) indexes `packages/*` and `apps/*`, while [`.vscode/settings.json`](./.vscode/settings.json) binds Playwright to [`apps/web/playwright.config.ts`](./apps/web/playwright.config.ts) so all `Vitest` and `Playwright` tests appear natively inside the IDE Testing sidebar.

</details>

<details>
<summary><strong>DX Resilience & Windows Smart App Control (SAC)</strong></summary>

Modern Windows 11 installations enforce **Smart App Control (SAC)**, which may block unsigned ecosystem binaries (such as `turbo.exe` inside `@turbo/windows-64`, raising `spawn UNKNOWN / 0x800711C7`).

- `scripts/dev-runner.mjs` performs a pre-flight probe on Turborepo availability.
- If the OS blocks the binary, the runner logs a clear warning and **transparently falls back to native `pnpm workspaces`**, guaranteeing 1-command onboarding on any machine.
- In CI/CD and Docker (Linux), native `Turborepo`, `turbo prune`, and remote caching operate at 100% speed.

</details>

---

## 🏛️ Architectural Stack (18 Architecture Decision Records — ADRs)

1. **Monorepo Orchestration:** `pnpm` Workspaces + `Turborepo`
2. **DX & Code Quality:** `TypeScript (Strict)` + `Biome.js` + `Lefthook` + `Vitest/Playwright` (lean `pre-commit` gate preserving caching + 4-tier testing pyramid)
3. **Frontend Platform:** `Next.js 16 (App Router)` — hybrid SSG + SSR + RSC + Edge Proxy (`src/proxy.ts`)
4. **State Separation:** `TanStack Query v5` (server cache) + `Zustand` (client UI state)
5. **Browser Database:** `IndexedDB` (`idb-keyval` + TanStack Query Persister with 24h TTL)
6. **Forms & End-to-End Validation:** `React Hook Form` + `Zod` (`packages/shared-schemas`)
7. **UI System & Documentation:** `Tailwind CSS v4` + `Radix UI` + `Storybook 11`
8. **Tables & Auto-Memoization:** `TanStack Table` (Tech Radar + ADR) & `React 19 Compiler` (boundary isolation `'use no memo'`)
9. **Content & Visualization:** `MDX` (Zero-Eval HAST + `Shiki v4`) + `WebP` media grids + interactive `D3.js` graphs
10. **Core Backend:** `NestJS 12` (Native ESM, modular DI architecture, global `ConfigurableModuleBuilder` adapters)
11. **Security:** `Full Auth` (`crypto.scrypt`, OTP, `15m` zero-PII `HttpOnly` JWT + `7d` Rotating Refresh, Google OIDC & GitHub OAuth 2.0 PKCE) + `RBAC` (`GUEST` / `USER` / `ADMIN`)
12. **Database & ORM:** `PostgreSQL` (`Neon.tech` / Docker Postgres) + `Prisma 7 ORM` (Rust-free Wasm + Native ESM + `@prisma/adapter-pg`)
13. **Microservices & Real-Time:** `@nestjs/microservices` (`apps/telemetry-ms`, TCP `:4001` in Docker Compose / VPS, graceful in-process fallback on single-container Render Free) + `Server-Sent Events (@Sse)`
14. **Infrastructure:** `Docker` (Multi-stage builds with `turbo prune`, `node:24-alpine`) + `Docker Compose`
15. **Observability:** **Live Production Stack** — `Sentry v11` (`workfolio-web` `/monitoring` tunnel + `workfolio-api` Node ESM `--import` & 5xx-only `SentryExceptionFilter`), `PostHog EU` (`posthog-js` `/ingest` proxy + `posthog-node` + Session Replay cross-linking), and `Telegram Admin Ops` (signed `/api/webhooks/sentry` & `/api/webhooks/posthog` + Admin-Only UI Guard on `/system-status`); graceful no-op in local `dev` unless `*_ENABLE_IN_DEV=true`
16. **Localization (i18n):** `next-intl` (App Router RSC, `EN` default + `UA` / `RU`) + colocated `*.{en,uk,ru}.mdx` articles
17. **Distributed Cache, Rate Limiting & Sessions:** `Redis` (`Upstash EU` TLS `rediss://` + `ioredis`: Lua `RedisThrottlerStorage`, Cache-Aside with TTL Jitter, `ZSET` Trending Leaderboard, Lua refresh rotation, Zero-SQL session revocation, single-use OAuth PKCE state)
18. **Provider-Agnostic Free-Tier AI Assistant Gateway:** Zero-dependency `fetch` + Strategy Pattern (`Groq`, `OpenRouter :free`, `Cloudflare Workers AI`, `NVIDIA NIM`, `LocalFallbackAdapter`), 60s circuit breakers, Cloudflare Turnstile (`action=ai_chat` + Redis replay shield), signed `kb_ai_guest_id` cookie + 6-key atomic Redis Lua anti-VPN quotas, Tier 0/1 caching & Single-Flight, KV-prefix grounding (`< 1,800` input tokens) + XSS-safe declarative `AiSafeMarkdown`

---

## 📂 Monorepo Structure

```text
greatest-portfolio/
├── .agents/                    # Hierarchical AI context and ADR documentation system
│   ├── tech-debt-backlog.md    # Product backlog, tech debt, and Post-MVP roadmap
│   ├── dependency-maintenance.md # Upstream workarounds and monthly dependency audit log
│   ├── skills/                 # Reusable domain skills (Workfolio, React/Next, RHF, Planning)
│   ├── architecture/           # ADR catalog, CI/CD, shared contracts, Docker & Observability
│   ├── testing/                # Testing pyramid guide (Vitest, SWC ESM, MSW v3, Supertest, Playwright)
│   ├── frontend/               # Next.js rules, Workfolio UI, Storybook, State, Auth
│   └── backend/                # NestJS standards, JWT Security, Prisma, Microservices & SSE
├── .github/                    # GitHub Actions CI/CD (ci.yml, security-audit.yml, api-keep-alive.yml, setup-workspace)
├── apps/
│   ├── web/                    # Next.js 16 App Router (FSD-Modular: app ➔ widgets ➔ features ➔ entities ➔ shared)
│   ├── api/                    # Core NestJS 12 backend (ESM) + Prisma + Redis + SSE Stream
│   └── telemetry-ms/           # Telemetry & analytics microservice (@nestjs/microservices)
├── packages/
│   ├── shared-schemas/         # Shared Zod schemas and TypeScript types for web and API (ESM)
│   └── ui/                     # Workfolio UI kit (Tailwind v4 + Radix UI + Storybook 11)
├── docker/                     # Optimized 3-stage Dockerfiles (turbo prune --docker)
├── scripts/                    # Automation scripts (bootstrap-env.mjs, dev-runner.mjs, clean-cache.mjs)
├── AGENTS.md                   # Root AI context router
├── biome.json                  # Unified Rust-based linter and formatter
├── docker-compose.yml          # Zero-friction local reviewer demo stack (WORKFOLIO_DEMO_MODE=true)
├── docker-compose.prod.yml     # Strict production stack (fail-fast secrets & isolated Postgres & Redis)
├── lefthook.yml                # Pre-commit Git hooks (Biome check + Typecheck)
├── pnpm-workspace.yaml         # Monorepo package boundaries and allowBuilds security list
├── tsconfig.base.json          # Root strict TypeScript configuration
├── turbo.json                  # Turborepo task pipeline and caching rules
└── vitest.config.mts           # Root Vitest workspace projects config (for IDE Testing Explorer & root CLI runs)
```

## 🧭 Architecture Documentation Navigation

- [Frontend Web App Guide (`apps/web/README.md`, RU)](./apps/web/README.md)
- [Backend API Service Guide (`apps/api/README.md`, RU)](./apps/api/README.md)
- [Root AI Context Router (`AGENTS.md`)](./AGENTS.md)
- [FSD-Modular Frontend Architecture (`.agents/frontend/architecture-fsd-modular.md`)](./.agents/frontend/architecture-fsd-modular.md)
- [NestJS Enterprise Modular Backend Architecture (`.agents/backend/development.md`)](./.agents/backend/development.md)
- [Tech Debt & Post-MVP Roadmap (`.agents/tech-debt-backlog.md`)](./.agents/tech-debt-backlog.md)
- [Testing Strategy & Enterprise Testing Guide (`.agents/testing/testing-strategy.md`)](./.agents/testing/testing-strategy.md)
- [Full Catalog of 19 ADRs: Why, Where & How (`.agents/architecture/adr-stack.md`)](./.agents/architecture/adr-stack.md)
