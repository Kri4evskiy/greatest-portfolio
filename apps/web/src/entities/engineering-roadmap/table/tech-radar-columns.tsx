'use client'

import type { TechRadarItem } from '@repo/shared-schemas'
import { Button } from '@repo/ui'
import { ArrowUpDown, ArrowUpRight } from 'lucide-react'
import type { TechRadarColumnDef } from './tech-radar-data-table'

export interface TechRadarColumnLabels {
  colTech: string
  colDomain: string
  colStatus: string
  colScope: string
  inspectBtn: string
}

interface CreateTechRadarColumnsParams {
  labels: TechRadarColumnLabels
  onInspectAdr: (item: TechRadarItem) => void
}

export function createTechRadarColumns({ labels, onInspectAdr }: CreateTechRadarColumnsParams): TechRadarColumnDef[] {
  return [
    {
      accessorKey: 'adrNumber',
      header: ({ column }) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          className="h-auto gap-1 px-0 py-0.5 font-mono text-[11px] font-medium uppercase tracking-widest text-muted-foreground hover:bg-transparent hover:text-foreground"
        >
          <span>ADR #</span>
          <ArrowUpDown className="h-3 w-3" />
        </Button>
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium text-brand-accent">
          #{String(row.original.adrNumber).padStart(2, '0')}
        </span>
      ),
    },
    {
      accessorKey: 'name',
      header: labels.colTech,
      cell: ({ row }) => (
        <Button
          type="button"
          variant="ghost"
          size="inline"
          onClick={() => onInspectAdr(row.original)}
          className="h-auto w-full min-w-0 flex-col items-start gap-0.5 whitespace-normal text-left hover:bg-transparent focus-visible:ring-brand-accent/40"
        >
          <span className="text-sm font-medium text-foreground transition-colors group-hover:text-brand-accent">
            {row.original.name}
          </span>
          <span title={row.original.summary} className="line-clamp-1 text-xs font-normal text-muted-foreground">
            {row.original.summary}
          </span>
        </Button>
      ),
    },
    {
      accessorKey: 'category',
      header: labels.colDomain,
      cell: ({ row }) => (
        <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">{row.original.category}</span>
      ),
    },
    {
      accessorKey: 'level',
      header: labels.colStatus,
      cell: ({ row }) => {
        const level = row.original.level
        const dotClass = level === 'Core' ? 'bg-success' : level === 'Production' ? 'bg-brand-accent' : 'bg-warning'
        return (
          <span className="inline-flex items-center gap-1.5 font-mono text-xs whitespace-nowrap text-foreground/85">
            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
            <span>{level}</span>
          </span>
        )
      },
    },
    {
      accessorKey: 'scope',
      header: ({ column }) => (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          className="h-auto gap-1 px-0 py-0.5 font-mono text-[11px] font-medium uppercase tracking-widest text-muted-foreground hover:bg-transparent hover:text-foreground"
        >
          <span>{labels.colScope}</span>
          <ArrowUpDown className="h-3 w-3" />
        </Button>
      ),
      cell: ({ row }) => (
        <span className="font-mono text-xs font-medium whitespace-nowrap text-muted-foreground">
          {row.original.scope}
        </span>
      ),
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">ADR</span>,
      cell: ({ row }) => (
        <div className="text-right">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onInspectAdr(row.original)}
            className="h-7 gap-1.5 border-border/70 bg-background/60 px-2.5 font-mono text-[11px] text-muted-foreground transition-colors group-hover:border-brand-accent/45 group-hover:bg-background group-hover:text-brand-accent"
          >
            <span>{labels.inspectBtn}</span>
            <ArrowUpRight className="h-3 w-3 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Button>
        </div>
      ),
    },
  ]
}
