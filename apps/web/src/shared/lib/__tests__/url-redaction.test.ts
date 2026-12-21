// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  buildSafePageviewUrl,
  isSensitiveAuthPathname,
  redactSensitiveUrl,
  sanitizePosthogEvent,
} from '../url-redaction'

describe('url-redaction', () => {
  it('detects sensitive auth action pathnames across all locale prefixes', () => {
    expect(isSensitiveAuthPathname('/auth/reset-password')).toBe(true)
    expect(isSensitiveAuthPathname('/ru/auth/reset-password')).toBe(true)
    expect(isSensitiveAuthPathname('/ua/auth/verify-email')).toBe(true)
    expect(isSensitiveAuthPathname('/knowledge-base/this-project')).toBe(false)
  })

  it('strips query strings and fragments completely on auth reset/verify routes', () => {
    expect(redactSensitiveUrl('/auth/reset-password?token=live-secret-32b&foo=bar')).toBe('/auth/reset-password')
    expect(redactSensitiveUrl('/ru/auth/reset-password?token=live-secret-32b#frag')).toBe('/ru/auth/reset-password')
    expect(redactSensitiveUrl('https://greatest-workfolio.vercel.app/ua/auth/verify-email?token=verify-secret')).toBe(
      'https://greatest-workfolio.vercel.app/ua/auth/verify-email',
    )
  })

  it('redacts sensitive query and hash parameters on regular routes while preserving benign params', () => {
    expect(
      redactSensitiveUrl(
        'https://greatest-workfolio.vercel.app/knowledge-base?tag=security&token=abc123&code=654321&page=2#secret=xyz',
      ),
    ).toBe(
      'https://greatest-workfolio.vercel.app/knowledge-base?tag=security&token=[Filtered]&code=[Filtered]&page=2#secret=[Filtered]',
    )

    expect(redactSensitiveUrl('/system-status?tab=redis&password=my-secret&secret=top')).toBe(
      '/system-status?tab=redis&password=[Filtered]&secret=[Filtered]',
    )

    expect(
      redactSensitiveUrl(
        'https://greatest-workfolio.vercel.app/api/auth/oauth/google/callback?code=oauth_code_1&state=csrf_state_1&locale=en',
      ),
    ).toBe(
      'https://greatest-workfolio.vercel.app/api/auth/oauth/google/callback?code=[Filtered]&state=[Filtered]&locale=en',
    )
  })

  it('builds safe pageview URLs without leaking auth tokens', () => {
    expect(
      buildSafePageviewUrl(
        'https://greatest-workfolio.vercel.app',
        '/ru/auth/reset-password',
        'token=unconsumed-token',
      ),
    ).toBe('https://greatest-workfolio.vercel.app/ru/auth/reset-password')

    expect(
      buildSafePageviewUrl('https://greatest-workfolio.vercel.app', '/knowledge-base', 'tag=nextjs&token=leak'),
    ).toBe('https://greatest-workfolio.vercel.app/knowledge-base?tag=nextjs&token=[Filtered]')
  })

  it('scrubs $current_url, $referrer, $pathname, and $set_once URLs in PostHog events', () => {
    const secret = 'unconsumed-reset-token-secret-999'
    const sanitized = sanitizePosthogEvent({
      uuid: '11111111-1111-4111-8111-111111111111',
      event: '$pageleave',
      properties: {
        $current_url: `https://greatest-workfolio.vercel.app/auth/reset-password?token=${secret}`,
        $referrer: `https://greatest-workfolio.vercel.app/ua/auth/verify-email?token=${secret}`,
        $pathname: `/auth/reset-password?token=${secret}`,
        customProp: 'safe-value',
      },
      $set_once: {
        $initial_current_url: `https://greatest-workfolio.vercel.app/ru/auth/reset-password?token=${secret}`,
      },
    })

    expect(JSON.stringify(sanitized)).not.toContain(secret)
    expect(sanitized.properties.$current_url).toBe('https://greatest-workfolio.vercel.app/auth/reset-password')
    expect(sanitized.properties.$referrer).toBe('https://greatest-workfolio.vercel.app/ua/auth/verify-email')
    expect(sanitized.properties.$pathname).toBe('/auth/reset-password')
    expect(sanitized.properties.customProp).toBe('safe-value')
    expect(sanitized.$set_once?.$initial_current_url).toBe(
      'https://greatest-workfolio.vercel.app/ru/auth/reset-password',
    )
  })
})
