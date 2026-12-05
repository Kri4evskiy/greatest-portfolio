import { Injectable, Logger } from '@nestjs/common'
import { redactSensitiveErrorText, sanitizeLogValue } from '../../common/utils/log-sanitizer.util.js'
import { appConfig, type FinopsCloudConfig } from '../../config/app.config.js'
import type { AdminFinopsListItem, AdminFinopsMetric, AdminFinopsProvider } from './dto/finops.dto.js'
import { type CloudFinopsResult, formatBytes } from './finops.types.js'

export const CLOUD_FINOPS_TIMEOUT_MS = 3_000
export const SENTRY_FINOPS_PROJECTS = ['workfolio-web', 'workfolio-api'] as const

const PROVIDER_DASHBOARD_URLS: Record<AdminFinopsProvider, string> = {
  redis: 'https://console.upstash.com',
  postgres: 'https://console.neon.tech',
  render: 'https://dashboard.render.com',
  vercel: 'https://vercel.com/dashboard',
  sentry: 'https://de.sentry.io',
  posthog: 'https://eu.posthog.com',
}

interface FetchJsonResult {
  ok: boolean
  status: number
  data: unknown
  headers: Headers | null
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

function asFiniteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim())
    if (Number.isFinite(parsed)) {
      return parsed
    }
  }
  return undefined
}

function formatShortTimestamp(raw: string | number | undefined): string | undefined {
  if (raw === undefined) {
    return undefined
  }
  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) {
    return undefined
  }
  return date.toISOString().replace('T', ' ').slice(0, 16)
}

function formatSafeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : 'timeout'
  return sanitizeLogValue(redactSensitiveErrorText(raw), 180)
}

@Injectable()
export class CloudFinopsProvidersService {
  private readonly logger = new Logger(CloudFinopsProvidersService.name)
  private config: FinopsCloudConfig = appConfig.finops
  private fetchImpl: typeof fetch = (...args) => globalThis.fetch(...args)

  static createForTest(config: FinopsCloudConfig, fetchImpl: typeof fetch): CloudFinopsProvidersService {
    const instance = new CloudFinopsProvidersService()
    instance.config = config
    instance.fetchImpl = fetchImpl
    return instance
  }

  getDashboardUrl(provider: AdminFinopsProvider): string {
    return PROVIDER_DASHBOARD_URLS[provider]
  }

  /**
   * Synchronous capability check returning missing env var names (never values).
   * Allows `FinopsService` to short-circuit unconfigured pure-cloud tabs with 0 Redis commands
   * and 0 external network calls.
   */
  getMissingEnvKeys(provider: AdminFinopsProvider): string[] {
    const missing: string[] = []
    switch (provider) {
      case 'redis':
        if (!this.config.upstashEmail) missing.push('UPSTASH_EMAIL')
        if (!this.config.upstashApiKey) missing.push('UPSTASH_API_KEY')
        if (!this.config.upstashDbId) missing.push('UPSTASH_DB_ID')
        return missing
      case 'postgres':
        if (!this.config.neonApiKey) missing.push('NEON_API_KEY')
        if (!this.config.neonProjectId) missing.push('NEON_PROJECT_ID')
        return missing
      case 'render':
        if (!this.config.renderApiKey) missing.push('RENDER_API_KEY')
        if (!this.config.renderServiceId) missing.push('RENDER_SERVICE_ID')
        return missing
      case 'vercel':
        if (!this.config.vercelApiToken) missing.push('VERCEL_API_TOKEN')
        if (!this.config.vercelProjectId) missing.push('VERCEL_PROJECT_ID')
        return missing
      case 'sentry':
        if (!this.config.sentryFinopsToken) missing.push('SENTRY_FINOPS_TOKEN')
        return missing
      case 'posthog':
        if (!this.config.posthogPersonalApiKey) missing.push('POSTHOG_PERSONAL_API_KEY')
        if (!this.config.posthogProjectId) missing.push('POSTHOG_PROJECT_ID')
        return missing
    }
  }

  buildNotConfiguredResult(provider: AdminFinopsProvider): CloudFinopsResult {
    const missingEnvKeys = this.getMissingEnvKeys(provider)
    const dashboardUrl = this.getDashboardUrl(provider)
    const summaries: Record<AdminFinopsProvider, string> = {
      redis: 'Upstash REST API credentials are not configured (0 external calls made).',
      postgres: 'Neon Console API credentials are not configured (0 external calls made).',
      render: 'Render Read-Only API key is not configured — 0 external requests sent.',
      vercel: 'Vercel Read-Only API token is not configured — 0 external requests sent.',
      sentry: 'Sentry EU Read-Only FinOps token is not configured — 0 external requests sent.',
      posthog: 'PostHog EU Personal API key (query:read) is not configured — 0 external requests sent.',
    }

    return {
      status: 'not_configured',
      summary: summaries[provider],
      metrics: [],
      missingEnvKeys,
      dashboardUrl,
    }
  }

  async fetchProvider(provider: AdminFinopsProvider): Promise<CloudFinopsResult> {
    switch (provider) {
      case 'redis':
        return this.fetchUpstashStats()
      case 'postgres':
        return this.fetchNeonProject()
      case 'render':
        return this.fetchRenderDeploys()
      case 'vercel':
        return this.fetchVercelDeployments()
      case 'sentry':
        return this.fetchSentryIssues()
      case 'posthog':
        return this.fetchPosthogSummary()
    }
  }

  private async fetchJson(url: string, init: RequestInit): Promise<FetchJsonResult> {
    const response = await this.fetchImpl(url, {
      ...init,
      signal: AbortSignal.timeout(CLOUD_FINOPS_TIMEOUT_MS),
    })

    if (!response.ok) {
      return { ok: false, status: response.status, data: null, headers: response.headers }
    }

    const data: unknown = await response.json()
    return { ok: true, status: response.status, data, headers: response.headers }
  }

  private async fetchUpstashStats(): Promise<CloudFinopsResult> {
    if (this.getMissingEnvKeys('redis').length > 0) {
      return this.buildNotConfiguredResult('redis')
    }

    const dashboardUrl = this.getDashboardUrl('redis')
    try {
      const credentials = Buffer.from(`${this.config.upstashEmail}:${this.config.upstashApiKey}`).toString('base64')
      const res = await this.fetchJson(
        `https://api.upstash.com/v2/redis/stats/${encodeURIComponent(this.config.upstashDbId ?? '')}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Basic ${credentials}`,
            Accept: 'application/json',
          },
        },
      )

      if (!res.ok) {
        return {
          status: 'degraded',
          summary: `Upstash stats API returned HTTP ${res.status}.`,
          metrics: [],
          dashboardUrl,
        }
      }

      const body = asRecord(res.data)
      const totalMonthlyRequests = asFiniteNumber(body?.total_monthly_requests)
      const totalMonthlyReads = asFiniteNumber(body?.total_monthly_read_requests)
      const totalMonthlyWrites = asFiniteNumber(body?.total_monthly_write_requests)
      const storageBytes = asFiniteNumber(body?.current_storage) ?? asFiniteNumber(body?.total_monthly_storage)
      const totalMonthlyBandwidth = asFiniteNumber(body?.total_monthly_bandwidth)
      const metrics: AdminFinopsMetric[] = []

      if (totalMonthlyRequests !== undefined) {
        const splitHint =
          totalMonthlyReads !== undefined && totalMonthlyWrites !== undefined
            ? ` · ${totalMonthlyReads.toLocaleString('en-US')} R / ${totalMonthlyWrites.toLocaleString('en-US')} W`
            : ''
        metrics.push({
          label: 'Upstash Monthly Cmds',
          value: totalMonthlyRequests.toLocaleString('en-US'),
          hint: `Free-tier quota: 500k / mo${splitHint}`,
          tone: totalMonthlyRequests > 400_000 ? 'warning' : 'success',
        })
      }
      if (storageBytes !== undefined) {
        metrics.push({
          label: 'Upstash Storage',
          value: formatBytes(storageBytes),
          hint: 'Free-tier limit: 250 MB',
        })
      }
      if (totalMonthlyBandwidth !== undefined) {
        metrics.push({
          label: 'Upstash Bandwidth',
          value: formatBytes(totalMonthlyBandwidth),
          hint: 'Free-tier limit: 10 GB / mo',
        })
      }

      return {
        status: 'ok',
        summary: 'Upstash Redis Cloud stats fetched successfully.',
        metrics,
        dashboardUrl,
      }
    } catch (error) {
      this.logger.warn(`Upstash FinOps fetch failed: ${formatSafeErrorMessage(error)}`)
      return {
        status: 'degraded',
        summary: 'Upstash stats API timed out (>3s) or was unreachable.',
        metrics: [],
        dashboardUrl,
      }
    }
  }

  private async fetchNeonProject(): Promise<CloudFinopsResult> {
    if (this.getMissingEnvKeys('postgres').length > 0) {
      return this.buildNotConfiguredResult('postgres')
    }

    const dashboardUrl = this.getDashboardUrl('postgres')
    try {
      const res = await this.fetchJson(
        `https://console.neon.tech/api/v2/projects/${encodeURIComponent(this.config.neonProjectId ?? '')}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${this.config.neonApiKey}`,
            Accept: 'application/json',
          },
        },
      )

      if (!res.ok) {
        return {
          status: 'degraded',
          summary: `Neon API returned HTTP ${res.status}.`,
          metrics: [],
          dashboardUrl,
        }
      }

      const root = asRecord(res.data)
      const project = asRecord(root?.project) ?? root
      const computeSeconds = asFiniteNumber(project?.compute_time_seconds)
      const storageBytes = asFiniteNumber(project?.synthetic_storage_size)
      const region = asString(project?.region_id)

      const metrics: AdminFinopsMetric[] = []
      if (computeSeconds !== undefined) {
        const cuHours = (computeSeconds / 3600).toFixed(2)
        metrics.push({
          label: 'Neon Compute Used',
          value: `${cuHours} CU-h`,
          hint: 'Free tier: 100 CU-h / mo',
          tone: Number(cuHours) > 80 ? 'warning' : 'success',
        })
      }
      if (storageBytes !== undefined) {
        metrics.push({
          label: 'Neon Storage',
          value: formatBytes(storageBytes),
          hint: `Free tier: 0.5 GB${region ? ` · ${region}` : ''}`,
        })
      }

      return {
        status: 'ok',
        summary: 'Neon PostgreSQL project usage fetched successfully.',
        metrics,
        dashboardUrl,
      }
    } catch (error) {
      this.logger.warn(`Neon FinOps fetch failed: ${formatSafeErrorMessage(error)}`)
      return {
        status: 'degraded',
        summary: 'Neon API timed out (>3s) or was unreachable.',
        metrics: [],
        dashboardUrl,
      }
    }
  }

  private async fetchRenderDeploys(): Promise<CloudFinopsResult> {
    if (this.getMissingEnvKeys('render').length > 0) {
      return this.buildNotConfiguredResult('render')
    }

    const dashboardUrl = this.getDashboardUrl('render')
    try {
      const res = await this.fetchJson(
        `https://api.render.com/v1/services/${encodeURIComponent(this.config.renderServiceId ?? '')}/deploys?limit=5`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${this.config.renderApiKey}`,
            Accept: 'application/json',
          },
        },
      )

      if (!res.ok || !Array.isArray(res.data)) {
        return {
          status: 'degraded',
          summary: `Render API returned HTTP ${res.status}.`,
          metrics: [],
          dashboardUrl,
        }
      }

      const items: AdminFinopsListItem[] = res.data.slice(0, 5).map((entry) => {
        const wrapper = asRecord(entry)
        const deploy = asRecord(wrapper?.deploy) ?? wrapper
        const commit = asRecord(deploy?.commit)
        const status = asString(deploy?.status) ?? 'unknown'
        const message = asString(commit?.message)?.split('\n')[0] ?? asString(deploy?.id) ?? 'Deploy'
        const shortSha = asString(commit?.id)?.slice(0, 7)

        const tone =
          status === 'live'
            ? 'success'
            : status.includes('fail')
              ? 'destructive'
              : status.includes('progress') || status === 'canceled'
                ? 'warning'
                : 'default'

        return {
          title: message,
          ...(shortSha ? { subtitle: `commit ${shortSha}` } : {}),
          badge: status,
          timestamp: formatShortTimestamp(asString(deploy?.finishedAt) ?? asString(deploy?.createdAt)),
          tone,
        }
      })

      const latest = items[0]
      return {
        status: 'ok',
        summary: `Render EU service active — fetched ${items.length} recent deploys.`,
        metrics: [
          {
            label: 'Latest Deploy Status',
            value: latest?.badge ?? 'unknown',
            hint: latest?.timestamp ?? 'n/a',
            tone: latest?.tone ?? 'default',
          },
          {
            label: 'Recent Deploys',
            value: String(items.length),
            hint: 'Render Free Docker container',
          },
        ],
        items,
        dashboardUrl,
      }
    } catch (error) {
      this.logger.warn(`Render FinOps fetch failed: ${formatSafeErrorMessage(error)}`)
      return {
        status: 'degraded',
        summary: 'Render API timed out (>3s) or was unreachable.',
        metrics: [],
        dashboardUrl,
      }
    }
  }

  private async fetchVercelDeployments(): Promise<CloudFinopsResult> {
    if (this.getMissingEnvKeys('vercel').length > 0) {
      return this.buildNotConfiguredResult('vercel')
    }

    const dashboardUrl = this.getDashboardUrl('vercel')
    try {
      const res = await this.fetchJson(
        `https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(this.config.vercelProjectId ?? '')}&limit=5`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${this.config.vercelApiToken}`,
            Accept: 'application/json',
          },
        },
      )

      const body = asRecord(res.data)
      const deployments = Array.isArray(body?.deployments) ? body.deployments : null
      if (!res.ok || !deployments) {
        return {
          status: 'degraded',
          summary: `Vercel API returned HTTP ${res.status}.`,
          metrics: [],
          dashboardUrl,
        }
      }

      const items: AdminFinopsListItem[] = deployments.slice(0, 5).map((entry) => {
        const dep = asRecord(entry)
        const meta = asRecord(dep?.meta)
        const state = asString(dep?.state) ?? asString(dep?.readyState) ?? 'UNKNOWN'
        const target = asString(dep?.target) ?? 'preview'
        const title = asString(meta?.githubCommitMessage)?.split('\n')[0] ?? asString(dep?.url) ?? 'Deployment'
        const shortSha = asString(meta?.githubCommitSha)?.slice(0, 7)

        return {
          title,
          subtitle: `${target}${shortSha ? ` · ${shortSha}` : ''}`,
          badge: state,
          timestamp: formatShortTimestamp(asFiniteNumber(dep?.createdAt) ?? asFiniteNumber(dep?.created)),
          tone: state === 'READY' ? 'success' : state === 'ERROR' ? 'destructive' : 'warning',
        }
      })

      const latest = items[0]
      return {
        status: 'ok',
        summary: `Vercel Hobby (fra1) — fetched ${items.length} recent web builds.`,
        metrics: [
          {
            label: 'Latest Build State',
            value: latest?.badge ?? 'UNKNOWN',
            hint: latest?.timestamp ?? 'n/a',
            tone: latest?.tone ?? 'default',
          },
          {
            label: 'Recent Deployments',
            value: String(items.length),
            hint: 'apps/web Next.js 16',
          },
        ],
        items,
        dashboardUrl,
      }
    } catch (error) {
      this.logger.warn(`Vercel FinOps fetch failed: ${formatSafeErrorMessage(error)}`)
      return {
        status: 'degraded',
        summary: 'Vercel API timed out (>3s) or was unreachable.',
        metrics: [],
        dashboardUrl,
      }
    }
  }

  private async fetchSentryIssues(): Promise<CloudFinopsResult> {
    if (this.getMissingEnvKeys('sentry').length > 0) {
      return this.buildNotConfiguredResult('sentry')
    }

    const dashboardUrl = this.getDashboardUrl('sentry')
    const org = encodeURIComponent(this.config.sentryOrg)
    const settled = await Promise.allSettled(
      SENTRY_FINOPS_PROJECTS.map(async (project) => {
        const res = await this.fetchJson(
          `https://de.sentry.io/api/0/projects/${org}/${encodeURIComponent(project)}/issues/?query=is:unresolved&limit=5`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${this.config.sentryFinopsToken}`,
              Accept: 'application/json',
            },
          },
        )
        return { project, res }
      }),
    )

    const items: AdminFinopsListItem[] = []
    let totalUnresolved = 0
    let succeededCount = 0

    for (const outcome of settled) {
      if (outcome.status === 'rejected') {
        this.logger.warn(`Sentry FinOps fetch failed: ${formatSafeErrorMessage(outcome.reason)}`)
        continue
      }
      if (!outcome.value.res.ok || !Array.isArray(outcome.value.res.data)) {
        continue
      }
      succeededCount += 1
      const projectIssues = outcome.value.res.data
      const xHits = asFiniteNumber(outcome.value.res.headers?.get('x-hits'))
      totalUnresolved += xHits !== undefined && xHits >= 0 ? Math.floor(xHits) : projectIssues.length

      for (const rawIssue of projectIssues.slice(0, 3)) {
        const issue = asRecord(rawIssue)
        const shortId = asString(issue?.shortId)
        const rawCount = asFiniteNumber(issue?.count)
        const countLabel = rawCount !== undefined ? rawCount.toLocaleString('en-US') : (asString(issue?.count) ?? '1')

        items.push({
          title: asString(issue?.title) ?? 'Unresolved issue',
          subtitle: shortId ? `${outcome.value.project} · ${shortId}` : outcome.value.project,
          badge: `${countLabel} events`,
          timestamp: formatShortTimestamp(asString(issue?.lastSeen)),
          tone: asString(issue?.level) === 'fatal' ? 'destructive' : 'warning',
        })
      }
    }

    if (succeededCount === 0) {
      return {
        status: 'degraded',
        summary: 'Sentry EU API timed out (>3s) or rejected Read-Only token.',
        metrics: [],
        dashboardUrl,
      }
    }

    const allSucceeded = succeededCount === SENTRY_FINOPS_PROJECTS.length
    return {
      status: allSucceeded ? 'ok' : 'degraded',
      summary: `Sentry EU inspected across ${succeededCount}/${SENTRY_FINOPS_PROJECTS.length} projects (${this.config.sentryOrg}).`,
      metrics: [
        {
          label: 'Unresolved Issues',
          value: totalUnresolved.toLocaleString('en-US'),
          hint: SENTRY_FINOPS_PROJECTS.join(' + '),
          tone: totalUnresolved === 0 ? 'success' : 'warning',
        },
        {
          label: 'Projects Polled',
          value: `${succeededCount} / ${SENTRY_FINOPS_PROJECTS.length}`,
          hint: 'de.sentry.io EU region',
          tone: allSucceeded ? 'success' : 'warning',
        },
      ],
      items,
      dashboardUrl,
    }
  }

  private async fetchPosthogSummary(): Promise<CloudFinopsResult> {
    if (this.getMissingEnvKeys('posthog').length > 0) {
      return this.buildNotConfiguredResult('posthog')
    }

    const dashboardUrl = this.getDashboardUrl('posthog')
    try {
      const res = await this.fetchJson(
        `https://eu.posthog.com/api/projects/${encodeURIComponent(this.config.posthogProjectId ?? '')}/query/`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.config.posthogPersonalApiKey}`,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            query: {
              kind: 'HogQLQuery',
              query:
                'SELECT event, count() AS total, count(DISTINCT distinct_id) AS uniques FROM events WHERE timestamp >= now() - INTERVAL 7 DAY GROUP BY event ORDER BY total DESC LIMIT 6',
            },
          }),
        },
      )

      const body = asRecord(res.data)
      const rows = Array.isArray(body?.results) ? body.results : null
      if (!res.ok || !rows) {
        return {
          status: 'degraded',
          summary: `PostHog EU HogQL API returned HTTP ${res.status}.`,
          metrics: [],
          dashboardUrl,
        }
      }

      let totalEvents7d = 0
      let maxDistinctVisitors = 0
      const items: AdminFinopsListItem[] = []

      for (const row of rows) {
        if (!Array.isArray(row)) continue
        const eventName = asString(row[0]) ?? 'event'
        const count = asFiniteNumber(row[1]) ?? 0
        const uniques = asFiniteNumber(row[2]) ?? 0
        totalEvents7d += count
        if (uniques > maxDistinctVisitors) {
          maxDistinctVisitors = uniques
        }
        items.push({
          title: eventName,
          subtitle: `${uniques} unique visitors (7d)`,
          badge: `${count.toLocaleString('en-US')} events`,
        })
      }

      return {
        status: 'ok',
        summary: 'PostHog EU 7-day HogQL summary fetched on-demand.',
        metrics: [
          {
            label: 'Top Events (7d)',
            value: totalEvents7d.toLocaleString('en-US'),
            hint: 'Sum of top 6 tracked events',
            tone: 'success',
          },
          {
            label: 'Peak Unique Visitors',
            value: String(maxDistinctVisitors),
            hint: 'Distinct IDs over last 7 days',
          },
        ],
        items,
        dashboardUrl,
      }
    } catch (error) {
      this.logger.warn(`PostHog FinOps fetch failed: ${formatSafeErrorMessage(error)}`)
      return {
        status: 'degraded',
        summary: 'PostHog EU API timed out (>3s) or was unreachable.',
        metrics: [],
        dashboardUrl,
      }
    }
  }
}
