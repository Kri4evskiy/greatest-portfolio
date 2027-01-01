import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  DEFAULT_LOCALE,
  KNOWLEDGE_CATEGORY_LABELS,
  type KnowledgeCategory,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { cache } from 'react'
import { parseFrontmatterOnly, parseRawMdx } from './mdx-ast-parser'
import {
  buildKnowledgeBreadcrumbs,
  buildKnowledgeTree,
  collectStaticKnowledgeSlugArrays,
  findFolderInTree,
  getAdjacentAndRelatedArticlesFromTree,
  normalizeLocale,
} from './mdx-tree-builder'
import type { KnowledgeTreeFolderNode, MdxArticleDocument, MdxArticleFrontmatter } from './mdx-types'

export { buildKnowledgeBreadcrumbs, normalizeLocale }

interface CachedFrontmatterEntry {
  mtimeMs: number
  frontmatter: MdxArticleFrontmatter
  targetPath: string
  category: KnowledgeCategory
  leafSlug: string
  relativeSubSegments: readonly string[]
  resolvedLocale: SupportedLocale
  isFallback: boolean
}

interface CachedDocumentEntry {
  mtimeMs: number
  doc: MdxArticleDocument
}

const globalForKbCache = globalThis as unknown as {
  __kbFrontmatterCache?: Map<string, CachedFrontmatterEntry>
  __kbDocumentCache?: Map<string, CachedDocumentEntry>
}

const frontmatterCache: Map<string, CachedFrontmatterEntry> =
  globalForKbCache.__kbFrontmatterCache ?? new Map<string, CachedFrontmatterEntry>()
globalForKbCache.__kbFrontmatterCache = frontmatterCache

const documentCache: Map<string, CachedDocumentEntry> =
  globalForKbCache.__kbDocumentCache ?? new Map<string, CachedDocumentEntry>()
globalForKbCache.__kbDocumentCache = documentCache

function resolveContentRoot(): string {
  const candidates = [join(process.cwd(), 'content'), join(process.cwd(), 'apps', 'web', 'content')]
  for (const dir of candidates) {
    if (existsSync(dir)) {
      return dir
    }
  }
  return join(process.cwd(), 'content')
}

function extractBaseSlug(filename: string): string {
  return filename.replace(/\.(en|uk|ru)\.mdx$/, '').replace(/\.mdx$/, '')
}

export function toFrontmatter(doc: MdxArticleDocument): MdxArticleFrontmatter {
  return {
    slug: doc.slug,
    leafSlug: doc.leafSlug,
    category: doc.category,
    pathSegments: doc.pathSegments,
    routePath: doc.routePath,
    locale: doc.locale,
    isFallback: doc.isFallback,
    title: doc.title,
    sidebarLabel: doc.sidebarLabel,
    summary: doc.summary,
    readingTime: doc.readingTime,
    publishedAt: doc.publishedAt,
    order: doc.order,
    format: doc.format,
    tags: doc.tags,
    tldr: doc.tldr,
  }
}

function loadCachedFrontmatterEntry(
  targetPath: string,
  category: KnowledgeCategory,
  leafSlug: string,
  relativeSubSegments: readonly string[],
  resolvedLocale: SupportedLocale,
  isFallback: boolean,
): CachedFrontmatterEntry {
  const mtimeMs = statSync(targetPath).mtimeMs
  const cacheKey = `${targetPath}:${resolvedLocale}:${isFallback ? 'fb' : 'ex'}`
  const cached = frontmatterCache.get(cacheKey)

  if (cached && cached.mtimeMs === mtimeMs) {
    return cached
  }

  const raw = readFileSync(targetPath, 'utf-8')
  const { frontmatter } = parseFrontmatterOnly(raw, category, leafSlug, relativeSubSegments, resolvedLocale, isFallback)
  const entry: CachedFrontmatterEntry = {
    mtimeMs,
    frontmatter,
    targetPath,
    category,
    leafSlug,
    relativeSubSegments,
    resolvedLocale,
    isFallback,
  }
  frontmatterCache.set(cacheKey, entry)
  return entry
}

function loadCachedDocumentFromEntry(entry: CachedFrontmatterEntry): MdxArticleDocument {
  const mtimeMs = statSync(entry.targetPath).mtimeMs
  const cacheKey = `${entry.targetPath}:${entry.resolvedLocale}:${entry.isFallback ? 'fb' : 'ex'}`
  const cached = documentCache.get(cacheKey)

  if (cached && cached.mtimeMs === mtimeMs) {
    return cached.doc
  }

  const raw = readFileSync(entry.targetPath, 'utf-8')
  const doc = parseRawMdx(
    raw,
    entry.category,
    entry.leafSlug,
    entry.relativeSubSegments,
    entry.resolvedLocale,
    entry.isFallback,
  )
  documentCache.set(cacheKey, { mtimeMs, doc })
  return doc
}

function scanCategoryEntriesRecursively(
  dirPath: string,
  category: KnowledgeCategory,
  relativeSubSegments: readonly string[],
  requestedLocale: SupportedLocale,
  outEntries: CachedFrontmatterEntry[],
): void {
  if (!existsSync(dirPath)) return

  const entries = readdirSync(dirPath, { withFileTypes: true })
  const mdxFiles = entries.filter((e) => e.isFile() && e.name.endsWith('.mdx')).map((e) => e.name)
  const uniqueLeafSlugs = Array.from(new Set(mdxFiles.map(extractBaseSlug))).sort()

  for (const leafSlug of uniqueLeafSlugs) {
    const exactCandidate = join(dirPath, `${leafSlug}.${requestedLocale}.mdx`)
    const defaultLocaleCandidate = join(dirPath, `${leafSlug}.${DEFAULT_LOCALE}.mdx`)
    const legacyCandidate = join(dirPath, `${leafSlug}.mdx`)

    let targetPath = ''
    let resolvedLocale: SupportedLocale = requestedLocale
    let isFallback = false

    if (existsSync(exactCandidate)) {
      targetPath = exactCandidate
      resolvedLocale = requestedLocale
      isFallback = false
    } else if (existsSync(defaultLocaleCandidate)) {
      targetPath = defaultLocaleCandidate
      resolvedLocale = DEFAULT_LOCALE
      isFallback = requestedLocale !== DEFAULT_LOCALE
    } else if (existsSync(legacyCandidate)) {
      targetPath = legacyCandidate
      resolvedLocale = DEFAULT_LOCALE
      isFallback = requestedLocale !== DEFAULT_LOCALE
    }

    if (targetPath) {
      outEntries.push(
        loadCachedFrontmatterEntry(targetPath, category, leafSlug, relativeSubSegments, resolvedLocale, isFallback),
      )
    }
  }

  const subDirs = entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort()

  for (const subDir of subDirs) {
    scanCategoryEntriesRecursively(
      join(dirPath, subDir),
      category,
      [...relativeSubSegments, subDir],
      requestedLocale,
      outEntries,
    )
  }
}

const getAllCachedFrontmatterEntriesByLocale = cache((requestedLocale: SupportedLocale): CachedFrontmatterEntry[] => {
  const root = resolveContentRoot()
  const categories = Object.keys(KNOWLEDGE_CATEGORY_LABELS) as KnowledgeCategory[]
  const entries: CachedFrontmatterEntry[] = []

  for (const category of categories) {
    const categoryDir = join(root, category)
    scanCategoryEntriesRecursively(categoryDir, category, [], requestedLocale, entries)
  }

  return entries.sort(
    (a, b) =>
      a.frontmatter.order - b.frontmatter.order || a.frontmatter.routePath.localeCompare(b.frontmatter.routePath),
  )
})

const getAllKnowledgeFrontmattersByLocale = cache((locale: SupportedLocale): MdxArticleFrontmatter[] => {
  return getAllCachedFrontmatterEntriesByLocale(locale).map((entry) => entry.frontmatter)
})

/**
 * Lightweight frontmatter-only list (0 Markdown/HAST body parsing).
 * Used by KnowledgeSidebar, KnowledgeDirectoryExplorer, and tag counters for sub-millisecond response in dev & prod.
 */
export function getAllKnowledgeFrontmatters(localeInput?: string): MdxArticleFrontmatter[] {
  return getAllKnowledgeFrontmattersByLocale(normalizeLocale(localeInput))
}

const getAllKnowledgeArticlesByLocale = cache((locale: SupportedLocale): MdxArticleDocument[] => {
  return getAllCachedFrontmatterEntriesByLocale(locale).map((entry) => loadCachedDocumentFromEntry(entry))
})

export function getAllKnowledgeArticles(localeInput?: string): MdxArticleDocument[] {
  return getAllKnowledgeArticlesByLocale(normalizeLocale(localeInput))
}

const getKnowledgeTreeByLocale = cache((locale: SupportedLocale): KnowledgeTreeFolderNode[] => {
  return buildKnowledgeTree(getAllKnowledgeFrontmattersByLocale(locale), locale)
})

export function getKnowledgeTree(localeInput?: string): KnowledgeTreeFolderNode[] {
  return getKnowledgeTreeByLocale(normalizeLocale(localeInput))
}

const getFrontmatterEntryMapByLocale = cache((locale: SupportedLocale): Map<string, CachedFrontmatterEntry> => {
  const map = new Map<string, CachedFrontmatterEntry>()
  for (const entry of getAllCachedFrontmatterEntriesByLocale(locale)) {
    map.set(entry.frontmatter.routePath, entry)
  }
  return map
})

/**
 * Primitive-keyed `React.cache` loader so `generateMetadata()` and `Page()`
 * share the exact same memoized entry even when Next.js passes distinct `slug[]` array instances.
 */
const getArticleByRouteKey = cache((targetRoute: string, locale: SupportedLocale): MdxArticleDocument | null => {
  const matchedEntry = getFrontmatterEntryMapByLocale(locale).get(targetRoute)
  if (!matchedEntry) {
    return null
  }
  return loadCachedDocumentFromEntry(matchedEntry)
})

/**
 * On-demand single-article HAST loader: parses full Markdown/HAST only for the requested routePath!
 */
export function getArticleByPathSegments(segments: readonly string[], localeInput?: string): MdxArticleDocument | null {
  return getArticleByRouteKey(segments.join('/'), normalizeLocale(localeInput))
}

const getFolderByRouteKey = cache((routeKey: string, locale: SupportedLocale): KnowledgeTreeFolderNode | null => {
  if (!routeKey) return null
  return findFolderInTree(getKnowledgeTreeByLocale(locale), routeKey.split('/'))
})

export function getFolderByPathSegments(
  segments: readonly string[],
  localeInput?: string,
): KnowledgeTreeFolderNode | null {
  if (segments.length === 0) return null
  return getFolderByRouteKey(segments.join('/'), normalizeLocale(localeInput))
}

export function getAllStaticKnowledgeSlugArrays(localeInput: SupportedLocale = DEFAULT_LOCALE): string[][] {
  return collectStaticKnowledgeSlugArrays(getKnowledgeTree(localeInput))
}

export function getAdjacentAndRelatedArticles(
  currentRoutePath: string,
  localeInput?: string,
): {
  prev: MdxArticleFrontmatter | null
  next: MdxArticleFrontmatter | null
  related: MdxArticleFrontmatter[]
} {
  return getAdjacentAndRelatedArticlesFromTree(getKnowledgeTree(normalizeLocale(localeInput)), currentRoutePath)
}
