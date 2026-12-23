// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildCleanedAuthUrl } from '../lib/auth-query-params'

describe('buildCleanedAuthUrl', () => {
  it('returns null when no recognized auth query params are present', () => {
    expect(buildCleanedAuthUrl('/', new URLSearchParams())).toBeNull()
    expect(buildCleanedAuthUrl('/', new URLSearchParams('utm_source=github&page=2'))).toBeNull()
    expect(buildCleanedAuthUrl('/', new URLSearchParams('unlock=custom_value&redirect=/other'))).toBeNull()
  })

  it('strips unlock, refresh, redirect, and authError while preserving unrelated params', () => {
    expect(
      buildCleanedAuthUrl('/', new URLSearchParams('unlock=access&redirect=%2Fknowledge-base&utm_source=linkedin')),
    ).toBe('/?utm_source=linkedin')

    expect(
      buildCleanedAuthUrl('/ru', new URLSearchParams('refresh=access&redirect=%2Flab&authError=oauth_cancelled')),
    ).toBe('/ru')

    expect(buildCleanedAuthUrl('/', new URLSearchParams('authError=oauth_cancelled'))).toBe('/')
  })
})
