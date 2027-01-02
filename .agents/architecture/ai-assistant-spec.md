# Provider-Agnostic Free-Tier Workfolio AI Assistant — Implementation Spec (v3 Approved)

> **Status:** Approved v3 Blueprint (ready for phased execution starting at Phase 0).
> **Budget:** Strictly `$0/mo` with zero credit cards attached to LLM providers (hard Denial-of-Wallet ceiling).
> **User-Approved Security Deltas (Global Invariant #10):**
> 1. **Capability-Gated Turnstile CSP:** Allow `https://challenges.cloudflare.com` in `script-src` and `frame-src` inside `apps/web/config/security-headers.config.ts` ONLY when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is configured (`turbo.json` `tasks.build.env` updated accordingly).
> 2. **Anti-VPN Quota Cookie (`kb_ai_guest_id`):** Strictly necessary `HttpOnly`, `SameSite=Lax`, `Secure` (prod), `Path=/api/ai`, `24h` TTL HMAC-SHA256 signed random UUID (`0` PII), documented in `apps/web/src/app/[locale]/privacy/page.tsx`.

---

## 1. Scope & High-Level Architecture

Public, zero-friction AI concierge on open routes (`/`, `/architecture`, `/cv`) grounded strictly in public portfolio data (`@repo/shared-schemas` SSoT + live `/api/capabilities`), with zero leaks of JWT-protected `/knowledge-base/**` notes.

```text
Browser (Guest / User)
  ├── Lazy load AiAssistantSheet on FAB click (0 KB initial bundle; z-40 below AuthModal z-50)
  ├── Invisible Cloudflare Turnstile (action='ai_chat', Guests only, loaded lazily on sheet open)
  └── POST /api/ai/chat (JSON + kb_ai_guest_id -> SSE text/event-stream)
        └── Vercel Rewrite (/api/*) [Plan B: App Router streaming route if buffered]
              └── NestJS 12 AiController (@SkipTimeout, CsrfOriginMiddleware, ZodValidationPipe, Optional JWT)
                    ├── TurnstileService (siteverify: success + hostname + action + idempotency_key + Redis replay shield)
                    ├── AiQuotaService (1x Atomic 6-key Redis Lua: 3/min, MAX(IP,Cookie)<=3 Guest, User<=10, IP<=25, Global<=180)
                    ├── AiCacheService (Tier 0 Curated Starters 0-tok/0-quota + Tier 1 Redis 24h±10% + Single-Flight Map)
                    ├── AiContextBuilderService (Static KV-Prefix + MiniSearch BM25 <1800 tok + Off-Topic Guard + Unicode Tag sanitizer)
                    └── AiGatewayService (Strategy Pattern Adapters + 60s Circuit Breaker + OnModuleDestroy abort)
                          ├── Wave 1: Groq Free LPU (250 chars / 800 out tok)
                          ├── Wave 2: OpenRouter :free (250 chars / 1200 out tok)
                          ├── Wave 3: Cloudflare Workers AI (250 chars / 1000 out tok, inside 10k Neurons/d)
                          ├── Wave 4: NVIDIA NIM curated 1-2 chat models (250 chars / 1400 out tok, non-commercial eval)
                          └── Wave 0 / Fallback: LocalDeterministicAdapter (250 chars, $0, Demo/Offline/Circuit-Open)
```

### In-Scope vs Out-of-Scope

- **In-Scope:** Public SSoT grounding (CV, experience, 19 ADRs, public `this-project` summaries, live capabilities); Zero-DB Keyword Retriever + Provider Prompt Prefix KV-Caching (`< 1,800` input tokens); Tier 0 Curated Starters + Tier 1 Normalized Redis Cache + Single-Flight; 100% Read-Only Q&A (zero tool calling, zero DB writes); 4–6 curated providers with per-provider input/output limits + mobile-friendly `(i)` Info Popover; ephemeral `sessionStorage` chat draft (max 6 turns, survives OAuth redirect).
- **Consciously Out-of-Scope:** Protected KB notes for `GUEST`; `pgvector` / Embeddings RAG (wakes Neon Scale-to-Zero); `RedisVL` Semantic Cache (unsupported on Upstash Free); Agentic Tool Calling (OWASP LLM06); raw 80-model dropdowns; direct CN cloud APIs; Gemini Free Tier (EU/EEA consumer ToS restriction); Mistral API (`HTTP 402`); DB persistence of guest chats.

---

## 2. Architecture Decisions & Free-Tier Math (Dec 2026)

### 2.1. Native `fetch` + Strategy Pattern vs Official `@nestjs/ai` (+ `ai` v7)

- **Chosen:** Zero-dependency `AiProviderAdapter` Strategy interface + reusable ~100-line `OpenAiCompatibleAdapter` over Node 24 native `fetch`.
- **Why NOT `@nestjs/ai` for this widget (4 concrete reasons):**
  1. Our pipeline is non-linear (`Turnstile -> 6-key Lua -> Tier 0 Curated -> Tier 1 Cache -> Single-Flight Map -> Per-Provider Failover -> custom Zod SSE meta/delta/done envelope`), conflicting with `@nestjs/ai`'s direct `useChat()` streaming abstraction.
  2. Our bot is 100% Read-Only (we don't use `@AgentFunction()` tool calling or `generateObject` structured outputs), and all 4 cloud providers share the exact same OpenAI Chat Completions SSE contract (`POST .../v1/chat/completions`, `stream: true`).
  3. Free-tier OpenAI-compatible gateways occasionally emit quirks (`HTTP-Referer`, non-standard `429` headers, `reasoning_content` on Qwen/DeepSeek) that are trivial to fix in our 100-line adapter vs buried in `node_modules`.
  4. Zero dependency churn against our bleeding-edge stack (`NestJS 12.7`, `Zod 4.6`, `TypeScript 7.1`, `Node 24` Native ESM, `Render Free 512 MB`).
- **When `@nestjs/ai` DOES win:** Documented in dedicated sibling KB blueprint (Article #2 in `apps/web/content/nestjs/ai-mcp/`): Structured Output curation pipelines (e.g. future Automated Tech & AI News Hub), `@AgentFunction()` RBAC SaaS tools, multi-vendor proprietary stacks (Anthropic + OpenAI + Gemini), and Human-in-the-Loop workflows.

### 2.2. Per-Provider Token Profiles (Accounting for Cyrillic BPE `×1.6–2.0` Penalty)

Russian/Ukrainian BPE tokenization consumes `1.6×–2.0×` more tokens per word than English. All concrete model IDs live in env vars (never hardcoded in UI):

| Wave    | UI Alias                 | Free-Tier Ceiling (`12/2026`, no card)             | `maxInputChars` / `maxOutputTokens` | Notes                                                                                           |
| :------ | :----------------------- | :------------------------------------------------- | :---------------------------------: | :---------------------------------------------------------------------------------------------- |
| Default | `Auto (Smart Fallback)`  | Combined pool (`Global 180/day`)                   |            `250` / `900`            | Instant Tier 0 starters (`0` tok) + auto-failover                                               |
| Wave 1  | `Groq · Fast LPU`        | ~10 RPM · ~100 RPD · `8k TPM / 200k TPD`           |            `250` / `800`            | `GROQ_MODEL` (default `qwen/qwen3.8-27b`), `<300ms` TTFT                                        |
| Wave 2  | `OpenRouter · Free Pool` | 20 RPM · `50 RPD` (`openrouter/free`)              |           `250` / `1,200`           | `OPENROUTER_MODEL` (default `openrouter/free`)                                                  |
| Wave 3  | `Cloudflare · Edge AI`   | `10,000 Neurons/day` (inside `180/day` global cap) |           `250` / `1,000`           | `CLOUDFLARE_AI_MODEL` (`@cf/meta/llama-3.1-8b-instruct-fp8-fast`), explicit no-training privacy |
| Wave 4  | `NVIDIA NIM · Deep`      | `~40 RPM` (non-commercial dev eval)                |           `250` / `1,400`           | Curated 1–2 chat models via `NVIDIA_NIM_MODEL` (never 80-item dropdown)                         |
| Wave 0  | `Local · Offline`        | Unlimited (`0ms`, `$0`)                            |   `250` / `1,200` (deterministic)   | Demo mode, local dev without keys, or Global Circuit Open                                       |

### 2.3. Single Source of Truth (Fixing `turbo prune` Docker Isolation) & KV-Prefix Caching

- `packages/shared-schemas/src/tech-radar.schema.ts` already holds all 19 localized ADRs, whereas `apps/web/src/entities/workfolio-profile/author-profile.ts` currently holds `AUTHOR_PROFILE`, `COMMERCIAL_EXPERIENCE`, and `AUTHOR_SKILL_GROUPS` (invisible inside `turbo prune @repo/api --docker`!).
- **Fix:** Extract pure profile data + curated `THIS_PROJECT_PUBLIC_GUIDES` summaries into `workfolio-profile.schema.ts` inside `packages/shared-schemas/src/` and re-export from `apps/web/src/entities/workfolio-profile/author-profile.ts`.
- **Provider KV-Prefix Caching:** Place `STATIC_SYSTEM_RULES` + `STATIC_CORE_PROFILE` (~550 tokens, byte-identical per locale) strictly FIRST in the system message, followed by dynamic keyword-matched Top-4 ADRs / Top-2 projects / Top-3 guides / live capabilities (~700–1,100 tokens). Total input stays `< 1,800` tokens (safe under Groq's `8k TPM`).

### 2.4. Multi-Tier Caching, Single-Flight & Upstash Command FinOps (`180/day`)

- **Tier 0 (Curated Starters in `Auto`):** 4 localized starter chips (`stack_overview`, `zero_dollar_cloud`, `commercial_experience`, `security_architecture`) return instant curated answers (`source: 'curated'`, `0` LLM tokens) and **do NOT decrement** the guest `3/day` live quota (only guarded by `10 req/min` anti-spam burst). Explicit provider selection runs live once and caches for `24h ± 10%` jitter.
- **Tier 1 (Normalized Question Cache):** For single-turn questions (`history.length === 0`), normalize (strip invisible Unicode -> lowercase -> strip punctuation -> SHA-256 16 hex) -> key `ai:cache:v1:<locale>:<provider>:<hash>`, `TTL 86400s ± 10%` via `redisService.setJsonWithJitter`.
- **Single-Flight Coalescing:** Bounded in-process `inFlight = new Map<string, Promise<CachedAiPayload>>()` (`maxEntries = 100`) coalesces simultaneous cold requests into 1 upstream LLM call.
- **Upstash Budget Check:** `180` live misses × 3 cmds (`540`) + `~200` cache hits × 2 cmds (`400`) = `~940 cmds/day` ≈ `~28.2k cmds/month` (`< 5.7%` of 500k Free quota).

---

## 3. Security Architecture (OWASP LLM Top 10 + 4-Layer Anti-VPN + 6-Key Lua)

### 3.1. 4-Layer Anti-VPN & Anti-Abuse Defense (Without Hardware IMEI/MAC)

Browsers cannot read hardware IMEI/MAC/CPU IDs, and DIY Canvas/WebGL fingerprinting violates EU ePrivacy consent rules. Enterprise defense relies on 4 stacked layers:

1. **Signed `HttpOnly` Cookie (`kb_ai_guest_id`, `Path=/api/ai`, `24h`, 0 PII):** HMAC-SHA256 signed with derived key (`HMAC(JWT_SECRET, 'ai-guest')`). Atomic Lua checks `MAX(guestIpCount, guestCookieCount) < 3` — toggling VPN inside the browser no longer resets guest quota; clearing cookies without VPN hits IP count.
2. **Cloudflare Turnstile (`$0`, `action: 'ai_chat'`):** Edge TLS fingerprint (JA3/JA4), VPN/datacenter ASN reputation, and behavioral friction. Backend `TurnstileService` strictly asserts: `success === true`, `hostname` in `appConfig.allowedOrigins`, `action === 'ai_chat'`, `idempotency_key: randomUUID()` on 1 transient retry (`3s` timeout), plus Redis replay-shield (`ai:turnstile:used:<sha256>`, `SET NX EX 360`). Fail-closed in prod when `TURNSTILE_SECRET_KEY` is set; skipped for authenticated `USER`/`ADMIN`.
3. **Verified Email OTP / OAuth PKCE for `+7` Quota:** Forces real identity cost; protected by anti-Sybil IP umbrella (`25 req/day` across all accounts on 1 IP, NAT-friendly).
4. **Global SRE Circuit Breaker (`180/day`) + Zero Credit Cards:** Telegram `#alerts` fires once at `80%` (`144/180` via `SET NX EX 86400`); at `180/180` seamlessly degrades to `LocalDeterministicAdapter`.

### 3.2. Quota Matrix & 6-Key Atomic Redis Lua Script

- **Burst:** `3 req/min` for both `GUEST` and `USER` (`10 req/min` for `ADMIN`).
- **Daily Live AI Quota:** `GUEST = 3/day` (4th request returns `GUEST_DAILY_LIMIT_REACHED` -> inline upsell card opening `AuthModal` with `redirectPath = null` & `AUTH_MODAL_SOURCES.aiAssistantQuota`); `USER = +7` (`max 10/day` total, counting `min(effectiveGuestCount, 3)` carried from guest session); `ADMIN = 50/day`; `IP Umbrella = 25/day`; `Global = 180/day`.

```lua
-- KEYS[1] = burst               (ai:quota:burst:<actorKey>)
-- KEYS[2] = guest IP daily      (ai:quota:guest:ip:<ipHash>:<YYYY-MM-DD>)
-- KEYS[3] = guest Cookie daily  (ai:quota:guest:cid:<cookieIdHash>:<YYYY-MM-DD> or KEYS[2])
-- KEYS[4] = user daily          (ai:quota:user:<userId>:<YYYY-MM-DD> or KEYS[2])
-- KEYS[5] = IP umbrella daily   (ai:quota:ip-all:<ipHash>:<YYYY-MM-DD>)
-- KEYS[6] = global daily        (ai:quota:global:<YYYY-MM-DD>)
-- ARGV[1..10] = roleMode, burstLimit, burstTtl, guestLimit(3), userLimit(10|50),
--               ipUmbrella(25), dailyTtl(90000), globalLimit(180), consumeGlobal(0|1), hasDistinctCookie(0|1)

local roleMode = ARGV[1]
local burstLimit = tonumber(ARGV[2])
local burstTtl = tonumber(ARGV[3])
local guestDailyLimit = tonumber(ARGV[4])
local userDailyLimit = tonumber(ARGV[5])
local ipUmbrellaLimit = tonumber(ARGV[6])
local dailyTtl = tonumber(ARGV[7])
local globalLimit = tonumber(ARGV[8])
local consumeGlobal = tonumber(ARGV[9])
local hasDistinctCookie = tonumber(ARGV[10])

local burstCount = tonumber(redis.call('GET', KEYS[1]) or '0')
if burstCount >= burstLimit then
  return {0, 'BURST_EXCEEDED', 0, burstLimit, math.max(redis.call('TTL', KEYS[1]), 1)}
end

local guestIpCount = tonumber(redis.call('GET', KEYS[2]) or '0')
local guestCookieCount = hasDistinctCookie == 1 and tonumber(redis.call('GET', KEYS[3]) or '0') or 0
local effectiveGuestCount = math.max(guestIpCount, guestCookieCount)
local userCount = tonumber(redis.call('GET', KEYS[4]) or '0')
local ipAllCount = tonumber(redis.call('GET', KEYS[5]) or '0')

if roleMode == 'GUEST' then
  if effectiveGuestCount >= guestDailyLimit then
    return {0, 'GUEST_DAILY_LIMIT_REACHED', 0, guestDailyLimit, math.max(redis.call('TTL', KEYS[2]), redis.call('TTL', KEYS[3]), 60)}
  end
elseif roleMode == 'USER' then
  local effectiveUsed = userCount + math.min(effectiveGuestCount, guestDailyLimit)
  if effectiveUsed >= userDailyLimit then
    return {0, 'USER_DAILY_LIMIT_REACHED', 0, userDailyLimit, math.max(redis.call('TTL', KEYS[4]), 60)}
  end
  if ipAllCount >= ipUmbrellaLimit then
    return {0, 'IP_DAILY_UMBRELLA_EXCEEDED', 0, ipUmbrellaLimit, math.max(redis.call('TTL', KEYS[5]), 60)}
  end
else
  if userCount >= userDailyLimit then
    return {0, 'USER_DAILY_LIMIT_REACHED', 0, userDailyLimit, math.max(redis.call('TTL', KEYS[4]), 60)}
  end
end

local globalCount = tonumber(redis.call('GET', KEYS[6]) or '0')
if consumeGlobal == 1 and globalCount >= globalLimit then
  return {0, 'GLOBAL_CIRCUIT_OPEN', 0, globalLimit, math.max(redis.call('TTL', KEYS[6]), 300)}
end

local newBurst = redis.call('INCR', KEYS[1])
if newBurst == 1 then redis.call('EXPIRE', KEYS[1], burstTtl) end

local newIpAll = redis.call('INCR', KEYS[5])
if newIpAll == 1 then redis.call('EXPIRE', KEYS[5], dailyTtl) end

local remainingToday = 0
if roleMode == 'GUEST' then
  local newGuestIp = redis.call('INCR', KEYS[2])
  if newGuestIp == 1 then redis.call('EXPIRE', KEYS[2], dailyTtl) end
  local newGuestCookie = newGuestIp
  if hasDistinctCookie == 1 then
    newGuestCookie = redis.call('INCR', KEYS[3])
    if newGuestCookie == 1 then redis.call('EXPIRE', KEYS[3], dailyTtl) end
  end
  remainingToday = math.max(guestDailyLimit - math.max(newGuestIp, newGuestCookie), 0)
elseif roleMode == 'USER' then
  local newUser = redis.call('INCR', KEYS[4])
  if newUser == 1 then redis.call('EXPIRE', KEYS[4], dailyTtl) end
  remainingToday = math.max(userDailyLimit - (newUser + math.min(effectiveGuestCount, guestDailyLimit)), 0)
else
  local newAdmin = redis.call('INCR', KEYS[4])
  if newAdmin == 1 then redis.call('EXPIRE', KEYS[4], dailyTtl) end
  remainingToday = math.max(userDailyLimit - newAdmin, 0)
end

local newGlobal = globalCount
if consumeGlobal == 1 then
  newGlobal = redis.call('INCR', KEYS[6])
  if newGlobal == 1 then redis.call('EXPIRE', KEYS[6], dailyTtl) end
end

return {1, 'ALLOWED', remainingToday, newGlobal, globalLimit}
```

### 3.3. OWASP LLM Guardrails & Secret Scrubbing

- **LLM01 (Prompt Injection & Unicode Smuggling):** Strip `/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]|\p{Block=Tags}/gu`, escape `<`/`>`, wrap inside `<user_question>...</user_question>`, strict read-only refusal rules.
- **LLM02 (Zero Leakage & Secret Scrubbing):** Add `groqapikey`, `openrouterapikey`, `cloudflareaitoken`, `nvidianimapikey`, `turnstilesecretkey`, `turnstiletoken` to `SENSITIVE_BODY_KEYS` in `apps/api/src/instrument.ts` (+ tests in `apps/api/src/__tests__/instrument.spec.ts`). Never log raw chat prompt text to Sentry or PostHog; set `data-ph-no-capture="true"` on the chat input.
- **LLM05 (XSS-Safe Output):** Zero `dangerouslySetInnerHTML`; declarative `AiSafeMarkdown` permits only plain text, `**bold**`, inline code, bullets, and relative routes `^\/[a-z0-9/_-]*$`.
- **LLM10 (Streaming Lifecycle):** `@SkipTimeout()` on `POST /api/ai/chat`, `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`, `res.flushHeaders()`, `res.once('close', () => abortController.abort())` (Envoy keep-alive safe), `12s` TTFT timeout, `30s` hard stream ceiling, `OnModuleDestroy()` aborts all active streams. Plan B if Vercel external rewrite buffers chunks: 20-line streaming App Router handler (`app/api/ai/chat/route.ts` with `dynamic = 'force-dynamic'`, `maxDuration = 60`).

---

## 4. Contract, Backend & Frontend Implementation Map

### 4.1. Shared Schemas (`packages/shared-schemas`)

- New `shared-schemas/src/workfolio-profile.schema.ts` (SSoT for `AUTHOR_PROFILE`, `COMMERCIAL_EXPERIENCE`, `AUTHOR_SKILL_GROUPS`, `THIS_PROJECT_PUBLIC_GUIDES`; re-exported by `apps/web/src/entities/workfolio-profile/author-profile.ts`).
- New `shared-schemas/src/ai.schema.ts`:
  - `AI_PROVIDER_IDS`: `'auto' | 'groq' | 'openrouter' | 'cloudflare' | 'nvidia-nim' | 'local-fallback'`
  - `AI_STARTER_PROMPT_IDS`: `'stack_overview' | 'zero_dollar_cloud' | 'commercial_experience' | 'security_architecture'`
  - `AI_CHAT_LIMITS`: `minMessageLength: 3`, `minMeaningfulChars: 2`, `defaultMaxMessageLength: 250`, `absoluteMaxMessageLength: 250`, `maxHistoryMessages: 6`, `maxHistoryItemLength: 800`, `burstPerMinute: 3`, `guestDailyLimit: 3`, `userDailyLimit: 10`, `userBonusOnLogin: 7`, `adminDailyLimit: 50`, `defaultGlobalDailyLimit: 180`
  - `AiProviderOptionSchema` (includes `maxInputChars`, `maxOutputTokens`, `speedTier`, `modelHint`, `descriptionKey`), `AiChatRequestSchema`, `AiPublicConfigResponseSchema`, `AiStreamEventSchema` (`meta` | `delta` | `done` | `error` with `GUEST_DAILY_LIMIT_REACHED`, `MESSAGE_TOO_LONG_FOR_PROVIDER`, etc.).
- Update existing files:
  - `packages/shared-schemas/src/api-routes.ts`: `aiConfig: '/api/ai/config'`, `aiChat: '/api/ai/chat'`.
  - `packages/shared-schemas/src/capabilities.schema.ts`: `aiAssistant: z.boolean()` in `SystemIntegrationsSchema`.
  - `packages/shared-schemas/src/analytics-events.ts`: `AUTH_MODAL_SOURCES.aiAssistantQuota` + client/server AI events (metadata-only, zero prompt text).
  - `packages/shared-schemas/src/knowledge.schema.ts`: add `'ai-gateway'` to `LOCALIZED_SUBTOPIC_LABELS` (`en` / `uk` / `ru`).
- Always run `pnpm --filter @repo/shared-schemas build && pnpm --filter @repo/shared-schemas test` right after edits!

### 4.2. Backend (`apps/api` — Native ESM `.js` imports)

- Env vars in `apps/api/src/config/app.config.ts` (all optional): `GROQ_API_KEY`, `GROQ_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN`, `CLOUDFLARE_AI_MODEL`, `NVIDIA_NIM_API_KEY`, `NVIDIA_NIM_MODEL`, `AI_GLOBAL_DAILY_LIMIT` (default `180`), `TURNSTILE_SECRET_KEY`.
- Keys in `apps/api/src/redis/redis-keys.ts`: `aiQuotaBurst`, `aiQuotaGuestIpDaily`, `aiQuotaGuestCookieDaily`, `aiQuotaUserDaily`, `aiQuotaIpAllDaily`, `aiQuotaGlobal`, `aiQuotaGlobalAlertSent`, `aiTurnstileUsed`, `aiResponseCache`.
- Module `api/src/modules/ai/`: `ai.module.ts`, `ai.constants.ts`, `ai.controller.ts`, `dto/ai.dto.ts`, `adapters/{ai-provider.interface,openai-compatible.adapter,local-fallback.adapter}.ts`, `services/{ai-gateway,ai-context-builder,ai-cache,ai-quota,turnstile}.service.ts`, `ai-quota.lua.ts`, `data/curated-starter-answers.ts`, `__tests__/*.spec.ts`, plus Supertest E2E `api/test/ai.e2e-spec.ts`.
- Optional-Auth Session Resolution: reuses `AuthService.resolveSessionFromToken()` (same pattern as `apps/api/src/modules/auth/guards/jwt-roles.guard.ts`); returns `401 ACCESS_TOKEN_EXPIRED` when `kb_access_token` is expired while `kb_has_refresh=1` is present so client transparently calls `refreshSessionSingleFlight()`.

### 4.3. UI Kit (`packages/ui`) & Frontend (`apps/web`, FSD-Modular)

- Add `Textarea` primitive + Storybook story (`ui/src/components/textarea.{tsx,stories.tsx}`, exported from `packages/ui/src/index.ts`, Storybook `19/19`, satisfies `apps/web/src/shared/ui/__tests__/ui-kit-hygiene.test.ts`).
- FSD slice `web/src/features/ai-assistant/`:
  - `ai-assistant-loader.tsx` (mounted in `apps/web/src/app/[locale]/layout.tsx`; renders ONLY compact FAB + 1-time desktop `md+` tooltip; lazy-loads sheet via `next/dynamic(..., { ssr: false })` on click).
  - `ui/ai-assistant-sheet.tsx` (`z-40`, Desktop `400×580px` popover / Mobile `82dvh` bottom sheet with `pb-[env(safe-area-inset-bottom)]`), `ui/ai-model-selector.tsx` (`@repo/ui Select` + mobile-friendly `(i)` `@repo/ui Popover` showing per-provider `maxInputChars`/`maxOutputTokens`/speed/privacy, updating live char counter on `Textarea`), `ui/ai-starter-chips.tsx`, `ui/ai-quota-upsell-card.tsx` (`openAuthModal(null, 'signin')`), `ui/ai-message-list.tsx`, `ui/ai-safe-markdown.tsx`, `ui/ai-turnstile-bridge.tsx`.
  - `queries/use-ai-config.ts` (`TanStack Query`, key `['ai-config', isUnlocked]` — zero storage side effects).
  - `lib/ai-stream-client.ts` (`fetch` + `ReadableStream` SSE + `AbortController` + `401` Silent Refresh retry) & `lib/ai-chat-session-storage.ts` (preserves max 6 messages + draft across Google/GitHub OAuth redirects).
- Update `apps/web/config/security-headers.config.ts` (capability-gated Turnstile CSP), `turbo.json` (`NEXT_PUBLIC_TURNSTILE_SITE_KEY` in `tasks.build.env`), `.env.example`, `apps/web/src/widgets/footer/workfolio-footer.tsx` (`pb-20 sm:pb-12` so FAB never overlaps `<FooterSseStatus />` on `360px`), and new i18n domain `messages/{en,ru,uk}/ai-assistant.json` registered in `apps/web/src/shared/i18n/load-messages.ts` & `LocaleRootLayout`.

---

## 5. Knowledge Base Educational Blueprints (Phase 4 — 2 Cross-Linked Articles, 3 Locales Each)

Both articles are written as **deep, unrestricted-length learning blueprints & reusable reference guides** explaining every term from first principles with annotated real code:

### Article #1 (`this-project/ai-gateway/`, subtopic `'ai-gateway'`)

- **Slug:** `content/this-project/ai-gateway/provider-agnostic-ai-gateway-architecture-and-security.{en,ru,uk}.mdx`
- **9 Core Sections:**
  1. End-to-end AI Gateway architecture & first-principles glossary (LLM Gateway, BPE Cyrillic `×1.6–2.0` tokenization penalty, TTFT, SSE vs WebSockets, Context Grounding vs Vector RAG, Read-Only vs Tool Calling + Mermaid).
  2. **Why `Native fetch + Strategy Pattern` instead of official `@nestjs/ai` for this task** (all 4 concrete technical problems + annotated `OpenAiCompatibleAdapter` code + **direct link to Article #2** in `nestjs/ai-mcp/`).
  3. Failover Chain, 60s Circuit Breaker, per-provider token profiles & env-driven model rotation.
  4. `$0/mo` Free-Tier 2026 math (Groq `8k TPM`, OpenRouter `50 RPD`, Cloudflare `10k Neurons ≈ 293 req/d`, NVIDIA NIM `40 RPM` curated 1–2 models vs 80), open weights vs inference jurisdiction, why Gemini Free Tier (EU ToS) & Mistral (`402`) were rejected.
  5. Context Grounding without Vector DB (`turbo prune` SSoT lesson, `< 1,800` token Keyword Retriever, Provider Prompt Prefix KV-Caching).
  6. 3-Tier Caching & Single-Flight in Upstash Redis (Tier 0 Curated, Tier 1 `24h ± 10%`, `inFlight Map`, `< 5.7%` Upstash quota at `180/day`).
  7. OWASP LLM Top 10 & 4-Layer Anti-VPN Defense (why browsers cannot read IMEI/MAC, `kb_ai_guest_id` `Path=/api/ai`, Turnstile `hostname`/`action`/`idempotency_key` + Redis replay-shield, 6-key Lua script line-by-line, Unicode Tag smuggling sanitizer, XSS-safe markdown, Sentry scrubbing).
  8. Production Streaming Lifecycle (NestJS 12 `@SkipTimeout`, `no-transform`, Envoy `res.once('close')`, `OnModuleDestroy`, Vercel Fluid Compute Plan B, `401` Silent Refresh).
  9. Trade-Off Ledger + Reusable New-Project Checklist + `:::qa` interview blocks.

### Article #2 (`nestjs/ai-mcp/`, `order: 2`)

- **Slug:** `content/nestjs/ai-mcp/nestjs-ai-enterprise-blueprint.{en,ru,uk}.mdx` (sibling to existing `apps/web/content/nestjs/ai-mcp/nestjs-ai-and-mcp-architecture.ru.mdx`, which also gets `17 -> 18` ADR cleanup & cross-links across `en`/`ru`/`uk`).
- **7 Core Sections:**
  1. **Decision Matrix (`@nestjs/ai` vs `Native fetch` vs `@nestjs/mcp`)** with link back to Article #1.
  2. Optimal `@nestjs/ai` stack (`AiModule.forRootAsync`, `ai` v7, `@ai-sdk/{anthropic,openai,google,openai-compatible}`, `@nestjs/resilience`, `Zod v4` Standard Schema, `@UseGuards`, `@nestjs/throttler`, OpenTelemetry).
  3. **Use Case 1 — Automated Structured Output & Curation Pipeline (`generateObject` + Zod v4):** blueprint for Automated Tech & AI News Hub (`{ relevanceScore, topic, summary, takeaway }` + `pricing` tracking).
  4. **Use Case 2 — Authenticated Multi-Tool SaaS Agent (`@AgentFunction()`):** internal CRM/Support/Billing copilot inheriting NestJS DI + RBAC `@Roles` + Zod argument validation.
  5. **Use Case 3 — Multi-Vendor Proprietary Stack (Anthropic + OpenAI + Gemini):** mixing incompatible APIs (Vision, PDFs, Prompt Caching, Reasoning) with `@nestjs/resilience` fallbacks.
  6. **Use Case 4 — Human-in-the-Loop Mutating Workflows & `useChat()` Streaming Copilots.**
  7. Anti-patterns (pre-stream 401/403 leaks, Dependency Churn, OWASP LLM06) & `:::qa` cheat sheet.

### Mandatory Docs & Compliance Sync Checklist (Phase 4)

1. `apps/web/src/app/[locale]/privacy/page.tsx` + `messages/{en,ru,uk}/auth.json` (`kb_ai_guest_id` in `cookieRows`; `Cloudflare Turnstile` & `AI Inference Providers` in `processorRows`).
2. `SECURITY.md` + `apps/web/content/this-project/security/compliance-reality-check-gdpr-soc2-owasp-finops.ru.mdx` (synced `en`/`ru`/`uk`).
3. `apps/web/src/app/llms.txt/route.ts` and `apps/web/src/app/llms-full.txt/route.ts` (public AI Assistant, `/api/capabilities`, updated Vitest test count).
4. `apps/web/src/entities/engineering-roadmap/engineering-roadmap.ts` & `.agents/tech-debt-backlog.md`.
5. `apps/web/README.md` & `apps/api/README.md`.

---

## 6. Phased Execution Checklist & Verification Gates

- **Phase 0 — Shared SSoT & Contracts:** `workfolio-profile.schema.ts`, `ai.schema.ts`, `api-routes.ts`, `capabilities.schema.ts`, `analytics-events.ts`, `knowledge.schema.ts` -> `pnpm --filter @repo/shared-schemas build && pnpm --filter @repo/shared-schemas test && pnpm run typecheck`.
- **Phase 1 — Backend AI Gateway (Wave 0 Local + Wave 1 Groq + Turnstile + 6-key Lua):** `AiModule`, adapters, services, `instrument.ts` scrubbing + Vitest unit & Supertest E2E -> `pnpm --filter @repo/api test && pnpm --filter @repo/api test:e2e`.
- **Phase 2 — UI Kit (`Textarea`) + Frontend Widget + Info Popover + Capability-Gated CSP:** `packages/ui` `Textarea` + Storybook (`19/19`), `features/ai-assistant/*`, `ai-assistant.json` (`en`/`ru`/`uk`), `security-headers.config.ts`, `turbo.json`, `.env.example`, `WorkfolioFooter` padding -> `pnpm --filter @repo/web test && pnpm run lint && pnpm run typecheck` + Playwright desktop & `360×800` E2E.
- **Phase 3 — Wave 2, 3, 4 Providers:** wire `OpenRouter :free`, `Cloudflare Workers AI`, and curated `NVIDIA NIM` via env vars; verify live failover, Info Popover limits, `/system-status` capability flag, and Vercel Preview SSE streaming (activate Plan B Route Handler if buffered).
- **Phase 4 — 2 Cross-Linked Educational Blueprint Articles (EN/RU/UK) + Full Docs/Privacy/Security Sync:** write both MDX articles, sync all checklist docs -> final `pnpm run lint && pnpm run typecheck && pnpm run test && pnpm run build`.

---

## 7. Ongoing Grounding & Copy Maintenance Checklist

Whenever portfolio facts or architecture evolve, keep the read-only AI Assistant accurate by updating ONLY the affected SSoT files (triggered by root `AGENTS.md` Docs Sync Checklist #5):

- **CV, Contacts, Education, Commercial Experience, or `this-project/*` MDX guides added/edited:** update `packages/shared-schemas/src/workfolio-profile.schema.ts` (`AUTHOR_PROFILE`, `AUTHOR_SKILL_GROUPS`, `COMMERCIAL_EXPERIENCE`, `THIS_PROJECT_PUBLIC_GUIDES`), rebuild `@repo/shared-schemas`, and sync `apps/api/src/modules/ai/data/curated-starter-answers.ts` if featured companies/metrics changed.
- **New public route, `/lab` sandbox, or workspace capability:** update `AI_PUBLIC_ROUTES` in `apps/api/src/modules/ai/ai.constants.ts`, `buildStaticCoreProfile()` in `apps/api/src/modules/ai/services/ai-context-builder.service.ts`, `curated-starter-answers.ts`, `apps/web/src/app/llms.txt/route.ts`, and `apps/web/src/app/llms-full.txt/route.ts`.
- **New technical domain keywords in RU/UK:** add compact technical stem aliases to `CROSS_LINGUAL_TECH_ALIASES` in `apps/api/src/modules/ai/utils/ai-grounding-lexicon.ts` (`MiniSearch` BM25/TF-IDF, zero stopword list) so Cyrillic visitor prompts continue matching English-only `THIS_PROJECT_PUBLIC_GUIDES` summaries, and bump `AI_CACHE_PROMPT_EPOCH` in `apps/api/src/modules/ai/ai.constants.ts` when changing `STATIC_SYSTEM_RULES`.
- **Provider model or quota limit change:** update `DEFAULT_AI_MODELS` in `apps/api/src/config/app.config.ts` and/or `AI_PROVIDER_PROFILES` in `packages/shared-schemas/src/ai.schema.ts` (rebuild `@repo/shared-schemas`), then verify `apps/web/messages/{en,ru,uk}/ai-assistant.json` descriptions still match.
