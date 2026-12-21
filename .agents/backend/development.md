# NestJS Core Backend Architecture & Standards (`apps/api`, NestJS 12 ESM)

Single source of truth for `apps/api` (`NestJS 12 Native ESM`, `Prisma 7`, `Redis/ioredis`, `ZodValidationPipe`).

## 1. Layer Map (4-Component Enterprise Modular Structure)

```text
apps/api/
├── vitest.{base,config,e2e.config,integration.config}.ts  # Vitest + unplugin-swc + ESM
├── load-tests/                      # Local Docker k6 smoke scripts (guarded against prod)
├── test/                            # HTTP E2E (Supertest) & live Postgres/Redis integration
└── src/
    ├── instrument.ts                # Sentry v11 + OTel preload (--import ./dist/instrument.js)
    ├── app.bootstrap.ts             # Shared configureApp(app): Helmet, CORS, Cookies, Filters
    ├── main.ts                      # Early instrument import, rawBody: true, enableShutdownHooks
    ├── app.module.ts                # Root DI: Sentry, Observability, Redis, Mail, Throttler
    ├── app.controller.ts            # GET /api/health (@SkipThrottle, 0 SQL/Redis) & /api/capabilities
    ├── common/                      # Cross-cutting concerns (no horizontal imports between siblings!)
    │   ├── decorators/              # @Public(), @SkipTimeout()
    │   ├── dto/                     # Shared pagination DTO re-exports
    │   ├── filters/                 # SentryExceptionFilter (5xx-only + headersSent SSE guard)
    │   ├── interceptors/            # LoggingInterceptor, TimeoutInterceptor (15s, skips @Sse)
    │   ├── middleware/              # LoggingMiddleware (X-Request-Id), CsrfOriginMiddleware
    │   ├── observability/           # ObservabilityModule, PostHogService, TelegramNotifierService
    │   ├── pipes/                   # ZodValidationPipe
    │   └── utils/                   # Shared types & pure utils (request-id, log-sanitizer, password, uuid, bounded-ttl)
    ├── config/                      # Zod fail-fast env config (app.config.ts, database.config.ts)
    ├── migrations/scripts/          # seed.ts, seed-data.ts, seed-admin.ts
    ├── prisma/                      # @Global() PrismaModule, repositories/*, DatabaseHousekeepingService
    ├── redis/                       # @Global() RedisModule (ConfigurableModuleBuilder), redis-keys.ts, Lua Throttler
    ├── mail/                        # @Global() MailModule (HTTPS 443 Brevo / dev console / prod no-op)
    └── modules/                     # Isolated business domains (controllers + services + DTOs + tests)
        ├── auth/                    # Email+Password, OTP, Refresh rotation, OAuth (Google/GitHub), Onboarding
        ├── finops/                  # @Roles(ADMIN) Cloud FinOps Control Plane (15m Redis cache, 0 idle polling)
        ├── knowledge/               # Metrics, offset pagination, ZSET trending, view/helpful mutations
        ├── lab/                     # Engineering Lab backend (Redis probe, batch benchmark, stampede, RWA CB)
        ├── telemetry/               # TCP bridge to telemetry-ms (:4001), Cursor events, @Sse('stream')
        └── webhooks/                # Signed Sentry (HMAC-SHA256 rawBody) & PostHog webhooks -> Telegram Ops
```

## 2. Hard Invariants

1. **Native ESM `.js` Extensions:** Every relative import inside `apps/api/src/*` MUST include the `.js` extension (e.g. `import { appConfig } from './config/app.config.js'`).
2. **Zero Horizontal Imports inside `common/`:** Sibling folders (`filters/`, `middleware/`, `interceptors/`, `guards/`, `pipes/`) must **never** import each other directly. Extract shared request types, header constants, and pure helpers into `common/utils/*`.
3. **No Direct `process.env` Reads:** Validate all env vars at startup via Zod in `config/app.config.ts` or `config/database.config.ts`. Never read `process.env` inside domain services.
4. **No Business Logic in Controllers / `AppModule`:** Validate `Body`/`Query`/`Params` with `ZodValidationPipe(Schema)` using schemas from `@repo/shared-schemas` (re-exported via `modules/*/dto/`). Global prefix `/api`, body limit `100kb`, strict CORS (`credentials: true`, `exposedHeaders: ['X-Request-Id']`).
5. **No Magic Strings or Custom Validators:** Use `ROLES` from `@repo/shared-schemas`, Redis keys strictly from `apps/api/src/redis/redis-keys.ts`, and `Zod v4` (`isValidUuid`) instead of ad-hoc regexes.
6. **Configurable Global Adapters & Singletons:** Build dynamic infra modules (`prisma/`, `redis/`, `mail/`, future `storage/`) with NestJS `ConfigurableModuleBuilder` (`forRoot` / `forRootAsync`, `isGlobal: true`) and put DI tokens in `<domain>.constants.ts` to avoid circular imports. Keep services `Scope.DEFAULT` (no `Scope.REQUEST`).
7. **Graceful Shutdown (`SIGTERM < 200ms`):** Every service holding RxJS streams (`@Sse`, `interval`, `Subject`) or external pools/TCP clients must implement `OnModuleDestroy` and terminate streams with `takeUntil(this.shutdown$)`.
8. **Parallel IO & Circuit Breakers:** Batch independent Redis/PostgreSQL calls via `Promise.all(...)`. Protect external/TCP calls with timeouts + Circuit Breaker + graceful fallback.
9. **Free-Tier Redis FinOps Guardrail:** `GET /api/health` MUST keep `@SkipThrottle()` and execute **0 SQL + 0 Redis commands** (Render/Docker probes + `cron-job.org` would otherwise burn Upstash's 500k monthly command quota). Keep `THROTTLER_LUA_SCRIPT` free of unnecessary `PTTL` calls when `blockDurationMs == 0`.
10. **Defense-in-Depth Secret Scrubbing:** Whenever adding new cookies, tokens, webhook headers, or `*_URL` / `*_SECRET` keys, update `apps/api/src/instrument.ts`, `apps/api/src/__tests__/instrument.spec.ts`, and [.agents/architecture/observability.md](../architecture/observability.md).
11. **`@nestjs/throttler` CJS/ESM Workaround:** See [.agents/dependency-maintenance.md](../dependency-maintenance.md) before touching the `Reflector` bridge in `app.module.ts` or `isHttpExceptionLike()` in `sentry-exception.filter.ts`.

## 3. Verification

- Unit tests (`src/**/__tests__/*.spec.ts`): `pnpm --filter @repo/api test`
- HTTP E2E (`test/*.e2e-spec.ts` via shared `configureApp` + Supertest): `pnpm --filter @repo/api test:e2e`
- Live Postgres + Redis integration (`test/*.integration-spec.ts`): `pnpm --filter @repo/api test:integration`
- Full testing & SWC/ESM rules: [.agents/testing/testing-strategy.md](../testing/testing-strategy.md).
