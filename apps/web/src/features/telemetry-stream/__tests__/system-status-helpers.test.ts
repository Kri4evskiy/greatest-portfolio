import type { SystemCapabilities } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import { buildArchitectureNodes } from '../lib/system-status-helpers'

function buildCapabilities(aiAssistant: boolean): SystemCapabilities {
  return {
    status: 'ok',
    mode: 'production',
    persistence: 'postgresql',
    rateLimiter: 'redis',
    telemetryMode: 'in-process-fallback',
    telemetryTcpConnected: false,
    integrations: {
      redisCache: true,
      s3ObjectStorage: false,
      telegramBotAuth: false,
      sentryObservability: true,
      posthogAnalytics: true,
      aiAssistant,
    },
    oauthProviders: {
      google: false,
      github: false,
      telegram: false,
    },
    timestamp: '2026-12-26T18:00:00.000Z',
  }
}

describe('buildArchitectureNodes', () => {
  it('returns 8 nodes including ai-assistant in online mode when configured', () => {
    const nodes = buildArchitectureNodes(buildCapabilities(true), 42)
    expect(nodes).toHaveLength(8)
    expect(nodes.find((node) => node.id === 'ai-assistant')).toEqual({
      id: 'ai-assistant',
      active: true,
      capabilityGated: false,
      badgeVariant: 'success',
      statusKind: 'online',
      metaValue: 'Multi-Provider LLM',
    })
  })

  it('marks ai-assistant as capability-gated Local Fallback when no provider key is set', () => {
    const nodes = buildArchitectureNodes(buildCapabilities(false))
    expect(nodes).toHaveLength(8)
    expect(nodes.find((node) => node.id === 'ai-assistant')).toEqual({
      id: 'ai-assistant',
      active: false,
      capabilityGated: true,
      badgeVariant: 'outline',
      statusKind: 'gated',
      metaValue: 'Local Fallback',
    })
  })
})
