import { Inject, Injectable, Logger } from '@nestjs/common'
import type {
  RwaCircuitState,
  RwaDataPoint,
  RwaMarketPair,
  RwaMetricsQuery,
  RwaMetricsResponse,
  RwaRange,
  SiweParsedFields,
  SiweVerifyRequest,
  SiweVerifyResponse,
} from '@repo/shared-schemas'
import { RedisService } from '../../redis/redis.service.js'
import { REDIS_KEYS } from '../../redis/redis-keys.js'

const RWA_CACHE_TTL_SECONDS = 60
const EXTERNAL_FETCH_TIMEOUT_MS = 3_000
const CIRCUIT_FAILURE_THRESHOLD = 2
const CIRCUIT_OPEN_DURATION_MS = 60_000
const MAX_FALLBACK_CACHE_ENTRIES = 24

interface RwaPairMeta {
  readonly label: string
  readonly assetClass: string
  readonly chain: string
  readonly basePriceUsd: number
  readonly baseVolumeUsd: number
  readonly volatility: number
}

const RWA_PAIR_CATALOG: Readonly<Record<RwaMarketPair, RwaPairMeta>> = {
  PAXGUSDT: {
    label: 'PAXG / USDT (Paxos Gold)',
    assetClass: 'Tokenized Physical Gold (RWA)',
    chain: 'Ethereum ERC-20',
    basePriceUsd: 2_680,
    baseVolumeUsd: 24_500_000,
    volatility: 0.008,
  },
  ONDOUSDT: {
    label: 'ONDO / USDT (Ondo Finance)',
    assetClass: 'RWA Treasuries Governance',
    chain: 'Ethereum · Multi-chain',
    basePriceUsd: 1.35,
    baseVolumeUsd: 145_000_000,
    volatility: 0.032,
  },
  ETHUSDT: {
    label: 'ETH / USDT (Ethereum)',
    assetClass: 'RWA Settlement Layer L1',
    chain: 'Ethereum Mainnet',
    basePriceUsd: 3_250,
    baseVolumeUsd: 12_400_000_000,
    volatility: 0.024,
  },
  BTCUSDT: {
    label: 'BTC / USDT (Bitcoin)',
    assetClass: 'Digital Macro Benchmark',
    chain: 'Bitcoin L1',
    basePriceUsd: 96_000,
    baseVolumeUsd: 28_000_000_000,
    volatility: 0.02,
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
    const { pair, range } = query
    const cacheKey = REDIS_KEYS.labRwaMetrics(pair, range)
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

    // 2. Live Read-Only External Fetch (~3 KB klines) guarded by Circuit Breaker
    let points: RwaDataPoint[] | null = null
    let source: RwaMetricsResponse['source'] = 'synthetic-fallback'

    if (circuitState !== 'OPEN') {
      points = await this.fetchBinanceVisionKlines(pair, range)
      if (points && points.length >= 2) {
        this.recordSuccess()
        source = 'binance-live'
      } else {
        this.recordFailure(nowMs)
      }
    }

    // 3. Deterministic graceful fallback when offline or Circuit Breaker is OPEN
    if (!points || points.length < 2) {
      points = this.buildSyntheticSeries(pair, range, nowMs)
      source = 'synthetic-fallback'
    }

    const meta = RWA_PAIR_CATALOG[pair]
    const firstPoint = points[0]
    const lastPoint = points[points.length - 1]
    const firstPrice = firstPoint?.priceUsd ?? meta.basePriceUsd
    const latestPriceUsd = lastPoint?.priceUsd ?? meta.basePriceUsd
    const changePct = firstPrice > 0 ? Number((((latestPriceUsd - firstPrice) / firstPrice) * 100).toFixed(2)) : 0
    const latestVolumeUsd = lastPoint?.volumeUsd ?? meta.baseVolumeUsd

    const snapshotPayload: CachedRwaSnapshot['payload'] = {
      pair,
      pairLabel: meta.label,
      assetClass: meta.assetClass,
      chain: meta.chain,
      range,
      cacheTtlSeconds: RWA_CACHE_TTL_SECONDS,
      latestPriceUsd,
      changePct,
      latestVolumeUsd,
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

  /**
   * Fetches compact daily klines (~3 KB) from Binance's official public market-data-only host
   * (`data-api.binance.vision`, no API keys, no geo-blocks).
   * Kline tuple: [openTime, open, high, low, close, volume, closeTime, quoteAssetVolume, ...]
   */
  private async fetchBinanceVisionKlines(pair: RwaMarketPair, range: RwaRange): Promise<RwaDataPoint[] | null> {
    try {
      const days = RANGE_TO_DAYS[range]
      const url = `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(pair)}&interval=1d&limit=${days}`
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(EXTERNAL_FETCH_TIMEOUT_MS),
      })
      if (!response.ok) {
        return null
      }
      const rows = (await response.json()) as unknown
      if (!Array.isArray(rows) || rows.length < 2) {
        return null
      }

      const points: RwaDataPoint[] = []
      for (const row of rows) {
        if (!Array.isArray(row) || row.length < 8) continue
        const openTimeMs = typeof row[0] === 'number' ? row[0] : Number(row[0])
        const closePrice = Number(row[4])
        const quoteVolumeUsd = Number(row[7])
        if (!Number.isFinite(openTimeMs) || !Number.isFinite(closePrice) || closePrice < 0) continue

        points.push({
          date: new Date(openTimeMs).toISOString().slice(0, 10),
          timestamp: Math.round(openTimeMs),
          priceUsd: Number(closePrice.toFixed(closePrice < 10 ? 4 : 2)),
          volumeUsd: Number.isFinite(quoteVolumeUsd) && quoteVolumeUsd >= 0 ? Math.round(quoteVolumeUsd) : 0,
        })
      }

      return points.length >= 2 ? points : null
    } catch (error) {
      this.logger.debug(
        `Read-only klines fetch failed for ${pair}: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
      return null
    }
  }

  private buildSyntheticSeries(pair: RwaMarketPair, range: RwaRange, nowMs: number): RwaDataPoint[] {
    const meta = RWA_PAIR_CATALOG[pair]
    const days = RANGE_TO_DAYS[range]
    const dayMs = 86_400_000
    const points: RwaDataPoint[] = []
    let currentPrice = meta.basePriceUsd

    for (let i = days - 1; i >= 0; i--) {
      const ts = nowMs - i * dayMs
      const idx = days - 1 - i
      const wave = Math.sin(idx * 0.25) * meta.volatility + Math.cos(idx * 0.11) * (meta.volatility * 0.5)
      currentPrice = Math.max(0.05, currentPrice * (1 + wave * 0.35))
      const volumeUsd = Math.round(meta.baseVolumeUsd * (0.85 + Math.abs(Math.sin(idx * 0.4)) * 0.45))

      points.push({
        date: new Date(ts).toISOString().slice(0, 10),
        timestamp: ts,
        priceUsd: Number(currentPrice.toFixed(currentPrice < 10 ? 4 : 2)),
        volumeUsd,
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
