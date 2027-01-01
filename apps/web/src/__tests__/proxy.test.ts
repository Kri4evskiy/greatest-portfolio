// @vitest-environment node
import { NextRequest, NextResponse } from 'next/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next-intl/middleware', () => ({
  default: () => () => NextResponse.next(),
}))

import { proxy } from '../proxy'

const VALID_TOKEN = 'aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW3xY5zA7bC9d'

describe('Edge proxy auth action token gate', () => {
  it('redirects /auth/verify-email without ?token= via 307 to / with no-store headers', async () => {
    const req = new NextRequest('https://workfolio.example/auth/verify-email')
    const res = await proxy(req)

    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://workfolio.example/')
    expect(res.headers.get('cache-control')).toBe('no-store, private')
  })

  it('redirects /ru/auth/reset-password with short token to /ru without forwarding query params', async () => {
    const req = new NextRequest('https://workfolio.example/ru/auth/reset-password?token=short')
    const res = await proxy(req)

    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://workfolio.example/ru')
    expect(res.headers.get('cache-control')).toBe('no-store, private')
  })

  it('redirects /uk/auth/verify-email with malformed characters to /ua with no-store headers', async () => {
    const req = new NextRequest('https://workfolio.example/uk/auth/verify-email?token=bad!chars!1234567890')
    const res = await proxy(req)

    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('https://workfolio.example/ua')
    expect(res.headers.get('cache-control')).toBe('no-store, private')
  })

  it('allows /auth/verify-email with a valid base64url token and sets no-store + no-referrer headers', async () => {
    const req = new NextRequest(`https://workfolio.example/auth/verify-email?token=${VALID_TOKEN}`)
    const res = await proxy(req)

    expect(res.headers.get('location')).not.toBe('https://workfolio.example/')
    expect(res.headers.get('cache-control')).toBe('no-store, private')
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
  })

  it('allows /ru/auth/reset-password with a valid base64url token and sets no-store + no-referrer headers', async () => {
    const req = new NextRequest(`https://workfolio.example/ru/auth/reset-password?token=${VALID_TOKEN}`)
    const res = await proxy(req)

    expect(res.headers.get('location')).not.toBe('https://workfolio.example/ru')
    expect(res.headers.get('cache-control')).toBe('no-store, private')
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
  })
})
