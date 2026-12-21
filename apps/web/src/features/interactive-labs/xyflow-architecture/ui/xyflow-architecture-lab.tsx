'use client'

import '@xyflow/react/dist/style.css'

import { Badge, Button } from '@repo/ui'
import {
  addEdge,
  Background,
  type Connection,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
} from '@xyflow/react'
import { ArrowUpRight, Check, Copy, Plus, Redo2, RotateCcw, Undo2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'
import { buildKnowledgeBasePath } from '@/shared/i18n/app-routes'
import { Link } from '@/shared/i18n/navigation'
import {
  type ArchEdge,
  type ArchNode,
  clonePresetGraph,
  wouldCreateCycle,
  type XyflowPresetId,
} from '../lib/xyflow-presets'

type FlowMode = 'controlled' | 'uncontrolled'

interface GraphSnapshot {
  readonly nodes: ArchNode[]
  readonly edges: ArchEdge[]
}

const MAX_HISTORY = 20

const PRESET_IDS: readonly XyflowPresetId[] = ['monorepo', 'edge-auth', 'flow-basics']

function cloneSnapshot(nodes: readonly ArchNode[], edges: readonly ArchEdge[]): GraphSnapshot {
  return {
    nodes: nodes.map((n) => ({ ...n, position: { ...n.position }, data: { ...n.data } })),
    edges: edges.map((e) => ({ ...e })),
  }
}

function SelectedNodeBar({ node, onClose }: { node: ArchNode; onClose: () => void }) {
  const t = useTranslations('EngineeringLab.xyflow')
  return (
    <div
      data-testid="xyflow-selected-node"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-card px-4 py-2.5 text-xs"
    >
      <div className="min-w-0 space-y-0.5">
        <p className="font-semibold text-foreground">{node.data.label}</p>
        <p className="font-mono text-[11px] text-muted-foreground">{node.data.role}</p>
      </div>
      <div className="flex items-center gap-2">
        {node.data.articlePath ? (
          <Link
            href={buildKnowledgeBasePath(node.data.articlePath)}
            className="inline-flex items-center gap-1 rounded-md border border-brand-accent/40 bg-surface-subtle px-2.5 py-1 font-mono text-[11px] font-medium text-brand-accent transition-colors hover:bg-brand-accent/10"
          >
            <span>{t('openLinkedArticle')}</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        ) : null}
        <Button type="button" variant="ghost" size="sm" onClick={onClose} className="h-7 px-2 font-mono text-[11px]">
          {t('dismiss')}
        </Button>
      </div>
    </div>
  )
}

function ControlledFlowWorkspace({
  presetId,
  onSelectNode,
  onNotice,
}: {
  presetId: XyflowPresetId
  onSelectNode: (node: ArchNode | null) => void
  onNotice: (message: string | null) => void
}) {
  const t = useTranslations('EngineeringLab.xyflow')
  const initial = clonePresetGraph(presetId)
  const [nodes, setNodes, onNodesChange] = useNodesState<ArchNode>(initial.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<ArchEdge>(initial.edges)
  const [past, setPast] = useState<GraphSnapshot[]>([])
  const [future, setFuture] = useState<GraphSnapshot[]>([])
  const [copied, setCopied] = useState(false)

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
    const payload = JSON.stringify({ mode: 'controlled', presetId, nodes, edges }, null, 2)
    await navigator.clipboard?.writeText(payload)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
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

function UncontrolledFlowInner({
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
    const payload = JSON.stringify({ mode: 'uncontrolled', presetId, ...toObject() }, null, 2)
    await navigator.clipboard?.writeText(payload)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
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

      <div className="h-[22rem] w-full sm:h-[28rem]">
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

export function XyflowArchitectureLab() {
  const t = useTranslations('EngineeringLab.xyflow')
  const [mode, setMode] = useState<FlowMode>('controlled')
  const [presetId, setPresetId] = useState<XyflowPresetId>('monorepo')
  const [selectedNode, setSelectedNode] = useState<ArchNode | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const handleModeChange = (nextMode: FlowMode) => {
    setMode(nextMode)
    setSelectedNode(null)
    setNotice(null)
  }

  const handlePresetChange = (nextPreset: XyflowPresetId) => {
    setPresetId(nextPreset)
    setSelectedNode(null)
    setNotice(null)
  }

  return (
    <div data-testid="xyflow-lab-root" className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-xs">
      {/* Top Mode & Preset Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-surface-subtle/60 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t('modeLabel')}
          </span>
          {(['controlled', 'uncontrolled'] as const).map((item) => (
            <Button
              key={item}
              type="button"
              size="sm"
              variant={mode === item ? 'accent' : 'outline'}
              onClick={() => handleModeChange(item)}
              className="h-7 px-2.5 font-mono text-[11px]"
            >
              {item === 'controlled' ? t('modeControlled') : t('modeUncontrolled')}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t('presetLabel')}
          </span>
          {PRESET_IDS.map((id) => (
            <Button
              key={id}
              type="button"
              size="sm"
              variant={presetId === id ? 'secondary' : 'ghost'}
              onClick={() => handlePresetChange(id)}
              className="h-7 px-2.5 font-mono text-[11px]"
            >
              {t(`presets.${id}`)}
            </Button>
          ))}
        </div>
      </div>

      {notice ? (
        <div className="flex items-center justify-between border-b border-warning/30 bg-warning/10 px-3 py-1.5 font-mono text-[11px] text-warning">
          <span>{notice}</span>
          <Badge variant="outline" className="font-mono text-[10px]">
            DAG Guard
          </Badge>
        </div>
      ) : null}

      {mode === 'controlled' ? (
        <ControlledFlowWorkspace
          key={`controlled-${presetId}`}
          presetId={presetId}
          onSelectNode={setSelectedNode}
          onNotice={setNotice}
        />
      ) : (
        <ReactFlowProvider key={`uncontrolled-${presetId}`}>
          <UncontrolledFlowInner presetId={presetId} onSelectNode={setSelectedNode} onNotice={setNotice} />
        </ReactFlowProvider>
      )}

      {selectedNode ? (
        <SelectedNodeBar node={selectedNode} onClose={() => setSelectedNode(null)} />
      ) : (
        <div className="border-t border-border/60 bg-surface-subtle/40 px-4 py-2 font-mono text-[11px] text-muted-foreground">
          {t('canvasHint')}
        </div>
      )}
    </div>
  )
}
