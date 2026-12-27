'use client'

import type { ReactNode } from 'react'
import { Link } from '@/shared/i18n/navigation'
import { isSafeRelativeRoute } from '../lib/ai-chat-helpers'

const INLINE_TOKEN_REGEX = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g
const NESTED_CODE_REGEX = /(`[^`]+`)/g
const HEADING_LINE_REGEX = /^#{1,3}\s+(.*)$/
const BULLET_LINE_REGEX = /^[-*]\s+(.*)$/
const ORDERED_LINE_REGEX = /^\d+[.)]\s+(.*)$/

function renderBoldChildren(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = []
  let lastIndex = 0
  let codeIdx = 0

  for (const match of text.matchAll(NESTED_CODE_REGEX)) {
    const raw = match[0]
    const matchIndex = match.index ?? 0
    if (matchIndex > lastIndex) {
      parts.push(text.slice(lastIndex, matchIndex))
    }
    if (raw.length > 2) {
      parts.push(
        <code
          key={`${keyPrefix}-code-${codeIdx}`}
          className="rounded border border-border/50 bg-surface-subtle px-1 py-0.5 font-mono text-[11px] font-medium text-foreground"
        >
          {raw.slice(1, -1)}
        </code>,
      )
      codeIdx += 1
    } else {
      parts.push(raw)
    }
    lastIndex = matchIndex + raw.length
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return parts
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let lastIndex = 0
  let tokenIdx = 0

  for (const match of text.matchAll(INLINE_TOKEN_REGEX)) {
    const raw = match[0]
    const matchIndex = match.index ?? 0

    if (matchIndex > lastIndex) {
      nodes.push(text.slice(lastIndex, matchIndex))
    }

    const tokenKey = `${keyPrefix}-${tokenIdx}`
    tokenIdx += 1

    if (raw.startsWith('**') && raw.endsWith('**') && raw.length > 4) {
      nodes.push(
        <strong key={tokenKey} className="font-semibold text-foreground">
          {renderBoldChildren(raw.slice(2, -2), tokenKey)}
        </strong>,
      )
    } else if (raw.startsWith('`') && raw.endsWith('`') && raw.length > 2) {
      nodes.push(
        <code
          key={tokenKey}
          className="rounded bg-surface-subtle px-1 py-0.5 font-mono text-[11px] text-foreground border border-border/50"
        >
          {raw.slice(1, -1)}
        </code>,
      )
    } else if (raw.startsWith('[')) {
      const separatorIdx = raw.indexOf('](')
      const label = separatorIdx > 1 ? raw.slice(1, separatorIdx) : ''
      const href = separatorIdx > 1 ? raw.slice(separatorIdx + 2, -1).trim() : ''

      if (label && isSafeRelativeRoute(href)) {
        nodes.push(
          <Link
            key={tokenKey}
            href={href}
            className="font-medium text-brand-accent underline underline-offset-2 hover:opacity-85"
          >
            {label}
          </Link>,
        )
      } else {
        // Strictly render external, javascript:, data:, or malformed links as inert plain text.
        nodes.push(label || raw)
      }
    } else {
      nodes.push(raw)
    }

    lastIndex = matchIndex + raw.length
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes
}

/**
 * XSS-safe declarative markdown renderer (OWASP LLM05 — zero `dangerouslySetInnerHTML`).
 * Supports strictly plain text, `##/###` section headings, `**bold**`, inline `` `code` ``,
 * bullet/numbered lists, and internal relative routes matching `^\/[a-z0-9/_-]*$`.
 */
export function AiSafeMarkdown({ content }: { content: string }) {
  const lines = content.split(/\r?\n/)
  const blocks: ReactNode[] = []
  let listType: 'ul' | 'ol' | null = null
  let listItems: string[] = []
  let blockIndex = 0

  const flushList = () => {
    if (listItems.length === 0 || !listType) {
      return
    }
    const currentType = listType
    const currentItems = listItems
    listType = null
    listItems = []
    const listKey = `list-${blockIndex}`
    blockIndex += 1
    if (currentType === 'ol') {
      blocks.push(
        <ol key={listKey} className="my-1.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-foreground/90">
          {currentItems.map((itemText, idx) => (
            <li key={`${listKey}-item-${idx.toString()}`}>{renderInline(itemText, `${listKey}-${idx.toString()}`)}</li>
          ))}
        </ol>,
      )
      return
    }
    blocks.push(
      <ul key={listKey} className="my-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-foreground/90">
        {currentItems.map((itemText, idx) => (
          <li key={`${listKey}-item-${idx.toString()}`}>{renderInline(itemText, `${listKey}-${idx.toString()}`)}</li>
        ))}
      </ul>,
    )
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      flushList()
      continue
    }

    const bulletMatch = BULLET_LINE_REGEX.exec(trimmed)
    if (bulletMatch?.[1]) {
      if (listType && listType !== 'ul') {
        flushList()
      }
      listType = 'ul'
      listItems.push(bulletMatch[1])
      continue
    }

    const orderedMatch = ORDERED_LINE_REGEX.exec(trimmed)
    if (orderedMatch?.[1]) {
      if (listType && listType !== 'ol') {
        flushList()
      }
      listType = 'ol'
      listItems.push(orderedMatch[1])
      continue
    }

    flushList()
    const headingMatch = HEADING_LINE_REGEX.exec(trimmed)
    if (headingMatch?.[1]) {
      const headingKey = `h-${blockIndex}`
      blockIndex += 1
      blocks.push(
        <p key={headingKey} className="pt-1 text-xs font-semibold tracking-tight text-foreground">
          {renderInline(headingMatch[1], headingKey)}
        </p>,
      )
      continue
    }

    const paraKey = `p-${blockIndex}`
    blockIndex += 1
    blocks.push(
      <p key={paraKey} className="text-xs leading-relaxed text-foreground/90">
        {renderInline(trimmed, paraKey)}
      </p>,
    )
  }

  flushList()

  return <div className="space-y-1.5 break-words">{blocks}</div>
}
