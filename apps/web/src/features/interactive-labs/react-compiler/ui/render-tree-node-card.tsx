'use client'

import { Badge } from '@repo/ui'
import type { CompilerDemoMode, NodeRenderSnapshot, RenderTreeNodeSpec } from '../lib/react-compiler-engine'

interface RenderTreeNodeCardProps {
  readonly spec: RenderTreeNodeSpec
  readonly snapshot: NodeRenderSnapshot
  readonly mode: CompilerDemoMode
  readonly labels: {
    readonly rendered: string
    readonly skipped: string
    readonly optOut: string
    readonly idle: string
    readonly commits: string
  }
}

function getCardBorderClass(outcome: NodeRenderSnapshot['lastOutcome']): string {
  if (outcome === 'rendered') return 'border-l-warning bg-surface-subtle/45'
  if (outcome === 'opt-out-rendered') return 'border-l-destructive bg-surface-subtle/45'
  if (outcome === 'skipped') return 'border-l-success bg-surface-subtle/25'
  return 'border-l-border bg-surface-subtle/45'
}

export function RenderTreeNodeCard({ spec, snapshot, mode, labels }: RenderTreeNodeCardProps) {
  const showDirectiveTag = mode === 'opt-out' && spec.hasOptOutDirective

  const statusText =
    snapshot.lastOutcome === 'rendered'
      ? labels.rendered
      : snapshot.lastOutcome === 'opt-out-rendered'
        ? labels.optOut
        : snapshot.lastOutcome === 'skipped'
          ? labels.skipped
          : labels.idle

  const badgeVariant =
    snapshot.lastOutcome === 'skipped'
      ? 'success'
      : snapshot.lastOutcome === 'rendered'
        ? 'warning'
        : snapshot.lastOutcome === 'opt-out-rendered'
          ? 'destructive'
          : 'outline'

  return (
    <div
      data-testid={`compiler-node-${spec.id}`}
      className={`rounded-lg border border-border/70 border-l-2 p-3 transition-colors ${getCardBorderClass(snapshot.lastOutcome)}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-xs font-semibold text-foreground">{spec.label}</span>
        <Badge variant={badgeVariant} size="sm" className="shrink-0 font-mono text-[10px]">
          {statusText}
        </Badge>
      </div>

      <p className="mt-1.5 truncate font-mono text-[11px] text-muted-foreground">{spec.propsSummary}</p>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums">
        <span className="text-foreground">
          {labels.commits}: <strong>{snapshot.renderCount}</strong>
        </span>
        <div className="flex items-center gap-1.5">
          {showDirectiveTag ? (
            <Badge variant="warning" size="sm" className="font-mono font-normal">
              &quot;use no memo&quot;
            </Badge>
          ) : null}
          <span className="text-muted-foreground">~{spec.heavyWorkMs}ms</span>
        </div>
      </div>
    </div>
  )
}
