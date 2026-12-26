'use client'

import { AI_RESPONSE_SOURCE, type AiResponseSource } from '@repo/shared-schemas'
import { Badge, Button } from '@repo/ui'
import { ArrowUpRight, Check, Copy } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { Link } from '@/shared/i18n/navigation'
import { isSafeRelativeRoute } from '../lib/ai-chat-helpers'
import type { StoredAiMessage } from '../lib/ai-chat-session-storage'
import { AiSafeMarkdown } from './ai-safe-markdown'

const COPY_FEEDBACK_RESET_MS = 1_800

const SOURCE_BADGE_CONFIG: Record<
  AiResponseSource,
  {
    labelKey: 'sources.curated' | 'sources.cache' | 'sources.live' | 'sources.localFallback'
    variant: 'success' | 'info' | 'secondary' | 'warning'
  }
> = {
  [AI_RESPONSE_SOURCE.curated]: { labelKey: 'sources.curated', variant: 'success' },
  [AI_RESPONSE_SOURCE.cache]: { labelKey: 'sources.cache', variant: 'info' },
  [AI_RESPONSE_SOURCE.live]: { labelKey: 'sources.live', variant: 'secondary' },
  [AI_RESPONSE_SOURCE['local-fallback']]: { labelKey: 'sources.localFallback', variant: 'warning' },
}

interface AiMessageListProps {
  messages: readonly StoredAiMessage[]
  isStreaming: boolean
}

export function AiMessageList({ messages, isStreaming }: AiMessageListProps) {
  const t = useTranslations('AiAssistant')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const handleCopy = async (messageId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content)
      setCopiedId(messageId)
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId((current) => (current === messageId ? null : current))
        copyTimerRef.current = null
      }, COPY_FEEDBACK_RESET_MS)
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  }

  return (
    <div role="log" aria-live="polite" className="space-y-4">
      {messages.map((message, index) => {
        const isUser = message.role === 'user'
        const isLastAssistantStreaming = isStreaming && !isUser && index === messages.length - 1
        const badge = !isUser && message.source ? SOURCE_BADGE_CONFIG[message.source] : null
        const safeCitations = (message.citations ?? []).filter(isSafeRelativeRoute)

        return (
          <div
            key={message.id}
            className={isUser ? 'flex flex-col items-end gap-1' : 'flex flex-col items-start gap-1.5'}
          >
            <div className="flex w-full items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {isUser ? t('sheet.userRoleLabel') : t('sheet.assistantRoleLabel')}
                </span>
                {badge ? (
                  <Badge variant={badge.variant} size="sm" className="font-mono text-[9px]">
                    {t(badge.labelKey)}
                  </Badge>
                ) : null}
                {message.degraded ? (
                  <Badge variant="warning" size="sm" className="font-mono text-[9px]">
                    {t('providers.degradedBadge')}
                  </Badge>
                ) : null}
              </div>

              {!isUser && message.content.length > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={copiedId === message.id ? t('sheet.copiedLabel') : t('sheet.copyAria')}
                  onClick={() => void handleCopy(message.id, message.content)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  {copiedId === message.id ? (
                    <Check className="h-3 w-3 text-success" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3" aria-hidden="true" />
                  )}
                </Button>
              ) : null}
            </div>

            {isUser ? (
              <div className="max-w-[90%] whitespace-pre-wrap break-words rounded-xl border border-border/60 bg-surface-subtle px-3 py-2 text-xs leading-relaxed text-foreground">
                {message.content}
              </div>
            ) : (
              <div className="w-full space-y-2 border-l-2 border-border/70 pl-3">
                {message.content.length > 0 ? (
                  <AiSafeMarkdown content={message.content} />
                ) : isLastAssistantStreaming ? (
                  <p className="font-mono text-[11px] text-muted-foreground">{t('sheet.streamingStatus')}</p>
                ) : null}

                {safeCitations.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="font-mono text-[10px] text-muted-foreground">{t('citations.label')}:</span>
                    {safeCitations.map((route) => (
                      <Link
                        key={route}
                        href={route}
                        className="inline-flex items-center gap-0.5 font-mono text-[10px] text-brand-accent underline-offset-2 hover:underline"
                      >
                        <span>{route}</span>
                        <ArrowUpRight className="h-2.5 w-2.5" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
