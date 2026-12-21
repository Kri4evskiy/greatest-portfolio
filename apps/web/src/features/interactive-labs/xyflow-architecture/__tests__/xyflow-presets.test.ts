// @vitest-environment node
import { SUPPORTED_LOCALES } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import { getArticleByPathSegments } from '@/entities/knowledge-content'
import { clonePresetGraph, wouldCreateCycle, XYFLOW_PRESETS, type XyflowPresetId } from '../lib/xyflow-presets'

describe('XYFlow presets & DAG cycle validation', () => {
  it('resolves every node articlePath in all presets to a real MDX article in every locale', () => {
    const presetIds = Object.keys(XYFLOW_PRESETS) as XyflowPresetId[]
    expect(presetIds.length).toBe(3)

    for (const presetId of presetIds) {
      const preset = XYFLOW_PRESETS[presetId]
      for (const node of preset.nodes) {
        if (!node.data.articlePath) {
          continue
        }
        const segments = node.data.articlePath.split('/')
        for (const locale of SUPPORTED_LOCALES) {
          const article = getArticleByPathSegments(segments, locale)
          expect(
            article,
            `Broken articlePath "${node.data.articlePath}" on node "${node.id}" in preset "${presetId}" (${locale})`,
          ).not.toBeNull()
        }
      }
    }
  })

  it('detects self-loops, direct cycles, and transitive cycles while allowing valid DAG edges', () => {
    const edges = [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'c' },
    ]

    expect(wouldCreateCycle(edges, { source: 'a', target: 'a' })).toBe(true)
    expect(wouldCreateCycle(edges, { source: 'b', target: 'a' })).toBe(true)
    expect(wouldCreateCycle(edges, { source: 'c', target: 'a' })).toBe(true)
    expect(wouldCreateCycle(edges, { source: 'a', target: 'c' })).toBe(false)
    expect(wouldCreateCycle(edges, { source: 'c', target: 'd' })).toBe(false)
  })

  it('deep-clones preset graphs so UI mutations never alter static definitions', () => {
    const cloned = clonePresetGraph('monorepo')
    const firstNode = cloned.nodes[0]
    expect(firstNode).toBeDefined()
    if (firstNode) {
      firstNode.position.x = 9999
      firstNode.data.label = 'Mutated'
    }

    expect(XYFLOW_PRESETS.monorepo.nodes[0]?.position.x).not.toBe(9999)
    expect(XYFLOW_PRESETS.monorepo.nodes[0]?.data.label).not.toBe('Mutated')
  })
})
