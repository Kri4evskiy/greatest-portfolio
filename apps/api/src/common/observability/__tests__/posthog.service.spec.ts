import { SERVER_ANALYTICS_EVENTS } from '@repo/shared-schemas'
import type { PostHog } from 'posthog-node'
import { describe, expect, it, vi } from 'vitest'
import { PostHogService } from '../posthog.service.js'

describe('PostHogService (server-side batching, anonymous hygiene & SIGTERM flush)', () => {
  it('operates as a graceful no-op when client is null (missing key or disabled in dev)', async () => {
    const service = PostHogService.createWithClient(null)

    expect(service.isEnabled()).toBe(false)
    expect(() =>
      service.captureForUser('user-1', SERVER_ANALYTICS_EVENTS.guestPassIssued, { role: 'USER' }),
    ).not.toThrow()
    expect(() =>
      service.captureAnonymous(SERVER_ANALYTICS_EVENTS.rateLimitTriggered, { path: '/api/auth/guest-pass' }),
    ).not.toThrow()
    await expect(service.onModuleDestroy()).resolves.toBeUndefined()
  })

  it('captures user events with matching distinctId and anonymous events with $process_person_profile: false', async () => {
    const capture = vi.fn()
    const shutdown = vi.fn(async () => undefined)
    const mockClient = { capture, shutdown } as unknown as PostHog
    const service = PostHogService.createWithClient(mockClient)

    expect(service.isEnabled()).toBe(true)

    service.captureForUser('550e8400-e29b-41d4-a716-446655440000', SERVER_ANALYTICS_EVENTS.guestPassIssued, {
      visitorType: 'TEAM_LEAD',
      role: 'USER',
    })
    expect(capture).toHaveBeenCalledWith({
      distinctId: '550e8400-e29b-41d4-a716-446655440000',
      event: SERVER_ANALYTICS_EVENTS.guestPassIssued,
      properties: { visitorType: 'TEAM_LEAD', role: 'USER' },
    })

    service.captureAnonymous(SERVER_ANALYTICS_EVENTS.adminEscalationFailed, { visitorType: 'OTHER' })
    expect(capture).toHaveBeenCalledWith({
      distinctId: 'system:anonymous',
      event: SERVER_ANALYTICS_EVENTS.adminEscalationFailed,
      properties: {
        visitorType: 'OTHER',
        $process_person_profile: false,
      },
    })

    await service.onModuleDestroy()
    expect(shutdown).toHaveBeenCalledTimes(1)
  })

  it('swallows SDK capture errors so analytics failures can never crash API requests', () => {
    const capture = vi.fn(() => {
      throw new Error('Network unreachable')
    })
    const shutdown = vi.fn(async () => undefined)
    const service = PostHogService.createWithClient({ capture, shutdown } as unknown as PostHog)

    expect(() =>
      service.captureForUser('user-1', SERVER_ANALYTICS_EVENTS.articleHelpfulRecorded, { slug: 'test' }),
    ).not.toThrow()
    expect(() => service.captureAnonymous(SERVER_ANALYTICS_EVENTS.rateLimitTriggered)).not.toThrow()
  })
})
