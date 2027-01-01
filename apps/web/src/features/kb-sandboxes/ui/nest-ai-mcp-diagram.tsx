'use client'

import { DEFAULT_LOCALE, type SupportedLocale, SupportedLocaleEnum } from '@repo/shared-schemas'
import { Badge, ToggleGroup, ToggleGroupItem } from '@repo/ui'
import { Cpu, ShieldCheck, Sparkles, Terminal } from 'lucide-react'
import { useLocale } from 'next-intl'
import { useId, useState } from 'react'
import { AI_EDGES, AI_NODES, type DiagramMode, MCP_EDGES, MCP_NODES, UI_LABELS } from '../lib/nest-ai-mcp-diagram.data'

export function NestAiMcpDiagram({ defaultMode = 'mcp' }: { defaultMode?: DiagramMode | undefined }) {
  const rawLocale = useLocale()
  const parsedLocale = SupportedLocaleEnum.safeParse(rawLocale)
  const locale: SupportedLocale = parsedLocale.success ? parsedLocale.data : DEFAULT_LOCALE

  const rawMarkerId = useId()
  const arrowMarkerId = `nest-flow-arrow-${rawMarkerId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const [mode, setMode] = useState<DiagramMode>(defaultMode)
  const [selectedIndex, setSelectedIndex] = useState<number>(defaultMode === 'ai' ? 1 : 2)

  const nodes = mode === 'mcp' ? MCP_NODES : AI_NODES
  const edges = mode === 'mcp' ? MCP_EDGES : AI_EDGES
  const activeNode = nodes[selectedIndex] ?? nodes[0]

  if (!activeNode) {
    return null
  }

  return (
    <div className="my-6 rounded-xl border border-border bg-card p-4 shadow-xs">
      <div className="flex flex-col gap-3 border-b border-border/60 pb-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 shrink-0 text-primary" />
            <h4 className="text-sm font-semibold text-foreground">{UI_LABELS.headerTitle[locale]}</h4>
          </div>
          <p className="text-[11px] text-muted-foreground">{UI_LABELS.clickHint[locale]}</p>
        </div>

        <ToggleGroup
          type="single"
          variant="segmented"
          size="xs"
          value={mode}
          aria-label={UI_LABELS.headerTitle[locale]}
          onValueChange={(nextValue) => {
            if (nextValue === 'mcp') {
              setMode('mcp')
              setSelectedIndex(2)
            } else if (nextValue === 'ai') {
              setMode('ai')
              setSelectedIndex(1)
            }
          }}
          className="rounded-lg border-border bg-muted/40 p-0.5"
        >
          <ToggleGroupItem
            value="mcp"
            className="h-auto gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-xs"
          >
            <Terminal className="h-3 w-3 shrink-0" />
            <span>{UI_LABELS.mcpTab[locale]}</span>
          </ToggleGroupItem>
          <ToggleGroupItem
            value="ai"
            className="h-auto gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-xs"
          >
            <Sparkles className="h-3 w-3 shrink-0" />
            <span>{UI_LABELS.aiTab[locale]}</span>
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="mt-3 overflow-x-auto">
        <svg
          viewBox="0 0 720 195"
          className="h-auto w-full min-w-[580px]"
          role="img"
          aria-label={UI_LABELS.headerTitle[locale]}
        >
          <defs>
            <marker
              id={arrowMarkerId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="hsl(var(--chart-1))" />
            </marker>
          </defs>

          {/* Top architectural lane banner */}
          <rect
            x="16"
            y="10"
            width="688"
            height="28"
            rx="6"
            fill="hsl(var(--muted))"
            stroke="hsl(var(--border))"
            strokeWidth="1"
          />
          <text
            x="360"
            y="28"
            textAnchor="middle"
            fontFamily="monospace"
            fontSize="10"
            fontWeight="700"
            fill="hsl(var(--muted-foreground))"
          >
            {mode === 'mcp' ? UI_LABELS.mcpBanner[locale] : UI_LABELS.aiBanner[locale]}
          </text>

          {/* Directed Edges */}
          {edges.map((edge) => {
            const midX = (edge.fromX + edge.toX) / 2
            return (
              <g key={`${mode}-${edge.fromX}`}>
                <line
                  x1={edge.fromX}
                  y1={120}
                  x2={edge.toX}
                  y2={120}
                  stroke="hsl(var(--chart-1))"
                  strokeWidth="2"
                  markerEnd={`url(#${arrowMarkerId})`}
                />
                <text
                  x={midX}
                  y={108}
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="9"
                  fontWeight="600"
                  fill="hsl(var(--muted-foreground))"
                >
                  {edge.label}
                </text>
              </g>
            )
          })}

          {/* Interactive Nodes */}
          {nodes.map((node, idx) => {
            const isSelected = idx === selectedIndex
            return (
              // biome-ignore lint/a11y/useSemanticElements: SVG interactive group node inside architecture diagram
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                role="button"
                tabIndex={0}
                aria-label={`${node.label} — ${node.sub[locale]}`}
                aria-pressed={isSelected}
                onClick={() => setSelectedIndex(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setSelectedIndex(idx)
                  }
                }}
                className="cursor-pointer outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <rect
                  x={-69}
                  y={-38}
                  width={138}
                  height={76}
                  rx={10}
                  fill={isSelected ? 'hsl(var(--primary))' : 'hsl(var(--muted))'}
                  stroke={isSelected ? 'hsl(var(--chart-1))' : 'hsl(var(--border))'}
                  strokeWidth={isSelected ? 2.5 : 1.5}
                />
                <text
                  x={0}
                  y={-18}
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="9"
                  fontWeight="700"
                  fill={isSelected ? 'hsl(var(--primary-foreground))' : 'hsl(var(--chart-1))'}
                >
                  {`STEP ${node.step}`}
                </text>
                <text
                  x={0}
                  y={0}
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="10.5"
                  fontWeight="700"
                  fill={isSelected ? 'hsl(var(--primary-foreground))' : 'hsl(var(--foreground))'}
                >
                  {node.label}
                </text>
                <text
                  x={0}
                  y={18}
                  textAnchor="middle"
                  fontFamily="monospace"
                  fontSize="8.5"
                  fill={isSelected ? 'hsl(var(--primary-foreground))' : 'hsl(var(--muted-foreground))'}
                >
                  {node.sub[locale]}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {/* Selected Node Inspector */}
      <div className="mt-2 rounded-lg border border-border/80 bg-muted/40 p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono font-semibold text-foreground">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-success" />
            <span>
              {activeNode.step}. {activeNode.label} — {activeNode.sub[locale]}
            </span>
          </div>
          <Badge variant={mode === 'mcp' ? 'success' : 'secondary'} className="font-mono text-[10px]">
            {activeNode.badge}
          </Badge>
        </div>
        <p className="mt-1.5 leading-relaxed text-muted-foreground">{activeNode.description[locale]}</p>
      </div>
    </div>
  )
}
