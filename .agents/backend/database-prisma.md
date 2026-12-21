# PostgreSQL (Neon.tech) & Prisma 7 ORM (`apps/api/prisma`)

Database schema, connection lifecycle, and Free-Tier retention rules for `Prisma 7` (Rust-free Wasm + Native ESM).

## 1. Connection & CLI Configuration

- **Production:** Serverless PostgreSQL on **Neon.tech** (`DATABASE_URL` pooled via PgBouncer for runtime `@prisma/adapter-pg` + `pg.Pool` with `max: 5`; `DIRECT_URL` strictly for local CLI migrations — removed from Render runtime env).
- **CLI Config (`apps/api/prisma.config.ts`):** Uses `defineConfig`, loads `.env` via native `node:process` (`loadEnvFile`), and falls back `DIRECT_URL || DATABASE_URL || placeholder` so `prisma generate` succeeds air-gapped in CI/Docker.
- **Generator (`apps/api/prisma/schema.prisma`):** `provider = "prisma-client"`, `output = "../src/generated/prisma"`, `moduleFormat = "esm"`, `importFileExtension = "js"` (compiled into `dist/generated/prisma/`).
- **Local Docker:** `docker compose up -d postgres` runs `postgres:16-alpine`.

## 2. Schema Models (`apps/api/prisma/schema.prisma`)

1. **`User`:** Unified `USER` / `ADMIN` account (`id` uuid, unique lowercase `email`, `passwordHash` async `scrypt`, optional `firstName`/`lastName`, `role`, `emailVerifiedAt`, `passwordChangedAt`, `lastLoginAt`, `firstSeenAt`, `onboardingVersion`, `onboardingCompletedAt`, timestamps). Indexes: `[lastLoginAt]`, `[createdAt]`, `[emailVerifiedAt, createdAt]` (no low-cardinality `[role]` index).
2. **`AuthSession`:** Multi-device `7d` refresh sessions (`id`, `userId` FK cascade, `refreshTokenHash` SHA-256, `userAgent`, `revokedAt`, `createdAt`, `expiresAt`). Indexes: `[userId]`, `[expiresAt, revokedAt]`, `[revokedAt]`.
3. **`UserOnboardingStep`:** Exploration milestones (`@@id([userId, stepKey])`, `completedAt`, `source`). Index: `[stepKey, completedAt]`.
4. **`AuthToken`:** One-time `EMAIL_VERIFICATION` / `PASSWORD_RESET` tokens (`id`, `userId` FK cascade, `type`, unique `tokenHash` SHA-256, `codeHash` HMAC-SHA256 for 6-digit OTP, `attempts` lockout at `>= 5`, `expiresAt`, `consumedAt`, `createdAt`).
5. **`UserOAuthAccount`:** Linked OAuth identities (`id`, `userId` FK cascade, `provider`, `providerAccountId`, optional `email`, `createdAt`; `@@unique([provider, providerAccountId])`, `@@index([userId])`).
6. **`ArticleMetrics`:** Per-slug counters (`slug` PK, `category`, `viewsCount`, `helpfulCount`, `updatedAt`; `@@index([category])`). No FK to `User` so account deletion never resets article counters.
7. **`SystemEventLog`:** Audit feed (`id` uuid, `eventType` — `USER_AUTHENTICATED`, `ARTICLE_HELPFUL`, etc.; `ARTICLE_VIEWED` is aggregated in `ArticleMetrics` + Redis ZSET + SSE without inserting log rows; `payload` Json, `createdAt`). Indexes: `[eventType, createdAt]`, `[createdAt(sort: Desc), id(sort: Desc)]`.

## 3. Runtime & Free-Tier Invariants

- **Composition & In-Memory Fallback (`apps/api/src/prisma/prisma.service.ts`):** Holds optional `client` and `pool` via `PrismaPg` (`extractPostgresSchema` for `?schema=`). Eagerly probes `$connect()`, `SELECT 1`, and `"User"` table existence on init. If DB is absent/unavailable/unmigrated, closes pool cleanly and falls back to bounded In-Memory repositories with throttled `tryReconnect()` (`60s` cooldown). When connected to Postgres, empty tables return `[]` / `0` honestly (never masked by in-memory seeds); unknown cursor `P2025` throws `400 BadRequestException`.
- **Atomic Counters:** Use `upsert` + `{ increment: 1 }` for `viewsCount`/`helpfulCount`.
- **Retention Housekeeping (`DatabaseHousekeepingService`):** Runs every `6h` (preserves Neon 5m Scale-to-Zero) under Redis lock `workfolio:db:housekeeping:lock` (`TTL 3600s`): prunes expired/consumed `AuthToken` (`> 24h`), expired/revoked `AuthSession` (`> 7d`), unverified `USER` (`> 3d`, never `ADMIN`), and `SystemEventLog` (`> 7d` or above `5 000` rows).
- **Index & Hop Hygiene:** Add `@@index` only for real `WHERE`/`ORDER BY` queries without PK `@id`. Pre-generate `randomUUID()` in services when needed before insert to perform 1 `INSERT` instead of `INSERT` + `UPDATE`.
- **Seed Scripts (`apps/api/src/migrations/scripts/seed*.ts`):** Reuse `Pool` + `PrismaPg` and close both `prisma.$disconnect()` and `pool.end()` in `finally`.
