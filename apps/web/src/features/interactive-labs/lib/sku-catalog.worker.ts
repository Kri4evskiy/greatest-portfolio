import { filterAndSortSkus, generateSkuCatalog, type SkuFilterCriteria, type SkuItem } from './sku-catalog-engine'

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

export type SkuWorkerResponse = {
  readonly type: 'catalog_ready'
  readonly requestId: number
  readonly totalCount: number
  readonly filteredItems: SkuItem[]
  readonly generateMs: number
  readonly filterMs: number
}

let cachedCatalog: SkuItem[] = []

self.onmessage = (event: MessageEvent<SkuWorkerRequest>) => {
  const message = event.data
  if (message.type === 'generate') {
    const genStart = performance.now()
    cachedCatalog = generateSkuCatalog(message.count)
    const generateMs = Number((performance.now() - genStart).toFixed(2))

    const filterStart = performance.now()
    const filteredItems = filterAndSortSkus(cachedCatalog, message.criteria)
    const filterMs = Number((performance.now() - filterStart).toFixed(2))

    const response: SkuWorkerResponse = {
      type: 'catalog_ready',
      requestId: message.requestId,
      totalCount: cachedCatalog.length,
      filteredItems,
      generateMs,
      filterMs,
    }
    self.postMessage(response)
    return
  }

  if (message.type === 'filter') {
    let generateMs = 0
    if (cachedCatalog.length !== message.count) {
      const genStart = performance.now()
      cachedCatalog = generateSkuCatalog(message.count)
      generateMs = Number((performance.now() - genStart).toFixed(2))
    }

    const filterStart = performance.now()
    const filteredItems = filterAndSortSkus(cachedCatalog, message.criteria)
    const filterMs = Number((performance.now() - filterStart).toFixed(2))

    const response: SkuWorkerResponse = {
      type: 'catalog_ready',
      requestId: message.requestId,
      totalCount: cachedCatalog.length,
      filteredItems,
      generateMs,
      filterMs,
    }
    self.postMessage(response)
  }
}
