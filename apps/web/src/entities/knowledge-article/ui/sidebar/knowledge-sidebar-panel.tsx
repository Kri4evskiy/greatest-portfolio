'use client'

import type { SupportedLocale } from '@repo/shared-schemas'
import { Button, Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui'
import { BookOpen, ChevronsDownUp, ChevronsUpDown, Search } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { KnowledgeTreeFolderNode } from '@/entities/knowledge-content'
import { prefetchKnowledgeSearchIndex } from '@/shared/api/search-index-client'
import { Link } from '@/shared/i18n/navigation'
import { APP_ROUTES, isRouteActive, normalizeRoutePathname } from '@/shared/routes/app-routes'
import { KnowledgeTreeItem } from './knowledge-tree-item'

interface KnowledgeSidebarPanelProps {
  locale: SupportedLocale
  pathname: string
  totalArticles: number
  roots: readonly KnowledgeTreeFolderNode[]
  hasAnyExpanded: boolean
  closeOnSelect: boolean
  scrollable?: boolean
  onToggleAll: () => void
  onOpenSearch: () => void
  onSelectLeaf: () => void
}

export function KnowledgeSidebarPanel({
  locale,
  pathname,
  totalArticles,
  roots,
  hasAnyExpanded,
  closeOnSelect,
  scrollable = false,
  onToggleAll,
  onOpenSearch,
  onSelectLeaf,
}: KnowledgeSidebarPanelProps) {
  const t = useTranslations('KnowledgeBase')
  const toggleAllLabel = hasAnyExpanded ? t('collapseAllTree') : t('expandAllTree')
  const isOverviewActive = isRouteActive(normalizeRoutePathname(pathname), APP_ROUTES.knowledgeBase)

  const toggleAllButton = (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      aria-label={toggleAllLabel}
      onClick={onToggleAll}
      className="h-7 w-7 shrink-0 border-border/70 bg-background/70 text-muted-foreground hover:border-brand-accent/40 hover:bg-background hover:text-foreground"
    >
      {hasAnyExpanded ? <ChevronsDownUp className="h-3.5 w-3.5" /> : <ChevronsUpDown className="h-3.5 w-3.5" />}
    </Button>
  )

  return (
    <div
      className={`flex flex-col rounded-xl border border-border/75 bg-surface-subtle/45 ${
        scrollable ? 'max-h-[calc(100dvh-7.5rem)] overflow-hidden' : ''
      }`}
    >
      {/* Pinned Top Controls: Search trigger + Overview + Expand/Collapse */}
      <div className="shrink-0 space-y-2.5 border-b border-border/60 p-3 pb-2.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onMouseEnter={() => prefetchKnowledgeSearchIndex(locale, true)}
          onFocus={() => prefetchKnowledgeSearchIndex(locale, true)}
          onClick={onOpenSearch}
          className="h-auto w-full justify-between gap-2 rounded-lg border-border/80 bg-background px-2.5 py-1.5 text-left text-xs font-normal text-muted-foreground hover:border-brand-accent/50 hover:bg-background hover:text-foreground"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-brand-accent" />
            <span className="truncate">{t('sidebarSearchTrigger')}</span>
          </span>
          <kbd className="shrink-0 rounded-sm border border-border/70 bg-surface-subtle/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ⌘K
          </kbd>
        </Button>

        <div className="flex items-center gap-1">
          <Link
            href={APP_ROUTES.knowledgeBase}
            aria-current={isOverviewActive ? 'page' : undefined}
            onClick={(event) => {
              const isModifiedClick =
                event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0
              if (isOverviewActive && !isModifiedClick) {
                event.preventDefault()
              }
              if (closeOnSelect) onSelectLeaf()
            }}
            className={`flex min-w-0 flex-1 items-center justify-between rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              isOverviewActive
                ? 'border border-brand-accent/35 bg-brand-accent/12 text-foreground'
                : 'border border-transparent text-foreground hover:bg-background/65'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <BookOpen className="h-3.5 w-3.5 shrink-0 text-brand-accent" />
              <span className="truncate">{t('sidebarOverview')}</span>
            </span>
            <span
              className={`ml-2 shrink-0 rounded-sm px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                isOverviewActive ? 'bg-brand-accent/15 text-brand-accent' : 'bg-background/75 text-muted-foreground'
              }`}
            >
              {totalArticles}
            </span>
          </Link>

          {closeOnSelect ? (
            toggleAllButton
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>{toggleAllButton}</TooltipTrigger>
              <TooltipContent side="right">{toggleAllLabel}</TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Scrollable Tree with Reserved Gutter — prevents horizontal layout shift when expanding branches */}
      <nav
        aria-label={t('sidebarNavTitle')}
        className={`space-y-1 p-3 pt-2.5 pr-1 ${
          scrollable ? 'min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-gutter-stable' : ''
        }`}
      >
        {roots.map((rootNode) => (
          <KnowledgeTreeItem
            key={rootNode.pathKey}
            node={rootNode}
            depth={0}
            pathname={pathname}
            closeOnSelect={closeOnSelect}
            onSelectLeaf={onSelectLeaf}
          />
        ))}
      </nav>
    </div>
  )
}
