// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildContentSecurityPolicy } from '../../../../config/security-headers.config'

function getDirective(csp: string, name: string): string {
  const match = csp
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name} `))
  return match ?? ''
}

describe('buildContentSecurityPolicy (Capability-Gated Turnstile CSP)', () => {
  it('omits challenges.cloudflare.com when NEXT_PUBLIC_TURNSTILE_SITE_KEY is empty or unset', () => {
    const csp = buildContentSecurityPolicy(true, '', { turnstileSiteKey: '' })
    expect(getDirective(csp, 'script-src')).toBe("script-src 'self' 'unsafe-inline'")
    expect(getDirective(csp, 'frame-src')).toBe("frame-src 'self'")
    expect(csp).not.toContain('challenges.cloudflare.com')
  })

  it('allows https://challenges.cloudflare.com only in script-src and frame-src when Turnstile site key is configured', () => {
    const csp = buildContentSecurityPolicy(true, '', { turnstileSiteKey: '0x4AAAAAA_site_key' })
    expect(getDirective(csp, 'script-src')).toBe("script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com")
    expect(getDirective(csp, 'frame-src')).toBe("frame-src 'self' https://challenges.cloudflare.com")
    expect(getDirective(csp, 'connect-src')).not.toContain('challenges.cloudflare.com')
    expect(getDirective(csp, 'frame-ancestors')).toBe("frame-ancestors 'none'")
  })
})
