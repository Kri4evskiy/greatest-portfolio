import { formatKnowledgeSegmentLabel, type SupportedLocale } from '@repo/shared-schemas'
import { cache } from 'react'
import { getAllKnowledgeArticles, getAllKnowledgeFrontmatters } from './mdx-fs-loader'
import { normalizeLocale } from './mdx-tree-builder'
import type { KnowledgeSearchItem } from './mdx-types'

type TagCountEntry = { tag: string; count: number }

const globalForSearchIndex = globalThis as unknown as {
  __kbProdSearchIndexCache?: Map<SupportedLocale, KnowledgeSearchItem[]>
  __kbProdTagsCache?: Map<SupportedLocale, TagCountEntry[]>
}

const prodSearchIndexCache =
  globalForSearchIndex.__kbProdSearchIndexCache ?? new Map<SupportedLocale, KnowledgeSearchItem[]>()
globalForSearchIndex.__kbProdSearchIndexCache = prodSearchIndexCache

const prodTagsCache = globalForSearchIndex.__kbProdTagsCache ?? new Map<SupportedLocale, TagCountEntry[]>()
globalForSearchIndex.__kbProdTagsCache = prodTagsCache

function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production'
}

export const getKnowledgeSearchIndex = cache((localeInput?: string): KnowledgeSearchItem[] => {
  const locale = normalizeLocale(localeInput)
  if (isProductionRuntime()) {
    const cached = prodSearchIndexCache.get(locale)
    if (cached) {
      return cached
    }
  }

  const docs = getAllKnowledgeArticles(locale)

  const items = docs.map((doc) => {
    const subSegments = doc.pathSegments.slice(1, -1)
    const subtopicLabel = subSegments.map((seg) => formatKnowledgeSegmentLabel(seg, locale)).join(' / ')

    return {
      routePath: doc.routePath,
      title: doc.title,
      sidebarLabel: doc.sidebarLabel,
      summary: doc.summary,
      category: doc.category,
      topicLabel: formatKnowledgeSegmentLabel(doc.category, locale),
      subtopicLabel,
      format: doc.format,
      tags: doc.tags,
      readingTime: doc.readingTime,
      headings: doc.toc.filter((h) => h.level === 2 || h.level === 3).map((h) => ({ id: h.id, text: h.text })),
    }
  })

  if (isProductionRuntime()) {
    prodSearchIndexCache.set(locale, items)
  }
  return items
})

export const getAllKnowledgeTags = cache((localeInput?: string): TagCountEntry[] => {
  const locale = normalizeLocale(localeInput)
  if (isProductionRuntime()) {
    const cached = prodTagsCache.get(locale)
    if (cached) {
      return cached
    }
  }

  const frontmatters = getAllKnowledgeFrontmatters(locale)
  const counts = new Map<string, number>()

  for (const doc of frontmatters) {
    for (const tag of doc.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }

  const tags = Array.from(counts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))

  if (isProductionRuntime()) {
    prodTagsCache.set(locale, tags)
  }
  return tags
})
