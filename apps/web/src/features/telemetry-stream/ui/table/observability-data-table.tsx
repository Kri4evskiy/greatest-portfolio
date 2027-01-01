'use client'

import { type ColumnDef, metaHelper, type RowData, tableFeatures, useTable } from '@tanstack/react-table'

export interface ObservabilityColumnMeta {
  headerClassName?: string
  cellClassName?: string
}

/**
 * Tree-shaken TanStack Table v9 feature set for server-paginated observability tables:
 * registers zero client-side sorting/filtering/pagination bundles and scopes
 * `ColumnMeta` typing strictly to this table via `metaHelper`.
 */
export const observabilityTableFeatures = tableFeatures({
  columnMeta: metaHelper<ObservabilityColumnMeta>(),
})

export type ObservabilityTableFeatures = typeof observabilityTableFeatures
export type ObservabilityColumnDef<TData extends RowData> = ColumnDef<ObservabilityTableFeatures, TData>

interface ObservabilityDataTableProps<TData extends RowData> {
  data: readonly TData[]
  columns: ObservabilityColumnDef<TData>[]
  emptyState: string
  getRowId?: (row: TData) => string
  getRowClassName?: (row: TData) => string
  minTableWidthClass?: string
  responsiveStack?: boolean
  mobileRowClassName?: string
  isDimmed?: boolean
  tableTestId?: string
}

/**
 * Isolated TanStack Table v9 boundary:
 * `useTable` returns a stable table object backed by TanStack Store atoms.
 * Isolating it here with `'use no memo'` keeps parent dashboard cards fully
 * compiled by React Compiler while ensuring `table.getRowModel()` always reads fresh rows.
 */
export function ObservabilityDataTable<TData extends RowData>({
  data,
  columns,
  emptyState,
  getRowId,
  getRowClassName,
  minTableWidthClass = '',
  responsiveStack = false,
  mobileRowClassName,
  isDimmed = false,
  tableTestId,
}: ObservabilityDataTableProps<TData>) {
  'use no memo'

  const table = useTable({
    features: observabilityTableFeatures,
    data,
    columns,
    ...(getRowId ? { getRowId } : {}),
  })

  return (
    <div
      className={`overflow-x-auto border-y border-border/60 transition-opacity ${isDimmed ? 'opacity-70' : 'opacity-100'}`}
    >
      <table
        data-testid={tableTestId}
        className={`${responsiveStack ? 'block md:table ' : ''}w-full ${minTableWidthClass} border-collapse text-left text-xs`.trim()}
      >
        <thead className={responsiveStack ? 'hidden md:table-header-group' : undefined}>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr
              key={headerGroup.id}
              className="border-b border-border/70 bg-surface-subtle/40 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground"
            >
              {headerGroup.headers.map((header) => {
                const headerClassName = header.column.columnDef.meta?.headerClassName
                return (
                  <th key={header.id} className={headerClassName ?? 'px-3 py-2.5 font-medium'}>
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </th>
                )
              })}
            </tr>
          ))}
        </thead>
        <tbody
          className={
            responsiveStack ? 'block divide-y divide-border/60 md:table-row-group' : 'divide-y divide-border/60'
          }
        >
          {table.getRowModel().rows.length > 0 ? (
            table.getRowModel().rows.map((row) => {
              const stackClass = responsiveStack
                ? (mobileRowClassName ?? 'flex flex-col gap-1.5 px-3 py-3 md:table-row md:px-0 md:py-0')
                : ''
              const toneClass = getRowClassName
                ? getRowClassName(row.original)
                : 'bg-background transition-colors hover:bg-surface-subtle/50'

              return (
                <tr key={row.id} className={`${stackClass} ${toneClass}`.trim()}>
                  {row.getAllCells().map((cell) => {
                    const cellClassName = cell.column.columnDef.meta?.cellClassName
                    const defaultCellClass = responsiveStack
                      ? 'block md:table-cell md:px-3 md:py-2.5 md:align-middle'
                      : 'px-3 py-2.5 align-middle'
                    return (
                      <td key={cell.id} className={cellClassName ?? defaultCellClass}>
                        <table.FlexRender cell={cell} />
                      </td>
                    )
                  })}
                </tr>
              )
            })
          ) : (
            <tr className={responsiveStack ? 'block md:table-row' : undefined}>
              <td
                colSpan={columns.length}
                className={
                  responsiveStack
                    ? 'block px-4 py-8 text-center text-xs text-muted-foreground md:table-cell'
                    : 'px-4 py-8 text-center text-xs text-muted-foreground'
                }
              >
                {emptyState}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
