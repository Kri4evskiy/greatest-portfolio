import { check, sleep } from 'k6'
import http from 'k6/http'

const BASE_URL = (__ENV.BASE_URL || 'http://localhost:4000').replace(/\/+$/, '')

// Hard FinOps safety guard: refuse to flood $0/mo production Free-Tier hosts
if (/(?:vercel\.app|onrender\.com)/i.test(BASE_URL)) {
  throw new Error(
    `Refusing to run k6 load test against $0/mo production Free-Tier host (${BASE_URL}). Target local Docker instead.`,
  )
}

export const options = {
  vus: 10,
  duration: '20s',
  thresholds: {
    'http_req_duration{endpoint:health}': ['p(95)<50', 'p(99)<120'],
    'http_req_duration{endpoint:metrics}': ['p(95)<200', 'p(99)<400'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
  },
}

export default function () {
  // 1) Zero-SQL / zero-Redis health probe baseline
  const healthRes = http.get(`${BASE_URL}/api/health`, {
    tags: { endpoint: 'health' },
  })
  check(healthRes, {
    'health returns 200': (r) => r.status === 200,
  })

  // 2) Redis Cache-Aside fast path + Lua @Throttle protection
  //    Treat expected 429 rate-limit responses as non-errors so http_req_failed flags only 5xx/network failures.
  const metricsRes = http.get(`${BASE_URL}/api/knowledge/metrics`, {
    tags: { endpoint: 'metrics' },
    responseCallback: http.expectedStatuses(200, 429),
  })
  check(metricsRes, {
    'metrics returns 200 or 429': (r) => r.status === 200 || r.status === 429,
  })

  // 3) Optional single authenticated Single-Flight Cache Stampede probe
  const accessCookie = __ENV.ACCESS_COOKIE
  if (accessCookie && __ITER === 0 && __VU === 1) {
    const stampedeRes = http.post(
      `${BASE_URL}/api/lab/storefront/stampede-probe`,
      JSON.stringify({
        concurrentRequests: 50,
        originLatencyMs: 20,
        skuCode: 'SKU-00001',
      }),
      {
        headers: {
          'Content-Type': 'application/json',
          Cookie: `kb_access_token=${accessCookie}`,
        },
        tags: { endpoint: 'stampede' },
        responseCallback: http.expectedStatuses(200, 429),
      },
    )

    check(stampedeRes, {
      'stampede probe returns 200 or 429': (r) => r.status === 200 || r.status === 429,
      'stampede coalesces 50 callers to 1 origin hit': (r) => {
        if (r.status !== 200) return true
        const body = r.json()
        return body?.singleFlight?.originCalls === 1 && body?.dbLoadReductionFactor === 50
      },
    })
  }

  sleep(0.25)
}
