'use client'

import { Button } from '@repo/ui'
import {
  addEdge,
  Background,
  type Connection,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from '@xyflow/react'
import { Check, Copy, Plus, Redo2, RotateCcw, Undo2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  type ArchEdge,
  type ArchNode,
  clonePresetGraph,
  wouldCreateCycle,
  type XyflowPresetId,
} from '../lib/xyflow-presets'

interface GraphSnapshot {
  readonly nodes: ArchNode[]
  readonly edges: ArchEdge[]
}

const MAX_HISTORY = 20

function cloneSnapshot(nodes: readonly ArchNode[], edges: readonly ArchEdge[]): GraphSnapshot {
  return {
    nodes: nodes.map((n) => ({ ...n, position: { ...n.position }, data: { ...n.data } })),
    edges: edges.map((e) => ({ ...e })),
  }
}

export function ControlledFlowWorkspace({
  presetId,
  onSelectNode,
  onNotice,
}: {
  presetId: XyflowPresetId
  onSelectNode: (node: ArchNode | null) => void
  onNotice: (message: string | null) => void
}) {
  const t = useTranslations('EngineeringLab.xyflow')
  const [initial] = useState(() => clonePresetGraph(presetId))
  const [nodes, setNodes, onNodesChange] = useNodesState<ArchNode>(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<ArchEdge>(initial.edges)
  const [past, setPast] = useState<GraphSnapshot[]>([])
  const [future, setFuture] = useState<GraphSnapshot[]>([])
  const [copied, setCopied] = useState(false)
  const copiedTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current)
      }
    }
  }, [])

  const pushHistory = useCallback((snapshot: GraphSnapshot) => {
    setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), snapshot])
    setFuture([])
  }, [])

  const isValidConnection = useCallback(
    (connection: ArchEdge | Connection) => {
      const cyclic = wouldCreateCycle(edges, connection)
      if (cyclic) {
        onNotice(t('cycleBlocked'))
      }
      return !cyclic
    },
    [edges, onNotice, t],
  )

  const onConnect = useCallback(
    (connection: Connection) => {
      if (wouldCreateCycle(edges, connection)) {
        onNotice(t('cycleBlocked'))
        return
      }
      pushHistory(cloneSnapshot(nodes, edges))
      onNotice(null)
      setEdges((prev) => addEdge({ ...connection, animated: true }, prev))
    },
    [edges, nodes, onNotice, pushHistory, setEdges, t],
  )

  const handleAddNode = () => {
    pushHistory(cloneSnapshot(nodes, edges))
    const nextIndex = nodes.length + 1
    const newNode: ArchNode = {
      id: `custom-${Date.now().toString(36)}`,
      position: { x: 80 + (nextIndex % 4) * 160, y: 260 + Math.floor(nextIndex / 4) * 70 },
      data: {
        label: `Service #${nextIndex}`,
        role: 'Custom Node · Drag & Connect',
      },
    }
    setNodes((prev) => [...prev, newNode])
    onNotice(null)
  }

  const handleUndo = () => {
    const previous = past[past.length - 1]
    if (!previous) return
    setPast((prev) => prev.slice(0, -1))
    setFuture((prev) => [...prev, cloneSnapshot(nodes, edges)])
    setNodes(previous.nodes)
    setEdges(previous.edges)
    onNotice(null)
  }

  const handleRedo = () => {
    const next = future[future.length - 1]
    if (!next) return
    setFuture((prev) => prev.slice(0, -1))
    setPast((prev) => [...prev, cloneSnapshot(nodes, edges)])
    setNodes(next.nodes)
    setEdges(next.edges)
    onNotice(null)
  }

  const handleReset = () => {
    pushHistory(cloneSnapshot(nodes, edges))
    const fresh = clonePresetGraph(presetId)
    setNodes(fresh.nodes)
    setEdges(fresh.edges)
    onSelectNode(null)
    onNotice(null)
  }

  const handleExportJson = async () => {
    if (!navigator.clipboard?.writeText) {
      setCopied(false)
      return
    }
    const payload = JSON.stringify({ mode: 'controlled', presetId, nodes, edges }, null, 2)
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
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={handleAddNode} className="h-7 gap-1 text-xs">
            <Plus className="h-3.5 w-3.5" />
            <span>{t('addNode')}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={past.length === 0}
            onClick={handleUndo}
            aria-label={t('undo')}
            className="h-7 px-2"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={future.length === 0}
            onClick={handleRedo}
            aria-label={t('redo')}
            className="h-7 px-2"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={handleReset} className="h-7 gap-1 text-xs">
            <RotateCcw className="h-3 w-3" />
            <span>{t('reset')}</span>
          </Button>
        </div>

        <Button type="button" variant="outline" size="sm" onClick={handleExportJson} className="h-7 gap-1 text-xs">
          {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? t('exported') : t('exportJson')}</span>
        </Button>
      </div>

      <div className="h-[22rem] w-full sm:h-[28rem]">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeDragStart={() => pushHistory(cloneSnapshot(nodes, edges))}
          onNodeClick={(_event, node) => onSelectNode(node)}
          onPaneClick={() => onSelectNode(null)}
          isValidConnection={isValidConnection}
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
