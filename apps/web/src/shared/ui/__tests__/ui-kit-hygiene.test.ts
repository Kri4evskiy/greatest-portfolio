// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const WEB_SRC_ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)))

/**
 * Explicit allowlist of low-level WAI-ARIA combobox/listbox primitives inside CommandPalette
 * that intentionally render semantic `<input role="combobox">` and `<button role="option">`.
 * Any other UI control in `apps/web/src` MUST use `@repo/ui` primitives (`Button`,
 * `HairlineRowButton`, `CardButton`, `Select`, `Input`, `PasswordInput`, `SearchInput`, `Textarea`).
 */
const ALLOWED_RAW_BUTTON_FILES = new Set(['features/search/ui/command-palette-item.tsx'])
const ALLOWED_RAW_INPUT_FILES = new Set(['features/search/ui/command-palette-modal.tsx'])

function collectTsxSourceFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__tests__' || entry.name === 'node_modules') {
      continue
    }
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectTsxSourceFiles(fullPath))
    } else if (entry.isFile() && entry.name.endsWith('.tsx') && !/\.(?:test|spec)\.tsx$/.test(entry.name)) {
      results.push(fullPath)
    }
  }
  return results
}

function findTagViolations(tagPattern: RegExp, allowlist: ReadonlySet<string>): string[] {
  const violations: string[] = []
  for (const filePath of collectTsxSourceFiles(WEB_SRC_ROOT)) {
    const relPath = relative(WEB_SRC_ROOT, filePath).replace(/\\/g, '/')
    if (allowlist.has(relPath)) {
      continue
    }
    const content = readFileSync(filePath, 'utf8')
    const lines = content.split(/\r?\n/)
    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx] ?? ''
      if (tagPattern.test(line)) {
        violations.push(`${relPath}:${idx + 1}`)
      }
    }
  }
  return violations
}

describe('UI Kit Hygiene Guard (apps/web/src -> @repo/ui)', () => {
  it('forbids native <select> tags in apps/web/src (use @repo/ui Select)', () => {
    expect(findTagViolations(/<select\b/, new Set())).toEqual([])
  })

  it('forbids native <button> tags outside documented WAI-ARIA option allowlist (use @repo/ui Button / HairlineRowButton / CardButton)', () => {
    expect(findTagViolations(/<button\b/, ALLOWED_RAW_BUTTON_FILES)).toEqual([])
  })

  it('forbids native <input> tags outside documented WAI-ARIA combobox allowlist (use @repo/ui Input / PasswordInput / SearchInput)', () => {
    expect(findTagViolations(/<input\b/, ALLOWED_RAW_INPUT_FILES)).toEqual([])
  })

  it('forbids native <textarea> tags in apps/web/src (use @repo/ui Textarea)', () => {
    expect(findTagViolations(/<textarea\b/, new Set())).toEqual([])
  })
})
