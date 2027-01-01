import type { KnowledgeCategory } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import {
  buildKnowledgeBreadcrumbs,
  buildKnowledgeTree,
  collectStaticKnowledgeSlugArrays,
  findFolderInTree,
  getAdjacentAndRelatedArticlesFromTree,
} from '../lib/mdx-tree-builder'
import type { MdxArticleFrontmatter } from '../lib/mdx-types'

function makeFrontmatter(
  overrides: Partial<MdxArticleFrontmatter> & {
    pathSegments: string[]
    category: KnowledgeCategory
    order: number
    sidebarLabel: string
  },
): MdxArticleFrontmatter {
  const leafSlug = overrides.pathSegments[overrides.pathSegments.length - 1] ?? 'note'
  const routePath = overrides.pathSegments.join('/')

  return {
    slug: overrides.slug ?? routePath.replaceAll('/', '--'),
    leafSlug: overrides.leafSlug ?? leafSlug,
    routePath: overrides.routePath ?? routePath,
    locale: overrides.locale ?? 'en',
    isFallback: overrides.isFallback ?? false,
    title: overrides.title ?? overrides.sidebarLabel,
    summary: overrides.summary ?? 'Summary',
    readingTime: overrides.readingTime ?? '5 min',
    publishedAt: overrides.publishedAt ?? '2026-12-01',
    format: overrides.format ?? 'deep-dive',
    tags: overrides.tags ?? [],
    tldr: overrides.tldr ?? [],
    ...overrides,
  }
}

describe('mdx-tree-builder (pure tree, breadcrumbs & adjacency helpers)', () => {
  const sampleFrontmatters: readonly MdxArticleFrontmatter[] = [
    makeFrontmatter({
      category: 'this-project',
      pathSegments: ['this-project', 'root-overview'],
      order: 1,
      sidebarLabel: 'Root Overview',
      tags: ['rsc', 'nextjs'],
    }),
    makeFrontmatter({
      category: 'this-project',
      pathSegments: ['this-project', 'security', 'auth-deep-dive'],
      order: 3,
      sidebarLabel: 'Auth Deep Dive',
      tags: ['auth', 'jwt', 'redis'],
    }),
    makeFrontmatter({
      category: 'this-project',
      pathSegments: ['this-project', 'frontend-architecture', 'rsc-islands'],
      order: 2,
      sidebarLabel: 'RSC Islands',
      tags: ['rsc', 'nextjs', 'redis'],
    }),
    makeFrontmatter({
      category: 'react',
      pathSegments: ['react', 'hooks', 'use-sync-store'],
      order: 1,
      sidebarLabel: 'useSyncExternalStore',
      tags: ['rsc', 'state'],
    }),
    makeFrontmatter({
      category: 'nestjs',
      pathSegments: ['nestjs', 'redis-lua'],
      order: 1,
      sidebarLabel: 'Redis Lua',
      tags: ['redis', 'lua'],
    }),
    makeFrontmatter({
      category: 'nestjs',
      pathSegments: ['nestjs', 'auth-guards'],
      order: 2,
      sidebarLabel: 'Auth Guards',
      tags: ['auth', 'jwt'],
    }),
  ]

  it('groups by category, sorts nested folders before articles by minOrder/order, and aggregates counts', () => {
    const tree = buildKnowledgeTree(sampleFrontmatters, 'en')

    expect(tree.map((node) => node.segment)).toEqual(['this-project', 'react', 'nestjs'])

    const thisProject = tree[0]
    expect(thisProject?.articleCount).toBe(3)
    expect(thisProject?.minOrder).toBe(1)
    // Folders precede direct articles even though root-overview has order 1
    expect(thisProject?.children.map((child) => `${child.type}:${child.pathKey}`)).toEqual([
      'folder:this-project/frontend-architecture',
      'folder:this-project/security',
      'article:this-project/root-overview',
    ])
  })

  it('resolves nested folders via findFolderInTree and returns null for missing paths', () => {
    const tree = buildKnowledgeTree(sampleFrontmatters, 'en')

    const found = findFolderInTree(tree, ['this-project', 'security'])
    expect(found?.type).toBe('folder')
    expect(found?.articleCount).toBe(1)
    expect(found?.pathKey).toBe('this-project/security')

    expect(findFolderInTree(tree, ['this-project', 'does-not-exist'])).toBeNull()
    expect(findFolderInTree(tree, ['unknown-root'])).toBeNull()
  })

  it('builds localized breadcrumbs with optional leafOverrideTitle and collects all static slug arrays', () => {
    const crumbs = buildKnowledgeBreadcrumbs(['this-project', 'security', 'auth-deep-dive'], 'en', 'Custom Title')
    expect(crumbs).toEqual([
      { label: 'This Project', href: '/knowledge-base/this-project' },
      { label: 'Security & Zero-Trust', href: '/knowledge-base/this-project/security' },
      { label: 'Custom Title', href: '/knowledge-base/this-project/security/auth-deep-dive' },
    ])

    const tree = buildKnowledgeTree(sampleFrontmatters, 'en')
    const slugs = collectStaticKnowledgeSlugArrays(tree)
    expect(slugs).toContainEqual(['this-project'])
    expect(slugs).toContainEqual(['this-project', 'security'])
    expect(slugs).toContainEqual(['this-project', 'security', 'auth-deep-dive'])
    expect(slugs).toContainEqual(['nestjs', 'redis-lua'])
  })

  it('returns prev/next neighbors and ranks up to 3 related articles by shared tags plus same-category bonus', () => {
    const tree = buildKnowledgeTree(sampleFrontmatters, 'en')
    const result = getAdjacentAndRelatedArticlesFromTree(tree, 'this-project/frontend-architecture/rsc-islands')

    expect(result.prev).toBeNull()
    expect(result.next?.routePath).toBe('this-project/security/auth-deep-dive')
    // rsc-islands shares:
    // - root-overview: ['rsc', 'nextjs'] (2) + same-category (0.5) = 2.5
    // - auth-deep-dive: ['redis'] (1) + same-category (0.5) = 1.5
    // - use-sync-store: ['rsc'] (1) = 1.0 (beats redis-lua via order 1 tiebreaker)
    // - redis-lua: ['redis'] (1) = 1.0
    expect(result.related.map((item) => item.routePath)).toEqual([
      'this-project/root-overview',
      'this-project/security/auth-deep-dive',
      'react/hooks/use-sync-store',
    ])

    const missing = getAdjacentAndRelatedArticlesFromTree(tree, 'this-project/missing')
    expect(missing).toEqual({ prev: null, next: null, related: [] })
  })
})
