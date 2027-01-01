'use client'

import type { SupportedLocale, SystemEventLogItem } from '@repo/shared-schemas'
import { Badge } from '@repo/ui'
import { formatSystemTimestamp, getTelemetryEventBadgeVariant } from '../../lib/system-status-helpers'
import type { ObservabilityColumnDef } from './observability-data-table'

export interface LiveEventLogColumnLabels {
  eventType: string
  eventMessage: string
  eventContext: string
  eventTime: string
}

interface CreateLiveEventLogColumnsParams {
  locale: SupportedLocale
  liveIds: ReadonlySet<string>
  labels: LiveEventLogColumnLabels
}

export function createLiveEventLogColumns({
  locale,
  liveIds,
  labels,
}: CreateLiveEventLogColumnsParams): ObservabilityColumnDef<SystemEventLogItem>[] {
  return [
    {
      accessorKey: 'type',
      header: () => labels.eventType,
      meta: {
        headerClassName: 'w-px whitespace-nowrap px-3 py-2.5 font-medium',
        cellClassName:
          'col-start-1 row-start-1 block md:table-cell md:w-px md:whitespace-nowrap md:px-3 md:py-0.5 md:align-middle',
      },
      cell: ({ row }) => {
        const item = row.original
        const isLiveHighlight = liveIds.has(item.id)
        return (
          <div className="inline-flex flex-nowrap items-center gap-2 whitespace-nowrap">
            <Badge variant={getTelemetryEventBadgeVariant(item.type)} size="sm" className="font-mono text-[10px]">
              {item.type}
            </Badge>
            {isLiveHighlight ? (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium text-success">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success" />
                <span>LIVE</span>
              </span>
            ) : null}
          </div>
        )
      },
    },
    {
      accessorKey: 'message',
      header: () => labels.eventMessage,
      meta: {
        headerClassName: 'w-full px-3 py-2.5 font-medium',
        cellClassName:
          'col-span-2 row-start-2 block min-w-0 font-mono text-xs leading-snug text-foreground md:table-cell md:w-full md:px-3 md:py-0.5 md:align-middle',
      },
      cell: ({ row }) => <span className="break-words">{row.original.message}</span>,
    },
    {
      id: 'context',
      header: () => labels.eventContext,
      meta: {
        headerClassName: 'px-3 py-2.5 font-medium md:w-[220px]',
        cellClassName:
          'col-span-2 row-start-3 block min-w-0 font-mono text-[11px] text-muted-foreground md:table-cell md:w-[220px] md:max-w-[220px] md:px-3 md:py-0.5 md:align-middle',
      },
      cell: ({ row }) => {
        const item = row.original
        if (item.slug) {
          return (
            <span title={`/${item.slug}`} className="block truncate">
              /{item.slug.replaceAll('--', '/')}
            </span>
          )
        }
        if (item.actorRole) return <span className="block truncate">{item.actorRole}</span>
        return <span>—</span>
      },
    },
    {
      accessorKey: 'createdAt',
      header: () => labels.eventTime,
      meta: {
        headerClassName: 'w-px whitespace-nowrap px-3 py-2.5 text-right font-medium',
        cellClassName:
          'col-start-2 row-start-1 block whitespace-nowrap text-right font-mono text-[11px] tabular-nums text-muted-foreground md:table-cell md:w-px md:px-3 md:py-0.5 md:align-middle',
      },
      cell: ({ row }) => formatSystemTimestamp(row.original.createdAt, locale),
    },
  ]
}
