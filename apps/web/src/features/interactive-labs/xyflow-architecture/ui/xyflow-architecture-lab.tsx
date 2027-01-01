'use client'

import '@xyflow/react/dist/style.css'

import { Badge, Button } from '@repo/ui'
import { ReactFlowProvider } from '@xyflow/react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { ArchNode, XyflowPresetId } from '../lib/xyflow-presets'
import { ControlledFlowWorkspace } from './controlled-flow-workspace'
import { SelectedNodeBar } from './selected-node-bar'
import { UncontrolledFlowInner } from './uncontrolled-flow-workspace'

type FlowMode = 'controlled' | 'uncontrolled'

const PRESET_IDS: readonly XyflowPresetId[] = ['monorepo', 'edge-auth', 'flow-basics']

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
