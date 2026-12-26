import type { SessionProfile } from '@repo/shared-schemas'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { NextIntlClientProvider } from 'next-intl'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import enMessages from '../../../../messages/en/system-status.json'
import { AdminDiagnosticsCard } from '../ui/admin-diagnostics-card'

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

function renderCardWithProfile(profile: SessionProfile, mode: 'production' | 'development' | 'demo' = 'production') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  queryClient.setQueryData(['auth', 'me'], profile)
  queryClient.setQueryData(['system', 'capabilities'], {
    status: 'ok',
    mode,
    persistence: mode === 'production' ? 'postgresql' : 'in-memory-fallback',
    rateLimiter: mode === 'production' ? 'redis' : 'in-memory',
    telemetryMode: 'in-process-fallback',
    telemetryTcpConnected: false,
    integrations: {
      redisCache: mode === 'production',
      s3ObjectStorage: false,
      telegramBotAuth: false,
      sentryObservability: mode === 'production',
      posthogAnalytics: mode === 'production',
      aiAssistant: false,
    },
    oauthProviders: { google: false, github: false, telegram: false },
    timestamp: '2026-12-02T18:00:00.000Z',
  })

  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <QueryClientProvider client={queryClient}>
        <AdminDiagnosticsCard />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  )
}

describe('AdminDiagnosticsCard (Admin-Only UI Guard & data-ph-no-capture)', () => {
  it('fires ZERO network requests for USER/GUEST and renders locked blurred overlay with data-ph-no-capture', () => {
    let requestCount = 0
    server.use(
      http.get('http://localhost:3000/api/telemetry/admin-diagnostics', () => {
        requestCount += 1
        return HttpResponse.json({ message: 'Forbidden' }, { status: 403 })
      }),
    )

    renderCardWithProfile({
      id: '550e8400-e29b-41d4-a716-446655440000',
      displayName: 'Demo User',
      role: 'USER',
      expiresAt: '2026-12-03T00:00:00.000Z',
    })

    const card = screen.getByTestId('admin-diagnostics-card')
    expect(card).toHaveAttribute('data-ph-no-capture', 'true')
    expect(screen.getByText('Admin-Only Diagnostics')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /unlock admin mode/i })).toBeInTheDocument()
    expect(requestCount).toBe(0)
  })

  it('fetches live admin diagnostics and displays Sentry/PostHog links when role === ADMIN', async () => {
    server.use(
      http.get('http://localhost:3000/api/telemetry/admin-diagnostics', () => {
        return HttpResponse.json({
          status: 'ok',
          activeSseStreams: 3,
          maxSseStreamsGlobal: 50,
          maxSseStreamsPerIp: 2,
          trackedSessionsInMemory: 7,
          trackedMetricsInMemory: 10,
          totalEventsProcessed: 99,
          databaseConnected: true,
          uptimeSeconds: 3665,
          timestamp: '2026-12-02T18:00:00.000Z',
        })
      }),
    )

    renderCardWithProfile({
      id: '550e8400-e29b-41d4-a716-446655440000',
      displayName: 'Stanislav Krychevskyi',
      role: 'ADMIN',
      expiresAt: '2026-12-03T00:00:00.000Z',
    })

    await waitFor(() => {
      expect(screen.getByText('3 / 50')).toBeInTheDocument()
    })

    expect(screen.getByText('1h 1m 5s')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /sentry issues/i })).toHaveAttribute(
      'href',
      'https://kri4evskiy.sentry.io/issues/',
    )
    expect(screen.getByRole('link', { name: /posthog eu/i })).toHaveAttribute('href', 'https://eu.posthog.com')
  })

  it('hides external Sentry/PostHog links in local development and demo modes', async () => {
    server.use(
      http.get('http://localhost:3000/api/telemetry/admin-diagnostics', () => {
        return HttpResponse.json({
          status: 'ok',
          activeSseStreams: 1,
          maxSseStreamsGlobal: 50,
          maxSseStreamsPerIp: 2,
          trackedSessionsInMemory: 2,
          trackedMetricsInMemory: 4,
          totalEventsProcessed: 12,
          databaseConnected: false,
          uptimeSeconds: 120,
          timestamp: '2026-12-02T18:00:00.000Z',
        })
      }),
    )

    renderCardWithProfile(
      {
        id: '550e8400-e29b-41d4-a716-446655440000',
        displayName: 'Local Admin',
        role: 'ADMIN',
        expiresAt: '2026-12-03T00:00:00.000Z',
      },
      'development',
    )

    await waitFor(() => {
      expect(screen.getByText('1 / 50')).toBeInTheDocument()
    })

    expect(screen.queryByRole('link', { name: /sentry issues/i })).toBeNull()
    expect(screen.queryByRole('link', { name: /posthog eu/i })).toBeNull()
  })
})
