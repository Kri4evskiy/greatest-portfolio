'use client'

import type { TechRadarItem } from '@repo/shared-schemas'
import {
  type ColumnDef,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { ScrollRevealTableRow } from '@/shared/ui/scroll-reveal'

/**
 * Tree-shaken TanStack Table v9 feature set for the desktop Tech Radar table:
 * registers only `rowSortingFeature` + explicit `sortFn_*` comparators (no unused filtering/pinning/grouping code).
 */
export const techRadarTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
  },
})

export type TechRadarTableFeatures = typeof techRadarTableFeatures
export type TechRadarColumnDef = ColumnDef<TechRadarTableFeatures, TechRadarItem>

const COLUMN_CELL_CLASS: Record<string, string> = {
  adrNumber: 'w-px whitespace-nowrap pl-0 pr-3',
  name: 'w-full min-w-0 px-3',
  category: 'w-px whitespace-nowrap px-3',
  level: 'w-px whitespace-nowrap px-3',
  scope: 'w-px whitespace-nowrap px-3',
  actions: 'w-px whitespace-nowrap pl-3 pr-0 text-right',
}

interface DesktopTechRadarDataTableProps {
  data: readonly TechRadarItem[]
  columns: TechRadarColumnDef[]
  emptyResultLabel: string
}

/**
 * Isolated TanStack Table v9 boundary:
 * `useTable` returns a stable table object backed by TanStack Store atoms.
 * Isolating it here with `'use no memo'` allows the parent `TechRadarTable`
 * (filters, mobile card stack, and ADR dialog) to be fully compiled by React Compiler.
 */
export function DesktopTechRadarDataTable({ data, columns, emptyResultLabel }: DesktopTechRadarDataTableProps) {
  'use no memo'

  const table = useTable({
    features: techRadarTableFeatures,
    data,
    columns,
    initialState: {
      sorting: [{ id: 'adrNumber', desc: false }],
    },
  })

  return (
    <div className="hidden overflow-x-auto overflow-y-hidden border-y border-border/60 md:block">
      <table className="w-full border-separate border-spacing-0 text-left text-sm">
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <th
                  key={header.id}
                  className={`${COLUMN_CELL_CLASS[header.column.id] ?? 'px-3'} border-b border-border/70 bg-surface-subtle/40 py-2.5 font-mono text-[11px] font-medium uppercase tracking-widest text-muted-foreground`}
                >
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.length > 0 ? (
            table.getRowModel().rows.map((row) => (
              <ScrollRevealTableRow key={row.original.id} className="group" rootMargin="0px 0px -6% 0px">
                {row.getAllCells().map((cell) => (
                  <td
                    key={cell.id}
                    className={`${COLUMN_CELL_CLASS[cell.column.id] ?? 'px-3'} border-b border-border/60 py-3 align-middle transition-colors group-last:border-b-0 group-hover:bg-surface-subtle/60`}
                  >
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </ScrollRevealTableRow>
            ))
          ) : (
            <tr>
              <td colSpan={columns.length} className="py-8 text-center text-sm text-muted-foreground">
                {emptyResultLabel}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
