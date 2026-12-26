import { AI_RETRIEVAL_LIMITS } from './ai.constants.js'

/**
 * Matches invisible Unicode format/control characters commonly used in prompt smuggling:
 * zero-width spaces, directional bidi overrides, BOM, and the Unicode Tags block (U+E0000..U+E007F).
 */
export const INVISIBLE_UNICODE_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u{E0000}-\u{E007F}]/gu

const WORD_SPLIT_REGEX = /[^\p{L}\p{N}+#.-]+/u

/** Removes zero-width, bidi-override, BOM, and Unicode Tag smuggling characters. */
export function stripInvisibleUnicode(raw: string): string {
  return raw.replace(INVISIBLE_UNICODE_REGEX, '')
}

/** Lowercases and splits text into retrieval tokens, dropping single-character noise. */
export function tokenizeForRetrieval(text: string): string[] {
  return text
    .toLowerCase()
    .split(WORD_SPLIT_REGEX)
    .filter((token) => token.length >= AI_RETRIEVAL_LIMITS.minTokenLength)
}

/** Counts how many query tokens occur as case-insensitive substrings inside `haystack`. */
export function scoreKeywordOverlap(queryTokens: readonly string[], haystack: string): number {
  if (queryTokens.length === 0) {
    return 0
  }
  const lower = haystack.toLowerCase()
  let score = 0
  for (const token of queryTokens) {
    if (lower.includes(token)) {
      score += 1
    }
  }
  return score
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
