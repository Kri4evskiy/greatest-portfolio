# Telemetry Microservice & Server-Sent Events (`apps/telemetry-ms` + `@Sse`)

Distributed telemetry bridge over internal TCP and real-time browser streaming via SSE.

## 1. Microservice `apps/telemetry-ms` (`@nestjs/microservices`)

- Standalone NestJS microservice over `Transport.TCP` (default `127.0.0.1:4001`, optional constant-time `TELEMETRY_MS_AUTH_TOKEN` on `telemetry.event` / `telemetry.stats`).
- **Zero-Trust Isolation:** Never expose host ports for `telemetry-ms` in Docker (`backend-network` only). Only `apps/api` communicates with it; when unavailable (e.g. single-container Render Free), `apps/api` runs cleanly in `telemetryMode: "in-process-fallback"`.
- Handles `@EventPattern('telemetry.event')` and `@MessagePattern('telemetry.stats')`, validating payloads with `TelemetryEventSchema` from `@repo/shared-schemas`.
- On the `apps/api` side (`TelemetryService`), `getMicroserviceStats` / `checkMicroserviceConnected` use single-flight deduplication, `10s` in-memory + `15s` Redis cache, and a **Circuit Breaker** (`3` consecutive failures -> `30s` cooldown).

## 2. Public SSE Endpoint (`GET /api/telemetry/stream`)

- Implemented in `apps/api/src/modules/telemetry/telemetry.controller.ts` via `@Sse('stream')` returning `Observable<MessageEvent>`, setting `X-Accel-Buffering: no` and `Cache-Control: no-cache, no-transform`.
- Protected by handshake throttle (`15/min`), `@SkipTimeout()`, and Free-Tier connection caps (`2`/IP, `50` global, `3m` TTL, teardown on `res.once('close')`).
- Merges two RxJS streams wrapped in `takeUntil(this.shutdown$)` (triggered in `onModuleDestroy()` for `< 200ms` graceful `SIGTERM` exit):
  1. **Live Event Stream (`Subject`):** Broadcasts sanitized public events (`USER_AUTHENTICATED`, `ARTICLE_VIEWED`, `ARTICLE_HELPFUL`) with zero PII.
  2. **Server Heartbeat (`interval(15000)`):** Emits `SYSTEM_HEARTBEAT` every 15s with uptime and microservice connectivity status.
