'use client'

import { type SupportedLocale, TECH_RADAR_COUNT } from '@repo/shared-schemas'
import { Badge, Button, Skeleton } from '@repo/ui'
import { Trash2, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef } from 'react'
import { useAiChatController } from '../hooks/use-ai-chat-controller'
import { useSheetKeyboardFocus } from '../hooks/use-sheet-keyboard-focus'
import { AiArchitectureInfoPopover } from './ai-architecture-info-popover'
import { AiChatComposer } from './ai-chat-composer'
import { AiMessageList } from './ai-message-list'
import { AiQuotaUpsellCard } from './ai-quota-upsell-card'
import { AiStarterChips } from './ai-starter-chips'

interface AiAssistantSheetProps {
  locale: SupportedLocale
  isOpen: boolean
  onClose: () => void
}

export function AiAssistantSheet({ locale, isOpen, onClose }: AiAssistantSheetProps) {
  const t = useTranslations('AiAssistant')
  const sheetRef = useRef<HTMLElement | null>(null)
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const chat = useAiChatController({ locale, isOpen })

  useSheetKeyboardFocus(isOpen, sheetRef, onClose)

  useEffect(() => {
    const el = scrollContainerRef.current
    if (el && chat.messages.length > 0) {
      el.scrollTop = el.scrollHeight
    }
  }, [chat.messages])

  if (!isOpen) {
    return null
  }

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-background/60 backdrop-blur-[2px] sm:hidden"
      />

      <section
        ref={sheetRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="false"
        aria-label={t('sheet.title')}
        data-testid="ai-assistant-sheet"
        className="fixed inset-x-0 bottom-0 z-40 flex h-[82dvh] flex-col overflow-hidden rounded-t-2xl rounded-br-none rounded-bl-2xl border-t border-border bg-card pb-[env(safe-area-inset-bottom)] shadow-2xl outline-none sm:inset-x-auto sm:right-[calc(1.5rem+var(--removed-body-scroll-bar-size,0px))] sm:bottom-20 sm:h-145 sm:max-h-[calc(100dvh-6.5rem)] sm:w-100 sm:max-w-[calc(100vw-2rem)] sm:border sm:pb-0"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="text-sm font-semibold tracking-tight text-foreground">{t('sheet.title')}</h2>
            {chat.quota ? (
              <Badge
                variant={chat.quota.remainingToday === 0 ? 'warning' : 'secondary'}
                size="sm"
                data-testid="ai-quota-badge"
                className="font-mono text-[10px]"
              >
                {t('sheet.quotaBadge', { remaining: chat.quota.remainingToday, limit: chat.quota.dailyLimit })}
              </Badge>
            ) : chat.isConfigPending ? (
              <Skeleton className="h-4 w-16 rounded-sm" />
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <AiArchitectureInfoPopover
              isUnlocked={chat.isUnlocked}
              loginBonus={chat.quota?.loginBonusRequests}
              onCloseSheet={onClose}
            />
            {chat.messages.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('sheet.clearAria')}
                onClick={chat.clearConversation}
                className="text-muted-foreground hover:text-foreground"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('sheet.closeAria')}
              data-testid="ai-sheet-close"
              onClick={onClose}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {chat.isLocalFallbackMode ? (
          <div className="flex items-center gap-2 border-b border-border/50 bg-surface-subtle/60 px-4 py-1.5 text-[11px] text-muted-foreground">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning" aria-hidden="true" />
            <span>{t('sheet.degradedBanner')}</span>
          </div>
        ) : chat.isConfigError ? (
          <div className="flex items-center gap-2 border-b border-border/50 bg-surface-subtle/60 px-4 py-1.5 text-[11px] text-muted-foreground">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning" aria-hidden="true" />
            <span>{t('errors.configFailed')}</span>
          </div>
        ) : null}

        <div ref={scrollContainerRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5">
          {chat.messages.length === 0 ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-foreground">{t('sheet.emptyHeading')}</p>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {t('sheet.emptyDescription', { count: TECH_RADAR_COUNT })}
                </p>
              </div>
              <AiStarterChips
                selectedProvider={chat.selectedProvider}
                locale={locale}
                disabled={chat.isStreaming || chat.isVerifyingTurnstile}
                onSelect={(starterId, promptText) => void chat.submitPrompt(promptText, starterId)}
              />
            </div>
          ) : (
            <>
              <AiMessageList
                messages={chat.messages}
                isStreaming={chat.isStreaming}
                thinkingStartedAt={chat.thinkingStartedAt}
              />
              {!chat.isStreaming && !chat.guestLimitReached ? (
                <AiStarterChips
                  compact
                  excludeIds={chat.usedStarterIds}
                  selectedProvider={chat.selectedProvider}
                  locale={locale}
                  disabled={chat.isVerifyingTurnstile}
                  onSelect={(starterId, promptText) => void chat.submitPrompt(promptText, starterId)}
                />
              ) : null}
            </>
          )}

          {chat.guestLimitReached ? <AiQuotaUpsellCard loginBonus={chat.quota?.loginBonusRequests} /> : null}

          {chat.errorSpec ? (
            <div
              role="alert"
              data-testid="ai-error-banner"
              className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-[11px] text-destructive"
            >
              {t(chat.errorSpec.key, chat.errorSpec.values)}
            </div>
          ) : null}
        </div>

        <AiChatComposer
          draft={chat.draft}
          maxInputChars={chat.maxInputChars}
          isOverLimit={chat.isOverLimit}
          isStreaming={chat.isStreaming}
          isConfigPending={chat.isConfigPending}
          isVerifyingTurnstile={chat.isVerifyingTurnstile}
          shouldMountTurnstile={chat.shouldMountTurnstile}
          turnstileSiteKey={chat.turnstileSiteKey}
          turnstileRef={chat.turnstileRef}
          providers={chat.providers}
          selectedProvider={chat.selectedProvider}
          locale={locale}
          onSelectProvider={chat.setSelectedProvider}
          onDraftChange={chat.setDraft}
          onSubmit={() => void chat.submitPrompt(chat.draft)}
          onStop={chat.stopStream}
        />
      </section>
    </>
  )
}
