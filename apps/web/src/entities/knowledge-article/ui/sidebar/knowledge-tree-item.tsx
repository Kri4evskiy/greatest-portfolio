'use client'

import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@repo/ui'
import { ChevronRight, Folder, FolderOpen, Layers, Sparkles } from 'lucide-react'
import type { ReactElement } from 'react'
import type { KnowledgeTreeFolderNode, KnowledgeTreeNode } from '@/entities/knowledge-content'
import { Link } from '@/shared/i18n/navigation'
import { buildKnowledgeBasePath, normalizeRoutePathname } from '@/shared/routes/app-routes'
import { useIsKbFolderExpanded, useUIActions } from '@/shared/store/use-ui-store'

interface OptionalTooltipProps {
  disabled: boolean
  content: string
  children: ReactElement
}

function OptionalTooltip({ disabled, content, children }: OptionalTooltipProps) {
  if (disabled) return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" align="center" sideOffset={8}>
        {content}
      </TooltipContent>
    </Tooltip>
  )
}

interface KnowledgeTreeItemProps {
  node: KnowledgeTreeNode
  depth: number
  pathname: string
  closeOnSelect: boolean
  onSelectLeaf: () => void
}

export function KnowledgeTreeItem({ node, depth, pathname, closeOnSelect, onSelectLeaf }: KnowledgeTreeItemProps) {
  // Level 3 (or deepest leaf): Article inside a Subtopic — zero Zustand subscriptions needed
  if (node.type === 'article') {
    const href = buildKnowledgeBasePath(node.article.routePath)
    const isActive = normalizeRoutePathname(pathname) === normalizeRoutePathname(href)

    return (
      <OptionalTooltip disabled={closeOnSelect} content={node.article.title}>
        <Link
          href={href}
          prefetch={false}
          aria-current={isActive ? 'page' : undefined}
          onClick={(event) => {
            const isModifiedClick =
              event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0
            if (isActive && !isModifiedClick) {
              event.preventDefault()
            }
            if (closeOnSelect) onSelectLeaf()
          }}
          className={`group flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
            isActive
              ? 'cursor-default bg-brand-accent/10 font-medium text-brand-accent'
              : 'text-muted-foreground hover:bg-background/60 hover:text-foreground'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full transition-colors ${
              isActive ? 'bg-brand-accent' : 'bg-border group-hover:bg-brand-accent/60'
            }`}
          />
          <span className="truncate">{node.article.sidebarLabel}</span>
        </Link>
      </OptionalTooltip>
    )
  }

  return (
    <KnowledgeFolderTreeItem
      node={node}
      depth={depth}
      pathname={pathname}
      closeOnSelect={closeOnSelect}
      onSelectLeaf={onSelectLeaf}
    />
  )
}

interface KnowledgeFolderTreeItemProps {
  node: KnowledgeTreeFolderNode
  depth: number
  pathname: string
  closeOnSelect: boolean
  onSelectLeaf: () => void
}

function KnowledgeFolderTreeItem({ node, depth, pathname, closeOnSelect, onSelectLeaf }: KnowledgeFolderTreeItemProps) {
  // Atomic boolean subscription: only this folder re-renders when its own expanded state changes
  const isExpanded = useIsKbFolderExpanded(node.pathKey)
  const { toggleKbFolder: toggleFolder } = useUIActions()

  // Level 1 (Root Topic, e.g. React) or Level 2+ (Subtopic, e.g. React Compiler)
  const folderHref = buildKnowledgeBasePath(node.pathKey)
  const normalizedPathname = normalizeRoutePathname(pathname)
  const normalizedFolderHref = normalizeRoutePathname(folderHref)
  const isExactFolderActive = normalizedPathname === normalizedFolderHref
  const isInsideBranch = isExactFolderActive || normalizedPathname.startsWith(`${normalizedFolderHref}/`)
  const isThisProjectRoot = depth === 0 && node.segment === 'this-project'

  const levelIcon = isThisProjectRoot ? (
    <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-accent" />
  ) : depth === 0 ? (
    <Layers
      className={`h-3.5 w-3.5 shrink-0 ${
        isInsideBranch ? 'text-brand-accent' : 'text-brand-accent/75 group-hover:text-brand-accent'
      }`}
    />
  ) : isExpanded ? (
    <FolderOpen className="h-3.5 w-3.5 shrink-0 text-brand-accent" />
  ) : (
    <Folder className="h-3.5 w-3.5 shrink-0 text-brand-accent/65 group-hover:text-brand-accent" />
  )

  return (
    <Collapsible open={isExpanded} onOpenChange={() => toggleFolder(node.pathKey)} className="space-y-0.5">
      <div
        className={`group flex items-start justify-between gap-1 rounded-md py-0.5 pr-1.5 transition-colors ${
          isExactFolderActive
            ? 'bg-brand-accent/12 font-semibold text-brand-accent'
            : isInsideBranch
              ? 'bg-background/55 text-foreground'
              : 'text-muted-foreground hover:bg-background/55 hover:text-foreground'
        }`}
      >
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Toggle ${node.label}`}
            className="mt-[1px] h-6 w-6 shrink-0 rounded-sm text-current hover:bg-muted"
          >
            <ChevronRight
              className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`}
            />
          </Button>
        </CollapsibleTrigger>

        <Link
          href={folderHref}
          prefetch={false}
          aria-current={isExactFolderActive ? 'page' : undefined}
          onClick={(event) => {
            const isModifiedClick =
              event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0
            if (isExactFolderActive && !isModifiedClick) {
              event.preventDefault()
            }
            if (!isExpanded || isExactFolderActive) {
              toggleFolder(node.pathKey)
            }
            if (closeOnSelect) onSelectLeaf()
          }}
          className="flex min-w-0 flex-1 items-start gap-1.5 py-1 text-left"
        >
          <span className="mt-0.5 shrink-0">{levelIcon}</span>
          <span
            className={`min-w-0 flex-1 wrap-break-word leading-snug ${
              depth === 0 ? 'text-[13px] font-semibold tracking-tight text-foreground' : 'text-xs font-medium'
            }`}
          >
            {node.label}
          </span>
        </Link>

        <span className="mt-1 shrink-0 rounded-sm bg-background/70 px-1.5 py-0.5 font-mono text-[10px] leading-none tabular-nums text-muted-foreground">
          {node.articleCount}
        </span>
      </div>

      <CollapsibleContent>
        <div className="ml-[11px] space-y-0.5 border-l border-border/70 pl-2.5 pt-0.5">
          {node.children.map((child) => (
            <KnowledgeTreeItem
              key={child.pathKey}
              node={child}
              depth={depth + 1}
              pathname={pathname}
              closeOnSelect={closeOnSelect}
              onSelectLeaf={onSelectLeaf}
            />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
