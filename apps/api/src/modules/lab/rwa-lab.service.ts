import { Inject, Injectable, Logger } from '@nestjs/common'
import type {
  RwaCircuitState,
  RwaDataPoint,
  RwaMetricsQuery,
  RwaMetricsResponse,
  RwaProtocol,
  RwaRange,
  SiweParsedFields,
  SiweVerifyRequest,
  SiweVerifyResponse,
} from '@repo/shared-schemas'
import { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'

const RWA_CACHE_TTL_SECONDS = 60
const EXTERNAL_FETCH_TIMEOUT_MS = 2_500
const CIRCUIT_FAILURE_THRESHOLD = 2
const CIRCUIT_OPEN_DURATION_MS = 60_000
const MAX_FALLBACK_CACHE_ENTRIES = 24

interface RwaProtocolMeta {
  readonly name: string
  readonly assetClass: string
  readonly chain: string
  readonly baseTvlUsd: number
  readonly baseApyPct: number
  readonly growthDrift: number
}

const RWA_PROTOCOL_CATALOG: Readonly<Record<RwaProtocol, RwaProtocolMeta>> = {
  'ondo-finance': {
    name: 'Ondo Finance (OUSG / USDY)',
    assetClass: 'Tokenized US Treasuries',
    chain: 'Ethereum · Multi-chain',
    baseTvlUsd: 640_000_000,
    baseApyPct: 4.85,
    growthDrift: 0.0018,
  },
  'blackrock-buidl': {
    name: 'BlackRock BUIDL',
    assetClass: 'Institutional Treasury Fund',
    chain: 'Ethereum · Arbitrum',
    baseTvlUsd: 520_000_000,
    baseApyPct: 4.92,
    growthDrift: 0.0021,
  },
  centrifuge: {
    name: 'Centrifuge Pools',
    assetClass: 'Tokenized Private Credit',
    chain: 'Ethereum · Base',
    baseTvlUsd: 290_000_000,
    baseApyPct: 6.45,
    growthDrift: 0.0011,
  },
}

const RANGE_TO_DAYS: Readonly<Record<RwaRange, number>> = {
  '30d': 30,
  '90d': 90,
  '180d': 180,
}

interface CachedRwaSnapshot {
  readonly payload: Omit<RwaMetricsResponse, 'source' | 'circuitState' | 'durationMs' | 'timestamp'>
  readonly expiresAtMs: number
}

interface DefiLlamaTvlPoint {
  date?: unknown
  totalLiquidityUSD?: unknown
}

const ETH_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/

@Injectable()
export class RwaLabService {
  private readonly logger = new Logger(RwaLabService.name)
  private readonly localCache = new Map<string, CachedRwaSnapshot>()

  private consecutiveFailures = 0
  private circuitOpenedAtMs: number | null = null

  constructor(
    @Inject(RedisService)
    private readonly redis: RedisService,
  ) {}

  getCircuitState(nowMs = Date.now()): RwaCircuitState {
    if (this.circuitOpenedAtMs === null) {
      return 'CLOSED'
    }
    if (nowMs - this.circuitOpenedAtMs >= CIRCUIT_OPEN_DURATION_MS) {
      return 'HALF_OPEN'
    }
    return 'OPEN'
  }

  async getRwaMetrics(query: RwaMetricsQuery): Promise<RwaMetricsResponse> {
    const startedAt = performance.now()
    const { protocol, range } = query
    const cacheKey = REDIS_KEYS.labRwaMetrics(protocol, range)
    const nowMs = Date.now()
    const circuitState = this.getCircuitState(nowMs)

    // 1. Redis Cache-Aside (60s TTL)
    if (this.redis.isReady()) {
      const cachedRaw = await this.redis.get(cacheKey)
      if (cachedRaw) {
        try {
          const parsed = JSON.parse(cachedRaw) as CachedRwaSnapshot['payload']
          return {
            ...parsed,
            source: 'redis-cache',
            circuitState,
            durationMs: Number((performance.now() - startedAt).toFixed(2)),
            timestamp: new Date().toISOString(),
          }
        } catch {
          // Ignore malformed cache entry and fall through
        }
      }
    } else {
      const localEntry = this.localCache.get(cacheKey)
      if (localEntry && localEntry.expiresAtMs > nowMs) {
        return {
          ...localEntry.payload,
          source: 'redis-cache',
          circuitState,
          durationMs: Number((performance.now() - startedAt).toFixed(2)),
          timestamp: new Date().toISOString(),
        }
      }
    }

    // 2. Live Read-Only External Fetch guarded by Circuit Breaker
    let points: RwaDataPoint[] | null = null
    let source: RwaMetricsResponse['source'] = 'synthetic-fallback'

    if (circuitState !== 'OPEN') {
      points = await this.fetchDefiLlamaSeries(protocol, range)
      if (points && points.length >= 2) {
        this.recordSuccess()
        source = 'defillama-live'
      } else {
        this.recordFailure(nowMs)
      }
    }

    // 3. Deterministic graceful fallback when offline or Circuit Breaker is OPEN
    if (!points || points.length < 2) {
      points = this.buildSyntheticSeries(protocol, range, nowMs)
      source = 'synthetic-fallback'
    }

    const meta = RWA_PROTOCOL_CATALOG[protocol]
    const firstPoint = points[0]
    const lastPoint = points[points.length - 1]
    const firstTvl = firstPoint?.tvlUsd ?? meta.baseTvlUsd
    const latestTvlUsd = lastPoint?.tvlUsd ?? meta.baseTvlUsd
    const changePct = firstTvl > 0 ? Number((((latestTvlUsd - firstTvl) / firstTvl) * 100).toFixed(2)) : 0
    const currentApyPct = lastPoint?.apyPct ?? meta.baseApyPct

    const snapshotPayload: CachedRwaSnapshot['payload'] = {
      protocol,
      protocolName: meta.name,
      assetClass: meta.assetClass,
      chain: meta.chain,
      range,
      cacheTtlSeconds: RWA_CACHE_TTL_SECONDS,
      latestTvlUsd,
      changePct,
      currentApyPct,
      points,
    }

    // Store in Redis (or bounded local fallback) for 60s
    if (this.redis.isReady()) {
      await this.redis.set(cacheKey, JSON.stringify(snapshotPayload), RWA_CACHE_TTL_SECONDS)
    } else {
      if (this.localCache.size >= MAX_FALLBACK_CACHE_ENTRIES) {
        const oldestKey = this.localCache.keys().next().value
        if (oldestKey) this.localCache.delete(oldestKey)
      }
      this.localCache.set(cacheKey, {
        payload: snapshotPayload,
        expiresAtMs: nowMs + RWA_CACHE_TTL_SECONDS * 1_000,
      })
    }

    return {
      ...snapshotPayload,
      source,
      circuitState: this.getCircuitState(),
      durationMs: Number((performance.now() - startedAt).toFixed(2)),
      timestamp: new Date().toISOString(),
    }
  }

  /**
   * Pure read-only EIP-4361 (Sign-In with Ethereum) message parser & spec validator.
   * Zero private keys, zero wallet transactions, zero gas.
   */
  verifySiweMessage(dto: SiweVerifyRequest): SiweVerifyResponse {
    const lines = dto.message.replace(/\r\n/g, '\n').split('\n')
    const headerLine = lines[0]?.trim() ?? ''
    const addressLine = lines[1]?.trim() ?? ''

    const headerSuffix = ' wants you to sign in with your Ethereum account:'
    const hasValidHeader = headerLine.endsWith(headerSuffix) && headerLine.length > headerSuffix.length
    const domain = hasValidHeader ? headerLine.slice(0, -headerSuffix.length).trim() : ''

    const extractField = (prefix: string): string | null => {
      const matched = lines.find((line) => line.startsWith(prefix))
      return matched ? matched.slice(prefix.length).trim() : null
    }

    const uri = extractField('URI: ')
    const version = extractField('Version: ')
    const chainIdRaw = extractField('Chain ID: ')
    const nonce = extractField('Nonce: ')
    const issuedAt = extractField('Issued At: ')
    const expirationTime = extractField('Expiration Time: ')

    const chainId = chainIdRaw ? Number.parseInt(chainIdRaw, 10) : Number.NaN
    const issuedAtMs = issuedAt ? Date.parse(issuedAt) : Number.NaN
    const expirationMs = expirationTime ? Date.parse(expirationTime) : null

    const formatValid = Boolean(
      hasValidHeader &&
        uri &&
        version &&
        Number.isInteger(chainId) &&
        chainId > 0 &&
        nonce &&
        nonce.length >= 8 &&
        !Number.isNaN(issuedAtMs) &&
        (expirationMs === null || !Number.isNaN(expirationMs)),
    )

    const addressValid = ETH_ADDRESS_REGEX.test(addressLine)
    const domainMatches = dto.expectedDomain
      ? domain.toLowerCase() === dto.expectedDomain.toLowerCase()
      : Boolean(domain)
    const versionValid = version === '1'
    const notExpired = expirationMs === null ? true : expirationMs > Date.now()

    const parsed: SiweParsedFields | null =
      formatValid && uri && version && nonce && issuedAt
        ? {
            domain,
            address: addressLine,
            uri,
            version,
            chainId,
            nonce,
            issuedAt,
            expirationTime,
          }
        : null

    const valid = formatValid && addressValid && domainMatches && versionValid && notExpired
    let errorReason: string | null = null
    if (!formatValid) errorReason = 'Message does not conform to EIP-4361 required fields.'
    else if (!addressValid) errorReason = 'Invalid Ethereum address format (expected 0x + 40 hex chars).'
    else if (!domainMatches) errorReason = `Domain mismatch: expected "${dto.expectedDomain}", got "${domain}".`
    else if (!versionValid) errorReason = `Unsupported SIWE version "${version}" (expected "1").`
    else if (!notExpired) errorReason = 'SIWE message has expired (Expiration Time is in the past).'

    return {
      valid,
      checks: {
        formatValid,
        addressValid,
        domainMatches,
        versionValid,
        notExpired,
      },
      parsed,
      errorReason,
    }
  }

  private async fetchDefiLlamaSeries(protocol: RwaProtocol, range: RwaRange): Promise<RwaDataPoint[] | null> {
    try {
      const response = await fetch(`https://api.llama.fi/protocol/${encodeURIComponent(protocol)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
      })
      if (!response.ok) {
        return null
      }
      const data = (await response.json()) as { tvl?: DefiLlamaTvlPoint[] }
      const rawTvl = Array.isArray(data.tvl) ? data.tvl : []
      if (rawTvl.length < 2) {
        return null
      }

      const days = RANGE_TO_DAYS[range]
      const meta = RWA_PROTOCOL_CATALOG[protocol]
      const sliced = rawTvl.slice(-days)
      const points: RwaDataPoint[] = []

      for (let i = 0; i < sliced.length; i++) {
        const entry = sliced[i]
        const unixSec = typeof entry?.date === 'number' ? entry.date : Number.NaN
        const usd = typeof entry?.totalLiquidityUSD === 'number' ? entry.totalLiquidityUSD : Number.NaN
        if (!Number.isFinite(unixSec) || !Number.isFinite(usd) || usd < 0) continue

        const timestampMs = unixSec * 1_000
        const dateStr = new Date(timestampMs).toISOString().slice(0, 10)
        // Smooth treasury yield oscillation around protocol baseline APY
        const apyPct = Number((meta.baseApyPct + Math.sin(i * 0.25) * 0.14).toFixed(2))
        points.push({
          date: dateStr,
          timestamp: timestampMs,
          tvlUsd: Math.round(usd),
          apyPct: Math.max(0, apyPct),
        })
      }

      return points.length >= 2 ? points : null
    } catch (error) {
      this.logger.debug(
        `Read-only RWA fetch failed for ${protocol}: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
      return null
    }
  }

  private buildSyntheticSeries(protocol: RwaProtocol, range: RwaRange, nowMs: number): RwaDataPoint[] {
    const meta = RWA_PROTOCOL_CATALOG[protocol]
    const days = RANGE_TO_DAYS[range]
    const dayMs = 86_400_000
    const points: RwaDataPoint[] = []
    let currentTvl = meta.baseTvlUsd

    for (let i = days - 1; i >= 0; i--) {
      const ts = nowMs - i * dayMs
      const idx = days - 1 - i
      const wave = Math.sin(idx * 0.22) * 0.008 + Math.cos(idx * 0.09) * 0.004
      currentTvl = Math.max(10_000_000, currentTvl * (1 + meta.growthDrift + wave))
      const apyPct = Number((meta.baseApyPct + Math.sin(idx * 0.2) * 0.18).toFixed(2))

      points.push({
        date: new Date(ts).toISOString().slice(0, 10),
        timestamp: ts,
        tvlUsd: Math.round(currentTvl),
        apyPct: Math.max(0, apyPct),
      })
    }

    return points
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0
    this.circuitOpenedAtMs = null
  }

  private recordFailure(nowMs: number): void {
    this.consecutiveFailures += 1
    if (this.consecutiveFailures >= CIRCUIT_FAILURE_THRESHOLD) {
      this.circuitOpenedAtMs = nowMs
    }
  }
}
