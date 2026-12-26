'use client'

import { AI_CHAT_LIMITS } from '@repo/shared-schemas'
import { Button, Textarea } from '@repo/ui'
import { SendHorizontal, Square } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { KeyboardEvent, RefObject } from 'react'
import { AiTurnstileBridge, type AiTurnstileBridgeHandle } from './ai-turnstile-bridge'

interface AiChatComposerProps {
  draft: string
  maxInputChars: number
  isOverLimit: boolean
  isStreaming: boolean
  isVerifyingTurnstile: boolean
  shouldMountTurnstile: boolean
  turnstileSiteKey: string | undefined
  turnstileRef: RefObject<AiTurnstileBridgeHandle | null>
  onDraftChange: (value: string) => void
  onSubmit: () => void
  onStop: () => void
}

export function AiChatComposer({
  draft,
  maxInputChars,
  isOverLimit,
  isStreaming,
  isVerifyingTurnstile,
  shouldMountTurnstile,
  turnstileSiteKey,
  turnstileRef,
  onDraftChange,
  onSubmit,
  onStop,
}: AiChatComposerProps) {
  const t = useTranslations('AiAssistant')

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      onSubmit()
    }
  }

  return (
    <div className="space-y-2 border-t border-border/70 bg-card px-4 pt-3 pb-3">
      {shouldMountTurnstile && turnstileSiteKey ? (
        <AiTurnstileBridge ref={turnstileRef} siteKey={turnstileSiteKey} />
      ) : null}

      <div className="flex items-end gap-2">
        <Textarea
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('sheet.inputPlaceholder')}
          aria-label={t('sheet.inputAria')}
          aria-invalid={isOverLimit || undefined}
          data-ph-no-capture="true"
          data-testid="ai-chat-input"
          rows={2}
          disabled={isStreaming || isVerifyingTurnstile}
          className="min-h-[54px] max-h-[120px] resize-none"
        />

        {isStreaming ? (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label={t('sheet.stopAria')}
            data-testid="ai-stop-button"
            onClick={onStop}
            className="shrink-0"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            type="button"
            variant="accent"
            size="icon"
            aria-label={t('sheet.sendAria')}
            data-testid="ai-send-button"
            disabled={draft.trim().length < AI_CHAT_LIMITS.minMessageLength || isOverLimit || isVerifyingTurnstile}
            onClick={onSubmit}
            className="shrink-0"
          >
            <SendHorizontal className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
        <span className="truncate">{isVerifyingTurnstile ? t('turnstile.verifying') : t('sheet.privacyHint')}</span>
        <span
          data-testid="ai-char-counter"
          className={`shrink-0 font-mono ${isOverLimit ? 'font-semibold text-destructive' : ''}`}
        >
          {t('sheet.charCounter', { count: draft.length, max: maxInputChars })}
        </span>
      </div>
    </div>
  )
}
