import type { SessionProfile } from '@repo/shared-schemas'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { NextIntlClientProvider } from 'next-intl'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import enMessages from '../../../../messages/en/system-status.json'
import { AdminFinopsControlPlane } from '../ui/admin-finops-control-plane'

const server = setupServer()

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

function renderControlPlane(profile: SessionProfile) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  queryClient.setQueryData(['auth', 'me'], profile)

  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <QueryClientProvider client={queryClient}>
        <AdminFinopsControlPlane />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  )
}

describe('AdminFinopsControlPlane (ADMIN-only Zero Idle Polling)', () => {
  it('renders locked preview with data-ph-no-capture and fires 0 HTTP requests for USER/GUEST visitors', () => {
    let requestCount = 0
    server.use(
      http.get('http://localhost:3000/api/admin/finops/:provider', () => {
        requestCount += 1
        return HttpResponse.json({ message: 'Forbidden' }, { status: 403 })
      }),
    )

    renderControlPlane({
      id: '550e8400-e29b-41d4-a716-446655440000',
      displayName: 'Demo User',
      role: 'USER',
      expiresAt: '2026-12-06T00:00:00.000Z',
    })

    const section = screen.getByTestId('admin-finops-control-plane')
    expect(section).toHaveAttribute('data-ph-no-capture', 'true')
    expect(screen.getByText('Admin-Only Cloud FinOps')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /unlock admin mode/i })).toBeInTheDocument()
    expect(requestCount).toBe(0)
  })

  it('fetches only the active tab lazily for ADMIN with data-ph-no-capture="true"', async () => {
    const requestedProviders: string[] = []
    server.use(
      http.get('http://localhost:3000/api/admin/finops/:provider', ({ params }) => {
        const provider = String(params.provider)
        requestedProviders.push(provider)

        if (provider === 'redis') {
          return HttpResponse.json({
            provider: 'redis',
            status: 'ok',
            cacheSource: 'redis',
            cachedAt: '2026-12-05T08:00:00.000Z',
            ttlSeconds: 900,
            summary: 'Live ioredis metrics (42 keys, 1.25M).',
            metrics: [{ label: 'Redis Keys (DBSIZE)', value: '42', tone: 'success' }],
          })
        }

        return HttpResponse.json({
          provider,
          status: 'not_configured',
          cacheSource: 'live',
          cachedAt: '2026-12-05T08:00:00.000Z',
          ttlSeconds: 0,
          summary: 'Render Read-Only API key is not configured — 0 external requests sent.',
          metrics: [],
          missingEnvKeys: ['RENDER_API_KEY', 'RENDER_SERVICE_ID'],
        })
      }),
    )

    renderControlPlane({
      id: '550e8400-e29b-41d4-a716-446655440000',
      displayName: 'Stanislav Krychevskyi',
      role: 'ADMIN',
      expiresAt: '2026-12-06T00:00:00.000Z',
    })

    const section = screen.getByTestId('admin-finops-control-plane')
    expect(section).toHaveAttribute('data-ph-no-capture', 'true')

    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument()
    })
    const activeTab = screen.getByRole('tab', { selected: true })
    const activePanel = screen.getByRole('tabpanel')
    expect(activeTab.getAttribute('aria-controls')).toBe(activePanel.getAttribute('id'))
    // Strict lazy per-tab polling: ONLY `redis` was fetched initially
    expect(requestedProviders).toEqual(['redis'])

    // Clicking the Render API tab triggers its on-demand query
    await userEvent.click(screen.getByRole('tab', { name: /render api/i }))

    await waitFor(() => {
      expect(screen.getByText('RENDER_API_KEY, RENDER_SERVICE_ID')).toBeInTheDocument()
    })
    expect(screen.getByText('No Cache · 0 Redis ops')).toBeInTheDocument()
    expect(requestedProviders).toEqual(['redis', 'render'])
  })
})
