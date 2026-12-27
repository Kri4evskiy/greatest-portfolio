/**
 * Matches invisible Unicode format/control characters commonly used in prompt smuggling:
 * zero-width spaces, directional bidi overrides, BOM, and the Unicode Tags block (U+E0000..U+E007F).
 */
export const INVISIBLE_UNICODE_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u{E0000}-\u{E007F}]/gu

/** Removes zero-width, bidi-override, BOM, and Unicode Tag smuggling characters. */
export function stripInvisibleUnicode(raw: string): string {
  return raw.replace(INVISIBLE_UNICODE_REGEX, '')
}

/** Splits text into word-preserving chunks suitable for incremental SSE `delta` streaming. */
export function chunkTextForSse(text: string, batchSize: number): string[] {
  if (!text) {
    return []
  }
  const tokens = text.split(/(\s+)/)
  const chunks: string[] = []
  for (let i = 0; i < tokens.length; i += batchSize) {
    const slice = tokens.slice(i, i + batchSize).join('')
    if (slice.length > 0) {
      chunks.push(slice)
    }
  }
  return chunks
}
