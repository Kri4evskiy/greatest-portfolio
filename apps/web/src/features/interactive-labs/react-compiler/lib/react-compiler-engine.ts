export type CompilerDemoMode = 'compiler' | 'legacy' | 'opt-out'
export type RenderTriggerId = 'counter' | 'filter' | 'theme' | 'query'
export type RenderNodeId =
  | 'app-shell'
  | 'header-toolbar'
  | 'filter-sidebar'
  | 'metrics-chart'
  | 'activity-feed'
  | 'feed-item'

export interface RenderTreeNodeSpec {
  readonly id: RenderNodeId
  readonly label: string
  readonly depth: 0 | 1 | 2
  readonly propsSummary: string
  readonly heavyWorkMs: number
  readonly hasOptOutDirective?: boolean
}

export interface NodeRenderSnapshot {
  readonly id: RenderNodeId
  readonly renderCount: number
  readonly skippedCount: number
  readonly lastOutcome: 'idle' | 'rendered' | 'skipped' | 'opt-out-rendered'
}

export interface CommitLogEntry {
  readonly seq: number
  readonly trigger: RenderTriggerId
  readonly mode: CompilerDemoMode
  readonly renderedCount: number
  readonly skippedCount: number
  readonly estimatedMs: number
}

export const RENDER_TREE_NODES: readonly RenderTreeNodeSpec[] = [
  {
    id: 'app-shell',
    label: '<AppShell />',
    depth: 0,
    propsSummary: 'state: { count, filter, theme }',
    heavyWorkMs: 0.4,
  },
  {
    id: 'header-toolbar',
    label: '<HeaderToolbar />',
    depth: 1,
    propsSummary: 'count, onIncrement={() => ...}',
    heavyWorkMs: 0.6,
  },
  {
    id: 'filter-sidebar',
    label: '<FilterSidebar />',
    depth: 1,
    propsSummary: 'filter, onToggleFilter={() => ...}',
    heavyWorkMs: 1.2,
  },
  {
    id: 'metrics-chart',
    label: '<MetricsChart />',
    depth: 1,
    propsSummary: 'config={{ theme }} (inline obj)',
    heavyWorkMs: 8.5,
    hasOptOutDirective: true,
  },
  {
    id: 'activity-feed',
    label: '<ActivityFeed />',
    depth: 1,
    propsSummary: 'filter, queryData (TanStack)',
    heavyWorkMs: 4.2,
  },
  {
    id: 'feed-item',
    label: '<FeedItem /> × 20',
    depth: 2,
    propsSummary: 'item, onSelect={() => ...}',
    heavyWorkMs: 3.1,
  },
] as const

/**
 * Exact set of nodes whose real data dependencies change for each trigger
 * when React 19 Compiler auto-memoizes inline objects & callbacks.
 */
const COMPILER_AFFECTED_NODES: Readonly<Record<RenderTriggerId, readonly RenderNodeId[]>> = {
  counter: ['app-shell', 'header-toolbar'],
  filter: ['app-shell', 'filter-sidebar', 'activity-feed', 'feed-item'],
  theme: ['app-shell', 'metrics-chart'],
  query: ['activity-feed', 'feed-item'],
}

export function createInitialNodeSnapshots(): Record<RenderNodeId, NodeRenderSnapshot> {
  return {
    'app-shell': { id: 'app-shell', renderCount: 1, skippedCount: 0, lastOutcome: 'idle' },
    'header-toolbar': { id: 'header-toolbar', renderCount: 1, skippedCount: 0, lastOutcome: 'idle' },
    'filter-sidebar': { id: 'filter-sidebar', renderCount: 1, skippedCount: 0, lastOutcome: 'idle' },
    'metrics-chart': { id: 'metrics-chart', renderCount: 1, skippedCount: 0, lastOutcome: 'idle' },
    'activity-feed': { id: 'activity-feed', renderCount: 1, skippedCount: 0, lastOutcome: 'idle' },
    'feed-item': { id: 'feed-item', renderCount: 1, skippedCount: 0, lastOutcome: 'idle' },
  }
}

export function simulateRenderCommit(
  prev: Readonly<Record<RenderNodeId, NodeRenderSnapshot>>,
  trigger: RenderTriggerId,
  mode: CompilerDemoMode,
  nextSeq: number,
): {
  nextSnapshots: Record<RenderNodeId, NodeRenderSnapshot>
  logEntry: CommitLogEntry
} {
  const compilerTargets = new Set<RenderNodeId>(COMPILER_AFFECTED_NODES[trigger])
  const nextSnapshots = { ...prev }
  let renderedCount = 0
  let skippedCount = 0
  let estimatedMs = 0

  for (const node of RENDER_TREE_NODES) {
    const current = prev[node.id]
    let shouldRender = false
    let isOptOut = false

    if (mode === 'legacy') {
      // Without React Compiler or manual useMemo/React.memo:
      // Root state updates recreate inline objects/callbacks and cascade through all children;
      // TanStack Query invalidation still scopes to its subscriber subtree.
      shouldRender = trigger === 'query' ? compilerTargets.has(node.id) : true
    } else if (mode === 'compiler') {
      shouldRender = compilerTargets.has(node.id)
    } else {
      // 'opt-out': Compiler memoizes everything EXCEPT the node marked `"use no memo"`
      if (node.hasOptOutDirective && trigger !== 'query') {
        shouldRender = true
        isOptOut = !compilerTargets.has(node.id)
      } else {
        shouldRender = compilerTargets.has(node.id)
      }
    }

    if (shouldRender) {
      renderedCount += 1
      estimatedMs += node.heavyWorkMs
      nextSnapshots[node.id] = {
        ...current,
        renderCount: current.renderCount + 1,
        lastOutcome: isOptOut ? 'opt-out-rendered' : 'rendered',
      }
    } else {
      skippedCount += 1
      nextSnapshots[node.id] = {
        ...current,
        skippedCount: current.skippedCount + 1,
        lastOutcome: 'skipped',
      }
    }
  }

  return {
    nextSnapshots,
    logEntry: {
      seq: nextSeq,
      trigger,
      mode,
      renderedCount,
      skippedCount,
      estimatedMs: Number(estimatedMs.toFixed(1)),
    },
  }
}
