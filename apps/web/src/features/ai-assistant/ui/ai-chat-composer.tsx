'use client'

import {
  type AiProviderId,
  type AiProviderOption,
  hasMeaningfulAiMessage,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { Button, Textarea } from '@repo/ui'
import { ArrowUp, Square } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { KeyboardEvent, RefObject } from 'react'
import { AiModelSelector } from './ai-model-selector'
import { AiTurnstileBridge, type AiTurnstileBridgeHandle } from './ai-turnstile-bridge'

interface AiChatComposerProps {
  draft: string
  maxInputChars: number
  isOverLimit: boolean
  isStreaming: boolean
  isConfigPending?: boolean | undefined
  isVerifyingTurnstile: boolean
  shouldMountTurnstile: boolean
  turnstileSiteKey: string | undefined
  turnstileRef: RefObject<AiTurnstileBridgeHandle | null>
  providers: readonly AiProviderOption[]
  selectedProvider: AiProviderId
  locale: SupportedLocale
  onSelectProvider: (provider: AiProviderId) => void
  onDraftChange: (value: string) => void
  onSubmit: () => void
  onStop: () => void
}

export function AiChatComposer({
  draft,
  maxInputChars,
  isOverLimit,
  isStreaming,
  isConfigPending = false,
  isVerifyingTurnstile,
  shouldMountTurnstile,
  turnstileSiteKey,
  turnstileRef,
  providers,
  selectedProvider,
  locale,
  onSelectProvider,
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
    <div className="bg-card px-3 pt-2 pb-3">
      {shouldMountTurnstile && turnstileSiteKey ? (
        <AiTurnstileBridge ref={turnstileRef} siteKey={turnstileSiteKey} />
      ) : null}

      <div
        className={`rounded-2xl border bg-background transition-colors has-[textarea:focus]:ring-2 ${
          isOverLimit
            ? 'border-destructive has-[textarea:focus]:border-destructive has-[textarea:focus]:ring-destructive/20'
            : 'border-border/80 has-[textarea:focus]:border-ring/70 has-[textarea:focus]:ring-ring/25'
        }`}
      >
        <div className="px-3.5 pt-2.5 pb-1">
          <Textarea
            variant="composer"
            value={draft}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('sheet.inputPlaceholder')}
            aria-label={t('sheet.inputAria')}
            aria-invalid={isOverLimit || undefined}
            data-ph-no-capture="true"
            data-gramm="false"
            data-gramm_editor="false"
            data-enable-grammarly="false"
            data-testid="ai-chat-input"
            rows={2}
            disabled={isStreaming || isVerifyingTurnstile}
            className="max-h-30 resize-none text-sm leading-relaxed"
          />
        </div>

        <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
          <AiModelSelector
            providers={providers}
            selectedProvider={selectedProvider}
            locale={locale}
            disabled={isStreaming}
            isLoading={isConfigPending}
            onChange={onSelectProvider}
          />

          <div className="flex shrink-0 items-center gap-2">
            {isVerifyingTurnstile ? (
              <span className="truncate text-[10px] text-muted-foreground">{t('turnstile.verifying')}</span>
            ) : null}
            <span
              data-testid="ai-char-counter"
              className={`font-mono text-[10px] tabular-nums ${
                isOverLimit ? 'font-semibold text-destructive' : 'text-muted-foreground/80'
              }`}
            >
              {t('sheet.charCounter', { count: draft.trim().length, max: maxInputChars })}
            </span>

            {isStreaming ? (
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                aria-label={t('sheet.stopAria')}
                data-testid="ai-stop-button"
                onClick={onStop}
                className="h-7 w-7 shrink-0 rounded-full"
              >
                <Square className="h-3 w-3" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="accent"
                size="icon-xs"
                aria-label={t('sheet.sendAria')}
                data-testid="ai-send-button"
                disabled={!hasMeaningfulAiMessage(draft) || isOverLimit || isVerifyingTurnstile}
                onClick={onSubmit}
                className="h-7 w-7 shrink-0 rounded-full"
              >
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
