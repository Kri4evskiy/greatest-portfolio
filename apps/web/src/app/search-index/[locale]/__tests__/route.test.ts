// @vitest-environment node
import { DEFAULT_DEV_JWT_SECRET, KB_ACCESS_COOKIE_NAME, KnowledgeSearchPayloadSchema } from '@repo/shared-schemas'
import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { GET } from '../route'

async function signHs256Jwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const encoder = new TextEncoder()
  const encodedHeader = Buffer.from(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))).toString('base64url')
  const encodedPayload = Buffer.from(encoder.encode(JSON.stringify(payload))).toString('base64url')
  const signingInput = `${encodedHeader}.${encodedPayload}`
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput))
  return `${signingInput}.${Buffer.from(new Uint8Array(signature)).toString('base64url')}`
}

describe('GET /search-index/[locale] (P2-2 Protected Metadata Trimming)', () => {
  it('strips summary and headings for unauthenticated guests with private no-store cache headers', async () => {
    const req = new NextRequest('http://localhost:3000/search-index/en')
    const res = await GET(req, { params: Promise.resolve({ locale: 'en' }) })

    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')

    const parsed = KnowledgeSearchPayloadSchema.parse(await res.json())
    expect(parsed.items.length).toBeGreaterThan(0)
    expect(parsed.items.every((item) => item.summary === '' && item.headings.length === 0)).toBe(true)
  })

  it('returns full summaries and headings when a valid HS256 access cookie is presented', async () => {
    const futureExp = Math.floor(Date.now() / 1000) + 900
    const token = await signHs256Jwt(
      { sub: 'user-1', sid: 'session-1', role: 'USER', exp: futureExp },
      DEFAULT_DEV_JWT_SECRET,
    )
    const req = new NextRequest('http://localhost:3000/search-index/en', {
      headers: {
        cookie: `${KB_ACCESS_COOKIE_NAME}=${token}`,
      },
    })

    const res = await GET(req, { params: Promise.resolve({ locale: 'en' }) })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('private, no-store')

    const parsed = KnowledgeSearchPayloadSchema.parse(await res.json())
    expect(parsed.items.some((item) => item.summary.length > 0 && item.headings.length > 0)).toBe(true)
  })
})
