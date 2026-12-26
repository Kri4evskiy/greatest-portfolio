import type { SupportedLocale } from '@repo/shared-schemas'

export const MESSAGE_DOMAINS = [
  'common',
  'home',
  'architecture',
  'cv',
  'auth',
  'knowledge-base',
  'system-status',
  'lab',
  'ai-assistant',
] as const

export type MessageDomain = (typeof MESSAGE_DOMAINS)[number]

export async function loadMessageDomain(
  locale: SupportedLocale,
  domain: MessageDomain,
): Promise<Record<string, unknown>> {
  return (await import(`../../../messages/${locale}/${domain}.json`)).default as Record<string, unknown>
}

/**
 * Loads and merges all domain message slices for a single locale on the server.
 * Keeping translations split by domain (`messages/<locale>/<domain>.json`) avoids 1000-line monoliths
 * while preserving the exact top-level namespace structure expected by `next-intl` and `pickIntlMessages`.
 */
export async function loadLocaleMessages(locale: SupportedLocale): Promise<Record<string, unknown>> {
  const slices = await Promise.all(MESSAGE_DOMAINS.map((domain) => loadMessageDomain(locale, domain)))

  return Object.assign({}, ...slices) as Record<string, unknown>
}
