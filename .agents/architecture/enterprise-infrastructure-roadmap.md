# Enterprise Infrastructure & Cloud Strategy (Reference Only)

> **Reference Document:** High-level architectural rationale for cloud platform selection, self-hosted VPS scaling, and air-gapped local execution. For live Docker/Cloud deployment rules and troubleshooting, read [.agents/architecture/docker-deploy.md](./docker-deploy.md).

## 1. Deployment Topologies (Serverless Web + Stateful API)

`apps/web` (Next.js 16) runs cleanly on Vercel Serverless/Edge, whereas `apps/api` holds long-lived SSE streams (`@Sse('stream')`) and optional TCP bridges (`apps/telemetry-ms:4001`), which cannot run on short-lived serverless functions.

| Topology                                | Stack                                                              | Monthly Cost | Nginx Role                                                              |
| :-------------------------------------- | :----------------------------------------------------------------- | :----------- | :---------------------------------------------------------------------- |
| **Active Cloud PaaS (`$0` Prod)**       | Vercel Hobby (`web`) + Render Free Docker (`api`) + Neon + Upstash | `\$0`        | Not needed (platform TLS & routing)                                     |
| **Self-Hosted VPS (Scale-Up / Plan B)** | 1 Linux VPS (e.g. Hetzner CX22) via `docker-compose.prod.yml`      | `~€4/mo`     | Reverse Proxy only (TLS 80/443 + direct `/api/*` routing, no LB needed) |

## 2. Object Storage Decision: Cloudflare R2 vs AWS S3

- **Winner: Cloudflare R2** (10 GB free forever, `\$0` egress fees, 10M GET/mo free) via standard `@aws-sdk/client-s3` (100% S3-compatible API).
- **Local Air-Gapped Parity:** `minio/minio` container in Docker Compose using the same S3 client contract.

## 3. Redis Integration Architecture

- Redis is implemented directly as the global NestJS adapter `apps/api/src/redis/*` (`ConfigurableModuleBuilder` + `ioredis` + Lua `RedisThrottlerStorage` + centralized `redis-keys.ts` + graceful In-Memory fallback).
- Avoid creating a separate workspace package unless multiple standalone services genuinely share Redis clients.

## 4. Interactive Labs Isolation (`KB <-> Lab`)

- Full-screen interactive showcases live under Edge-protected `/[locale]/lab/[slug]` (`apps/web/src/features/interactive-labs/AGENTS.md`) to keep `/knowledge-base` text articles at `0 KB` heavy client JS.
- Tiers: **Client Island** (browser-only, 0ms, `\$0`), **Live Backend** (NestJS + Redis/TCP with strict Free-Tier throttles), and **Cloud Sandbox** (future isolated Cloudflare Worker).

## 5. "The Big Toggle" (Cloud Hybrid vs Air-Gapped Local)

Every external cloud dependency has a zero-cost local or in-memory counterpart (`Neon` <-> Docker `postgres:16-alpine`/In-Memory, `Upstash` <-> Docker `redis:7-alpine`/In-Memory, `R2` <-> `MinIO`/local `public/cv/`, `Sentry/PostHog` <-> dev no-op, `Render` <-> local `telemetry-ms` TCP `:4001`). Running `pnpm run dev` or `docker compose up -d` works 100% offline with zero cloud credentials.
