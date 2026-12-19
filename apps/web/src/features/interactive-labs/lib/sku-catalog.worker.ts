import {
  applyTicksToCatalogById,
  filterAndSortSkuIds,
  generateSkuCatalog,
  generateSyntheticTickBatch,
  packTicksToInt32Array,
  type SkuFilterCriteria,
  type SkuItem,
  type SkuPriceTick,
} from './sku-catalog-engine'

export type SkuWorkerRequest =
  | {
      readonly type: 'generate'
      readonly requestId: number
      readonly count: number
      readonly criteria: SkuFilterCriteria
    }
  | {
      readonly type: 'filter'
      readonly requestId: number
      readonly count: number
      readonly criteria: SkuFilterCriteria
    }
  | {
      readonly type: 'start_stream'
      readonly rate: number
    }
  | {
      readonly type: 'stop_stream'
    }

export type SkuWorkerResponse =
  | {
      readonly type: 'catalog_generated'
      readonly requestId: number
      readonly totalCount: number
      readonly catalog: SkuItem[]
      readonly filteredIds: Int32Array
      readonly generateMs: number
      readonly filterMs: number
    }
  | {
      readonly type: 'filter_ready'
      readonly requestId: number
      readonly totalCount: number
      readonly filteredIds: Int32Array
      readonly filterMs: number
    }
  | {
      readonly type: 'tick_batch'
      readonly packedTicks: Int32Array
      readonly count: number
    }

interface WorkerGlobalScopeLike {
  onmessage: ((event: MessageEvent<SkuWorkerRequest>) => void) | null
  postMessage: (message: SkuWorkerResponse, transfer?: Transferable[]) => void
}

const workerScope = self as unknown as WorkerGlobalScopeLike

const STREAM_TICK_INTERVAL_MS = 20

let cachedCatalog: SkuItem[] = []
let streamTimerId: ReturnType<typeof setInterval> | null = null
let streamSeed = 100
let streamTickVersion = 0

function stopStream(): void {
  if (streamTimerId !== null) {
    clearInterval(streamTimerId)
    streamTimerId = null
  }
}

function startStream(rate: number): void {
  stopStream()
  const safeRate = Math.max(1, Math.floor(rate))
  const eventsPerInterval = Math.max(1, Math.round((safeRate * STREAM_TICK_INTERVAL_MS) / 1000))

  streamTimerId = setInterval(() => {
    if (cachedCatalog.length === 0) return

    streamSeed += 1
    const batch = generateSyntheticTickBatch(cachedCatalog, eventsPerInterval, streamSeed)
    if (batch.length === 0) return

    // Keep cachedCatalog synchronized with live ticks so subsequent filters/sorts never revert prices/stock
    const tickMap = new Map<number, SkuPriceTick>()
    for (let i = 0; i < batch.length; i++) {
      const tick = batch[i]
      if (tick) {
        tickMap.set(tick.id, tick)
      }
    }
    streamTickVersion += 1
    applyTicksToCatalogById(cachedCatalog, tickMap, streamTickVersion)

    const packedTicks = packTicksToInt32Array(batch)
    const response: SkuWorkerResponse = {
      type: 'tick_batch',
      packedTicks,
      count: batch.length,
    }
    workerScope.postMessage(response, [packedTicks.buffer as ArrayBuffer])
  }, STREAM_TICK_INTERVAL_MS)
}

function sendGeneratedCatalog(requestId: number, count: number, criteria: SkuFilterCriteria): void {
  const genStart = performance.now()
  cachedCatalog = generateSkuCatalog(count)
  const generateMs = Number((performance.now() - genStart).toFixed(2))

  const filterStart = performance.now()
  const filteredIds = filterAndSortSkuIds(cachedCatalog, criteria)
  const filterMs = Number((performance.now() - filterStart).toFixed(2))

  const response: SkuWorkerResponse = {
    type: 'catalog_generated',
    requestId,
    totalCount: cachedCatalog.length,
    catalog: cachedCatalog,
    filteredIds,
    generateMs,
    filterMs,
  }
  workerScope.postMessage(response, [filteredIds.buffer as ArrayBuffer])
}

workerScope.onmessage = (event: MessageEvent<SkuWorkerRequest>) => {
  const message = event.data
  if (message.type === 'generate') {
    sendGeneratedCatalog(message.requestId, message.count, message.criteria)
    return
  }

  if (message.type === 'filter') {
    if (cachedCatalog.length !== message.count) {
      sendGeneratedCatalog(message.requestId, message.count, message.criteria)
      return
    }

    const filterStart = performance.now()
    const filteredIds = filterAndSortSkuIds(cachedCatalog, message.criteria)
    const filterMs = Number((performance.now() - filterStart).toFixed(2))

    const response: SkuWorkerResponse = {
      type: 'filter_ready',
      requestId: message.requestId,
      totalCount: cachedCatalog.length,
      filteredIds,
      filterMs,
    }
    workerScope.postMessage(response, [filteredIds.buffer as ArrayBuffer])
    return
  }

  if (message.type === 'start_stream') {
    startStream(message.rate)
    return
  }

  if (message.type === 'stop_stream') {
    stopStream()
  }
}
