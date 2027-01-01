'use client'

import { Button } from '@repo/ui'
import { Background, Controls, MiniMap, ReactFlow, useReactFlow } from '@xyflow/react'
import { Check, Copy, Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import {
  type ArchEdge,
  type ArchNode,
  clonePresetGraph,
  wouldCreateCycle,
  type XyflowPresetId,
} from '../lib/xyflow-presets'

export function UncontrolledFlowInner({
  presetId,
  onSelectNode,
  onNotice,
}: {
  presetId: XyflowPresetId
  onSelectNode: (node: ArchNode | null) => void
  onNotice: (message: string | null) => void
}) {
  const t = useTranslations('EngineeringLab.xyflow')
  const { addNodes, getEdges, getNodes, toObject } = useReactFlow<ArchNode, ArchEdge>()
  const [initial] = useState(() => clonePresetGraph(presetId))
  const [copied, setCopied] = useState(false)
  const copiedTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
    }
  }, [])

  const handleAddNode = () => {
    const nextIndex = getNodes().length + 1
    addNodes({
      id: `uncontrolled-${Date.now().toString(36)}`,
      position: { x: 80 + (nextIndex % 4) * 160, y: 260 + Math.floor(nextIndex / 4) * 70 },
      data: {
        label: `Service #${nextIndex}`,
        role: 'Added via useReactFlow().addNodes()',
      },
    })
    onNotice(null)
  }

  const handleExportJson = async () => {
    if (!navigator.clipboard?.writeText) {
      setCopied(false)
      return
    }
    const payload = JSON.stringify({ mode: 'uncontrolled', presetId, ...toObject() }, null, 2)
    try {
      await navigator.clipboard.writeText(payload)
      setCopied(true)
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
      copiedTimerRef.current = window.setTimeout(() => {
        copiedTimerRef.current = null
        setCopied(false)
      }, 1800)
    } catch {
      setCopied(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-card/70 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={handleAddNode} className="h-7 gap-1 text-xs">
            <Plus className="h-3.5 w-3.5" />
            <span>{t('addNode')}</span>
          </Button>
          <span className="font-mono text-[11px] text-muted-foreground">{t('uncontrolledNote')}</span>
        </div>

        <Button type="button" variant="outline" size="sm" onClick={handleExportJson} className="h-7 gap-1 text-xs">
          {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? t('exported') : t('exportJson')}</span>
        </Button>
      </div>

      <div className="h-88 w-full sm:h-112">
        <ReactFlow
          defaultNodes={initial.nodes}
          defaultEdges={initial.edges}
          onNodeClick={(_event, node) => onSelectNode(node)}
          onPaneClick={() => onSelectNode(null)}
          isValidConnection={(connection) => {
            const cyclic = wouldCreateCycle(getEdges(), connection)
            if (cyclic) {
              onNotice(t('cycleBlocked'))
            }
            return !cyclic
          }}
          fitView
          fitViewOptions={{ padding: 0.28 }}
        >
          <Background gap={18} size={1} />
          <Controls />
          <MiniMap pannable zoomable className="hidden! md:block!" style={{ width: 136, height: 82 }} />
        </ReactFlow>
      </div>
    </>
  )
}
