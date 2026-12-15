'use client'

import { Badge } from '@repo/ui'
import type { CompilerDemoMode, NodeRenderSnapshot, RenderTreeNodeSpec } from '../../lib/react-compiler-engine'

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
  if (outcome === 'rendered') return 'border-brand-accent/70 bg-brand-accent/5'
  if (outcome === 'opt-out-rendered') return 'border-warning/70 bg-warning/10'
  if (outcome === 'skipped') return 'border-success/50 bg-success/5'
  return 'border-border/80 bg-card'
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

  return (
    <div
      data-testid={`compiler-node-${spec.id}`}
      className={`rounded-xl border p-3.5 transition-colors ${getCardBorderClass(snapshot.lastOutcome)}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-foreground">{spec.label}</span>
        <Badge variant={snapshot.lastOutcome === 'skipped' ? 'secondary' : 'outline'} className="font-mono text-[10px]">
          {statusText}
        </Badge>
      </div>

      <p className="mt-1.5 truncate font-mono text-[11px] text-muted-foreground">{spec.propsSummary}</p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2 font-mono text-[10px]">
        <span className="text-foreground">
          {labels.commits}: <strong>{snapshot.renderCount}</strong>
        </span>
        <div className="flex items-center gap-1.5">
          {showDirectiveTag ? (
            <span className="rounded-sm border border-warning/50 bg-warning/15 px-1.5 py-0.5 text-warning">
              &quot;use no memo&quot;
            </span>
          ) : null}
          <span className="text-muted-foreground">~{spec.heavyWorkMs}ms</span>
        </div>
      </div>
    </div>
  )
}
