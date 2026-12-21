# Shared Contracts & Zod Schemas (`packages/shared-schemas`)

`@repo/shared-schemas` is the **Single Source of Truth** for runtime validation and TypeScript contracts across `apps/web`, `apps/api`, and `apps/telemetry-ms`.

## 1. Hard Rules

1. **No Duplicate DTOs:** Never hand-write network-boundary interfaces in `apps/web` or `apps/api` — import Zod schemas and inferred types (`z.infer<typeof Schema>`) from `@repo/shared-schemas`.
2. **Zero Framework Dependencies:** Only `zod` is allowed as a runtime dependency (never import React, Next.js, NestJS, or Prisma).
3. **Native ESM `.js` Extensions:** Relative imports inside `packages/shared-schemas/src/*` must use `.js` extensions.
4. **Rebuild After Edits (Critical):** `turbo.json` runs `typecheck` with `dependsOn: ["^typecheck"]` (not `^build`), while `apps/api` consumes built `dist/` declarations. After changing any file in `packages/shared-schemas/src/`, run:

   ```bash
   pnpm --filter @repo/shared-schemas build
   pnpm --filter @repo/shared-schemas test
   ```

## 2. Package Map (`packages/shared-schemas/src/`)

Check actual exports in `packages/shared-schemas/src/index.ts` instead of duplicating field lists in docs:

- `roles.schema.ts` — `RoleEnum` (`GUEST` | `USER` | `ADMIN`), `ROLES`, `VisitorRoleType`.
- `auth.schema.ts` — `RegisterSchema`, `LoginSchema`, `VerifyEmailSchema`, `ResendVerificationSchema`, `ForgotPasswordSchema`, `ResetPasswordSchema`, `SessionProfileSchema`, `JwtSessionPayloadSchema`, cookie name constants (`KB_ACCESS_COOKIE_NAME`, `KB_HAS_REFRESH_COOKIE_NAME`), `resolveJwtSecret`.
- `knowledge.schema.ts` — `KnowledgeCategoryEnum`, `LOCALIZED_SUBTOPIC_LABELS`, `getKnowledgeCategoryLabel`, `formatKnowledgeSegmentLabel`, `ArticleMetaSchema`, `KnowledgeSearchPayloadSchema`.
- `telemetry.schema.ts` — `TelemetryEventTypeEnum` (`USER_AUTHENTICATED` | `ARTICLE_VIEWED` | `ARTICLE_HELPFUL` | `SYSTEM_HEARTBEAT`), `TelemetryEventSchema`, `SystemEventsQuerySchema`, `TelemetryStatsResponseSchema`.
- `pagination.schema.ts` — `OffsetPaginationQuerySchema`, `CursorPaginationQuerySchema`, paginated response factories.
- `capabilities.schema.ts` — `SystemCapabilitiesSchema` (`mode`, `persistence`, `rateLimiter`, `telemetryMode`, `integrations`, `oauthProviders`), `OAUTH_ERROR_CODES`.
- `api-routes.ts` — `API_ENDPOINTS`, `ApiEndpointPath`, `resolveEndpoint(template, pathParams)`.
- `analytics-events.ts` — `CLIENT_ANALYTICS_EVENTS`, `SERVER_ANALYTICS_EVENTS`, `POSTHOG_WEBHOOK_MATCHED_EVENTS`, `ClientAnalyticsEventPayloads`.
- `exploration.schema.ts` — `EXPLORATION_STEPS`, `EXPLORATION_MILESTONES`, `ExplorationProgressSchema`, onboarding helpers.
- `finops.schema.ts` — `ADMIN_FINOPS_PROVIDERS`, `AdminFinopsTabResponseSchema`, `AdminFinopsQuerySchema`.
- `tech-radar.schema.ts` — `TechRadarItemSchema`, `TECH_RADAR_COUNT`, and 18 localized ADRs.
- `locale.schema.ts` — `SupportedLocaleEnum` (`en` | `uk` | `ru`), `DEFAULT_LOCALE`, `LOCALE_METADATA`.
- `lab/*.schema.ts` — Live-backend Engineering Lab schemas (`redis-lab`, `rwa-lab`, `storefront-lab`).
- `log-sanitizer.util.ts` — `sanitizeLogValue` & `redactSensitiveErrorText` shared by `apps/api` and `apps/telemetry-ms`.

## 3. Contract Regression Tests

`packages/shared-schemas/src/__tests__/` verifies `resolveEndpoint`, `sanitizeLogValue`, `SystemCapabilitiesSchema`, pagination bounds, disjoint `CLIENT_*` / `SERVER_*` analytics event names (`snake_case`), and 18 localized ADRs.
