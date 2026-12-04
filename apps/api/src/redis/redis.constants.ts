export { REDIS_KEY_NAMESPACE, REDIS_KEY_PREFIX } from './redis-keys.js'

export const DEFAULT_REDIS_CONNECT_TIMEOUT_MS = 3_000
export const DEFAULT_REDIS_KEEP_ALIVE_MS = 30_000
export const DEFAULT_REDIS_MAX_RETRIES_PER_REQUEST = 1
export const REDIS_SHUTDOWN_TIMEOUT_MS = 1_500

export interface RedisModuleOptions {
  url?: string | undefined
  keyPrefix?: string | undefined
  connectTimeoutMs?: number | undefined
  keepAliveMs?: number | undefined
}
