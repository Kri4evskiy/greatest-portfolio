'use client'

import {
  type SupportedLocale,
  type TelemetryEvent,
  type TelemetryEventType,
  TelemetryEventTypeEnum,
} from '@repo/shared-schemas'
import {
  Badge,
  Button,
  EditorialSectionHeader,
  Skeleton,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@repo/ui'
import { ArrowDownCircle, ChevronDown, ChevronUp, RefreshCw } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'
import { mergeLiveEventsWithPages, truncateUuid } from '../lib/system-status-helpers'
import { usePaginatedTelemetryEvents } from '../queries/use-system-observability'
import { createLiveEventLogColumns } from './table/live-event-log-columns'
import { ObservabilityDataTable } from './table/observability-data-table'

type EventFilterValue = 'ALL' | TelemetryEventType

interface LiveEventLogCardProps {
  locale: SupportedLocale
  sseConnected: boolean
  recentLiveEvents: readonly TelemetryEvent[]
}

const DEFAULT_VISIBLE_EVENTS = 5
const EVENT_TYPE_OPTIONS: readonly EventFilterValue[] = ['ALL', ...TelemetryEventTypeEnum.options]

const EVENT_FILTER_ACTIVE_CLASSES: Record<EventFilterValue, string> = {
  ALL: 'data-[state=on]:border-brand-accent/60 data-[state=on]:bg-brand-accent/10 data-[state=on]:text-brand-accent',
  USER_AUTHENTICATED: 'data-[state=on]:border-info/50 data-[state=on]:bg-info/15 data-[state=on]:text-info',
  ARTICLE_VIEWED: 'data-[state=on]:border-success/50 data-[state=on]:bg-success/15 data-[state=on]:text-success',
  ARTICLE_HELPFUL: 'data-[state=on]:border-success/50 data-[state=on]:bg-success/15 data-[state=on]:text-success',
  SYSTEM_HEARTBEAT: 'data-[state=on]:border-foreground/40 data-[state=on]:bg-muted data-[state=on]:text-foreground',
}

export function LiveEventLogCard({ locale, sseConnected, recentLiveEvents }: LiveEventLogCardProps) {
  const t = useTranslations('SystemStatusPage')
  const [eventTypeFilter, setEventTypeFilter] = useState<EventFilterValue>('ALL')
  const [isExpanded, setIsExpanded] = useState(false)

  const activeFilter = eventTypeFilter === 'ALL' ? undefined : eventTypeFilter
  const {
    data: eventsData,
    isLoading,
    isError,
    isFetching,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    refetch,
  } = usePaginatedTelemetryEvents({
    limit: 8,
    eventType: activeFilter,
  })

  const fetchedItems = useMemo(() => eventsData?.pages.flatMap((page) => page.items) ?? [], [eventsData])
  const lastPage = eventsData?.pages.at(-1)
  const nextCursor = lastPage?.nextCursor ?? null
  const { items: displayItems, liveIds } = useMemo(
    () => mergeLiveEventsWithPages(recentLiveEvents, fetchedItems, activeFilter),
    [activeFilter, fetchedItems, recentLiveEvents],
  )
  const hasHiddenEvents = displayItems.length > DEFAULT_VISIBLE_EVENTS
  const visibleItems = isExpanded ? displayItems : displayItems.slice(0, DEFAULT_VISIBLE_EVENTS)

  const handleFilterChange = (value: string) => {
    if (!value) return
    setIsExpanded(false)
    if (value === 'ALL') {
      setEventTypeFilter('ALL')
      return
    }
    const parsed = TelemetryEventTypeEnum.safeParse(value)
    if (parsed.success) {
      setEventTypeFilter(parsed.data)
    }
  }

  const columns = useMemo(
    () =>
      createLiveEventLogColumns({
        locale,
        liveIds,
        labels: {
          eventType: t('colEventType'),
          eventMessage: t('colEventMessage'),
          eventContext: t('colEventContext'),
          eventTime: t('colEventTime'),
        },
      }),
    [liveIds, locale, t],
  )

  return (
    <section aria-labelledby="live-event-log-heading" className="space-y-4">
      <EditorialSectionHeader
        headingId="live-event-log-heading"
        indexLabel={t('module2Index')}
        title={t('module2Title')}
        description={t('module2Subtitle')}
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="h-8 shrink-0 gap-1.5 font-mono text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching && !isFetchingNextPage ? 'animate-spin' : ''}`} />
            <span>{t('refreshBtn')}</span>
          </Button>
        }
      />

      {/* Event Stream Control Strip */}
      <div className="flex flex-col gap-2.5 rounded-lg border border-border/60 bg-surface-subtle/40 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 overflow-x-auto pb-0.5 sm:pb-0">
          <ToggleGroup
            type="single"
            value={eventTypeFilter}
            onValueChange={handleFilterChange}
            variant="outline"
            size="xs"
            aria-label={t('eventFilterAria')}
            className="flex-nowrap sm:flex-wrap"
          >
            {EVENT_TYPE_OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option}
                value={option}
                className={`h-7 shrink-0 border-border/70 bg-background/80 px-2.5 font-mono text-[11px] text-muted-foreground hover:bg-background hover:text-foreground ${EVENT_FILTER_ACTIVE_CLASSES[option]}`}
              >
                {option === 'ALL' ? t('filterAllEvents') : option}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${sseConnected ? 'bg-success' : 'bg-warning'}`}
            />
            <span className={sseConnected ? 'font-medium text-foreground' : 'text-warning'}>
              {sseConnected ? 'SSE' : 'STANDBY'}
            </span>
          </span>
          <span aria-hidden="true" className="text-border">
            ·
          </span>
          <span>
            {t('loadedEventsCount', { count: visibleItems.length })}
            {!isExpanded && hasHiddenEvents ? ` / ${displayItems.length}` : ''}
          </span>
        </div>
      </div>

      <div className="min-h-[168px]">
        {isLoading ? (
          <div className="divide-y divide-border/60 border-y border-border/60">
            {Array.from({ length: 4 }, (_, idx) => (
              <div key={`event-skeleton-${String(idx)}`} className="px-3 py-3">
                <Skeleton className="h-5 w-full" />
              </div>
            ))}
          </div>
        ) : isError && displayItems.length === 0 ? (
          <div className="rounded-lg border border-warning/35 bg-warning/10 p-4 text-xs text-muted-foreground">
            {t('eventsFetchError')}
          </div>
        ) : (
          <ObservabilityDataTable
            data={visibleItems}
            columns={columns}
            emptyState={t('eventsEmptyState')}
            responsiveStack
            mobileRowClassName="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1.5 px-3 py-3 md:table-row md:px-0 md:py-0"
            tableTestId="live-events-table"
            getRowId={(row) => row.id}
            getRowClassName={(row) =>
              liveIds.has(row.id)
                ? 'bg-background shadow-[inset_2px_0_0_hsl(var(--success))] transition-colors hover:bg-surface-subtle/50'
                : 'bg-background transition-colors hover:bg-surface-subtle/50'
            }
          />
        )}
      </div>

      {/* Cursor Pagination Footer */}
      <div className="flex flex-col items-stretch justify-between gap-3 pt-1 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
          <span>{t('nextCursorLabel')}:</span>
          {nextCursor ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge variant="secondary" size="sm" className="cursor-help font-mono text-[10px] tabular-nums">
                  {truncateUuid(nextCursor)}
                </Badge>
              </TooltipTrigger>
              <TooltipContent side="top" className="font-mono text-[11px]">
                {nextCursor}
              </TooltipContent>
            </Tooltip>
          ) : (
            <span>{t('cursorEndReached')}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasHiddenEvents ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="h-8 gap-1.5 font-mono text-xs text-muted-foreground hover:text-foreground"
            >
              {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              <span>
                {isExpanded
                  ? t('collapseEventsBtn', { count: DEFAULT_VISIBLE_EVENTS })
                  : t('showAllEventsBtn', { count: displayItems.length })}
              </span>
            </Button>
          ) : null}

          <Button
            variant="outline"
            size="sm"
            disabled={!hasNextPage || isFetchingNextPage}
            onClick={() => {
              setIsExpanded(true)
              void fetchNextPage()
            }}
            className="h-8 gap-1.5 font-mono text-xs"
          >
            <ArrowDownCircle className="h-3.5 w-3.5" />
            <span>
              {isFetchingNextPage
                ? t('loadingOlderEvents')
                : hasNextPage
                  ? t('loadOlderEventsBtn')
                  : t('noOlderEventsBtn')}
            </span>
          </Button>
        </div>
      </div>
    </section>
  )
}
