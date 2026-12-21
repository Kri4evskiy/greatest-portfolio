// @vitest-environment node
import { SUPPORTED_LOCALES } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import { loadLocaleMessages, loadMessageDomain, MESSAGE_DOMAINS } from '../load-messages'

function collectLeafKeyPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = []
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectLeafKeyPaths(value as Record<string, unknown>, path))
    } else {
      expect(typeof value, `Expected string translation at "${path}"`).toBe('string')
      expect((value as string).trim().length, `Empty translation string at "${path}"`).toBeGreaterThan(0)
      keys.push(path)
    }
  }
  return keys.sort()
}

describe('i18n domain messages parity (en / ru / uk)', () => {
  it('merges all domain files without top-level namespace collisions', async () => {
    const seen = new Set<string>()
    for (const domain of MESSAGE_DOMAINS) {
      const slice = await loadMessageDomain('en', domain)
      for (const ns of Object.keys(slice)) {
        expect(seen.has(ns), `Duplicate top-level namespace "${ns}" in domain "${domain}"`).toBe(false)
        seen.add(ns)
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(18)
  })

  it('maintains 100% identical nested key paths across en, ru, and uk locales', async () => {
    const byLocale = await Promise.all(
      SUPPORTED_LOCALES.map(async (locale) => ({
        locale,
        keys: collectLeafKeyPaths(await loadLocaleMessages(locale)),
      })),
    )

    const baseline = byLocale[0]
    expect(baseline).toBeDefined()
    if (!baseline) return

    for (const entry of byLocale.slice(1)) {
      expect(entry.keys, `Key mismatch between "${baseline.locale}" and "${entry.locale}"`).toEqual(baseline.keys)
    }
  })
})
