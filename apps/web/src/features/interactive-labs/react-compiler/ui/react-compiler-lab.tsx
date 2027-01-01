'use client'

import { Badge, Button, ToggleGroup, ToggleGroupItem } from '@repo/ui'
import { Cpu, Filter, Palette, Plus, RefreshCw, RotateCcw, Sparkles } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import {
  type CommitLogEntry,
  type CompilerDemoMode,
  createInitialNodeSnapshots,
  type NodeRenderSnapshot,
  RENDER_TREE_NODES,
  type RenderNodeId,
  type RenderTriggerId,
  simulateRenderCommit,
} from '../lib/react-compiler-engine'
import { RenderTreeNodeCard } from './render-tree-node-card'

const MAX_COMMIT_LOG = 6

export function ReactCompilerLab() {
  const t = useTranslations('EngineeringLab.compiler')

  const [mode, setMode] = useState<CompilerDemoMode>('compiler')
  const [snapshots, setSnapshots] = useState<Record<RenderNodeId, NodeRenderSnapshot>>(() =>
    createInitialNodeSnapshots(),
  )
  const [commitLog, setCommitLog] = useState<CommitLogEntry[]>([])
  const [counter, setCounter] = useState(0)

  const handleTrigger = (trigger: RenderTriggerId) => {
    if (trigger === 'counter') {
      setCounter((prev) => prev + 1)
    }
    const nextSeq = (commitLog[0]?.seq ?? 0) + 1
    const { nextSnapshots, logEntry } = simulateRenderCommit(snapshots, trigger, mode, nextSeq)
    setSnapshots(nextSnapshots)
    setCommitLog((prev) => [logEntry, ...prev].slice(0, MAX_COMMIT_LOG))
  }

  const handleReset = () => {
    setSnapshots(createInitialNodeSnapshots())
    setCommitLog([])
    setCounter(0)
  }

  const totalRendered = Object.values(snapshots).reduce((sum, node) => sum + Math.max(0, node.renderCount - 1), 0)
  const totalSkipped = Object.values(snapshots).reduce((sum, node) => sum + node.skippedCount, 0)
  const totalEvaluated = totalRendered + totalSkipped
  const savedPct = totalEvaluated > 0 ? Math.round((totalSkipped / totalEvaluated) * 100) : 0

  const rootNode = RENDER_TREE_NODES[0]
  const branchNodes = RENDER_TREE_NODES.filter((node) => node.depth === 1)
  const leafNode = RENDER_TREE_NODES.find((node) => node.depth === 2)

  const nodeLabels = {
    rendered: t('statusRendered'),
    skipped: t('statusSkipped'),
    optOut: t('statusOptOut'),
    idle: t('statusIdle'),
    commits: t('nodeCommits'),
  }

  return (
    <div data-testid="react-compiler-lab" className="space-y-5">
      {/* Performance HUD */}
      <div className="grid gap-px overflow-hidden rounded-lg border border-border/60 bg-border/60 sm:grid-cols-3">
        <div className="bg-surface-subtle/35 px-4 py-3">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>{t('hudCommits')}</span>
            <Cpu aria-hidden="true" className="h-3.5 w-3.5" />
          </div>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-foreground">{totalRendered}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{t('hudCommitsHint')}</p>
        </div>

        <div className="bg-surface-subtle/35 px-4 py-3">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>{t('hudSaved')}</span>
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-brand-accent" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-bold text-success">{totalSkipped}</span>
            <span className="text-xs text-muted-foreground">({savedPct}%)</span>
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{t('hudSavedHint')}</p>
        </div>

        <div className="bg-surface-subtle/35 px-4 py-3">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{t('hudLastCommit')}</p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-foreground">
            {commitLog[0] ? `${commitLog[0].estimatedMs}ms` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
            {commitLog[0]
              ? t('hudLastSummary', {
                  rendered: commitLog[0].renderedCount,
                  total: RENDER_TREE_NODES.length,
                })
              : t('hudWaiting')}
          </p>
        </div>
      </div>

      {/* Control Bar */}
      <div className="space-y-3 rounded-lg border border-border/60 bg-surface-subtle/40 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
              {t('modeLabel')}:
            </span>
            <ToggleGroup
              type="single"
              size="sm"
              value={mode}
              onValueChange={(nextValue) => {
                if (nextValue === 'compiler' || nextValue === 'legacy' || nextValue === 'opt-out') {
                  setMode(nextValue)
                }
              }}
              aria-label={t('modeLabel')}
              className="max-w-full flex-wrap"
            >
              <ToggleGroupItem value="compiler" className="font-mono data-[state=on]:text-brand-accent">
                {t('modeCompiler')}
              </ToggleGroupItem>
              <ToggleGroupItem value="legacy" className="font-mono data-[state=on]:text-brand-accent">
                {t('modeLegacy')}
              </ToggleGroupItem>
              <ToggleGroupItem value="opt-out" className="font-mono data-[state=on]:text-brand-accent">
                {t('modeOptOut')}
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <Button type="button" size="sm" variant="ghost" onClick={handleReset}>
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            {t('reset')}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
          <Button type="button" size="sm" variant="accent" onClick={() => handleTrigger('counter')}>
            <Plus aria-hidden="true" className="h-3.5 w-3.5" />
            {t('triggerCounter', { count: counter })}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => handleTrigger('filter')}>
            <Filter aria-hidden="true" className="h-3.5 w-3.5" />
            {t('triggerFilter')}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => handleTrigger('theme')}>
            <Palette aria-hidden="true" className="h-3.5 w-3.5" />
            {t('triggerTheme')}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => handleTrigger('query')}>
            <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            {t('triggerQuery')}
          </Button>
        </div>
      </div>

      {/* Hierarchical Render Tree */}
      <div className="border-y border-border/60 py-5">
        {rootNode ? (
          <>
            <div className="mx-auto max-w-md">
              <RenderTreeNodeCard spec={rootNode} snapshot={snapshots[rootNode.id]} mode={mode} labels={nodeLabels} />
            </div>
            <div aria-hidden="true" className="mx-auto h-3 w-px bg-border/80" />
          </>
        ) : null}

        <div className="grid gap-3 md:grid-cols-2">
          {branchNodes.map((node) => (
            <RenderTreeNodeCard
              key={node.id}
              spec={node}
              snapshot={snapshots[node.id]}
              mode={mode}
              labels={nodeLabels}
            />
          ))}
        </div>

        {leafNode ? (
          <>
            <div aria-hidden="true" className="ml-auto mr-8 h-3 w-px bg-border/80 sm:mr-24" />
            <div className="ml-auto max-w-sm">
              <RenderTreeNodeCard spec={leafNode} snapshot={snapshots[leafNode.id]} mode={mode} labels={nodeLabels} />
            </div>
          </>
        ) : null}
      </div>

      {/* Commit Log */}
      {commitLog.length > 0 ? (
        <div className="space-y-2">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t('logTitle')}
          </p>
          <ul className="divide-y divide-border/50 border-y border-border/50 font-mono text-xs">
            {commitLog.map((entry) => (
              <li key={entry.seq} className="flex flex-wrap items-center justify-between gap-2 py-2 tabular-nums">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">#{entry.seq}</span>
                  <Badge variant="outline" size="sm" className="font-mono text-[10px]">
                    {entry.mode}
                  </Badge>
                  <span className="text-foreground">{entry.trigger}</span>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="text-warning">{entry.renderedCount} rendered</span>
                  <span className="text-success">{entry.skippedCount} skipped</span>
                  <span className="text-muted-foreground">~{entry.estimatedMs}ms</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
