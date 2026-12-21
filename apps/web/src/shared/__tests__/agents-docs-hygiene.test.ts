// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const REPO_ROOT = resolve(fileURLToPath(new URL('../../../../../', import.meta.url)))
const ROOT_AGENTS_PATH = join(REPO_ROOT, 'AGENTS.md')
const AGENTS_DIR = join(REPO_ROOT, '.agents')

const MAX_ROOT_AGENTS_BYTES = 10_500
const MAX_ROOT_AGENTS_LINES = 125

/**
 * Legacy / removed identifiers that previously caused documentation drift and LLM hallucinations.
 * Active operational AI docs must never re-introduce them.
 */
const BANNED_LEGACY_TERMS: readonly RegExp[] = [
  /\bADMIN_SECRET_PASSCODE\b/,
  /\bVisitorSession\b/,
  /\bPageSectionNavigator\b/,
  /\bGUEST_PASS_ISSUED\b/,
  /\bRESEND_API_KEY\b/,
  /\bpackages\/redis\b/,
  /@repo\/redis\b/,
]

const CONCRETE_REPO_PATH_REGEX =
  /`((?:apps|packages|\.agents|\.github|docker|scripts)\/[a-zA-Z0-9_.\-/]+\.(?:tsx|ts|mjs|cjs|jsx|js|json|mdx|md|yaml|yml|css|prisma))`/g

const ROUTED_DOC_PATH_REGEX = /`((?:\.agents\/[a-zA-Z0-9_.\-/]+\.md)|(?:[a-zA-Z0-9_.\-/]+\/AGENTS\.md))`/g

function collectMarkdownFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(fullPath))
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(fullPath)
    }
  }
  return results
}

function getOperationalAiDocFiles(): string[] {
  const agentDocs = collectMarkdownFiles(AGENTS_DIR).filter((filePath) => {
    const rel = relative(REPO_ROOT, filePath).replace(/\\/g, '/')
    // Personal brainstorming/roadmap backlog intentionally mentions future planned paths & ideas
    return rel !== '.agents/tech-debt-backlog.md'
  })

  const extraEntrypoints = [
    ROOT_AGENTS_PATH,
    join(REPO_ROOT, '.github/copilot-instructions.md'),
    join(REPO_ROOT, 'apps/web/messages/AGENTS.md'),
    join(REPO_ROOT, 'apps/web/src/features/interactive-labs/AGENTS.md'),
  ].filter((filePath) => existsSync(filePath))

  return [...extraEntrypoints, ...agentDocs]
}

describe('AI Agent Docs Hygiene Guard (AGENTS.md & .agents/)', () => {
  it('keeps root AGENTS.md within always-on token and line budgets', () => {
    const content = readFileSync(ROOT_AGENTS_PATH, 'utf8')
    const byteLength = Buffer.byteLength(content, 'utf8')
    const lineCount = content.split(/\r?\n/).length

    expect(byteLength).toBeLessThanOrEqual(MAX_ROOT_AGENTS_BYTES)
    expect(lineCount).toBeLessThanOrEqual(MAX_ROOT_AGENTS_LINES)
  })

  it('ensures every routed AI doc in AGENTS.md exists and no non-skill .agents/ doc is orphaned', () => {
    const rootContent = readFileSync(ROOT_AGENTS_PATH, 'utf8')
    const routedDocs = new Set<string>()

    for (const match of rootContent.matchAll(ROUTED_DOC_PATH_REGEX)) {
      const relPath = match[1]
      if (!relPath || relPath.includes('*')) {
        continue
      }
      routedDocs.add(relPath)
    }

    const missingRouted = [...routedDocs].filter((relPath) => !existsSync(join(REPO_ROOT, relPath)))
    expect(missingRouted).toEqual([])

    const nonSkillAgentDocs = collectMarkdownFiles(AGENTS_DIR)
      .map((filePath) => relative(REPO_ROOT, filePath).replace(/\\/g, '/'))
      .filter((relPath) => !relPath.startsWith('.agents/skills/'))

    const orphanedDocs = nonSkillAgentDocs.filter((relPath) => !routedDocs.has(relPath))
    expect(orphanedDocs).toEqual([])
  })

  it('verifies every concrete repository file path referenced in operational AI docs exists on disk', () => {
    const missingPaths: string[] = []

    for (const filePath of getOperationalAiDocFiles()) {
      const sourceRel = relative(REPO_ROOT, filePath).replace(/\\/g, '/')
      const content = readFileSync(filePath, 'utf8')

      for (const match of content.matchAll(CONCRETE_REPO_PATH_REGEX)) {
        const candidate = match[1]
        if (!candidate) {
          continue
        }
        // Ignore build outputs, generated clients, node_modules, and intentionally referenced runtime artifacts
        if (
          candidate.includes('/dist/') ||
          candidate.includes('/generated/') ||
          candidate.includes('/node_modules/') ||
          candidate.endsWith('/route.js')
        ) {
          continue
        }
        if (!existsSync(join(REPO_ROOT, candidate))) {
          missingPaths.push(`${sourceRel} -> ${candidate}`)
        }
      }
    }

    expect(missingPaths).toEqual([])
  })

  it('forbids removed legacy identifiers from reappearing in operational AI docs', () => {
    const violations: string[] = []

    for (const filePath of getOperationalAiDocFiles()) {
      const sourceRel = relative(REPO_ROOT, filePath).replace(/\\/g, '/')
      const lines = readFileSync(filePath, 'utf8').split(/\r?\n/)

      for (let idx = 0; idx < lines.length; idx += 1) {
        const line = lines[idx] ?? ''
        for (const pattern of BANNED_LEGACY_TERMS) {
          if (pattern.test(line)) {
            violations.push(`${sourceRel}:${idx + 1} matches ${pattern.source}`)
          }
        }
      }
    }

    expect(violations).toEqual([])
  })
})
