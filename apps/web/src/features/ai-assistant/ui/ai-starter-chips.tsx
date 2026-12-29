'use client'

import {
  AI_PROVIDERS,
  AI_STARTER_PROMPT_IDS,
  type AiProviderId,
  type AiStarterPromptId,
  type SupportedLocale,
  TECH_RADAR_COUNT,
} from '@repo/shared-schemas'
import { Button } from '@repo/ui'
import { useTranslations } from 'next-intl'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'

interface AiStarterChipsProps {
  selectedProvider: AiProviderId
  locale: SupportedLocale
  disabled?: boolean | undefined
  excludeIds?: ReadonlySet<AiStarterPromptId> | undefined
  compact?: boolean | undefined
  onSelect: (starterId: AiStarterPromptId, promptText: string) => void
}

export function AiStarterChips({
  selectedProvider,
  locale,
  disabled = false,
  excludeIds,
  compact = false,
  onSelect,
}: AiStarterChipsProps) {
  const t = useTranslations('AiAssistant.starters')
  // Tier 0 curated starters (0 quota) apply only in Auto mode on turn 1 (`!compact`).
  const showZeroQuota = !compact && selectedProvider === AI_PROVIDERS.auto
  const visibleIds = excludeIds ? AI_STARTER_PROMPT_IDS.filter((id) => !excludeIds.has(id)) : AI_STARTER_PROMPT_IDS

  if (visibleIds.length === 0) {
    return null
  }

  return (
    <div
      data-testid={compact ? 'ai-followup-starters' : 'ai-initial-starters'}
      className={compact ? 'space-y-1.5 border-t border-border/50 pt-3' : 'space-y-2'}
    >
      <div className="flex min-h-4 items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-semibold uppercase leading-4 tracking-wider text-muted-foreground">
          {compact ? t('followUpHeading') : t('heading')}
        </span>
        {showZeroQuota ? (
          <span
            data-testid="ai-starter-zero-quota"
            className="inline-flex items-center gap-1.5 font-mono text-[10px] leading-4 text-muted-foreground"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-brand-accent/80" aria-hidden="true" />
            {t('zeroQuotaBadge')}
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {visibleIds.map((starterId) => (
          <Button
            key={starterId}
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled}
            data-testid={`ai-starter-${starterId}`}
            onClick={() => {
              trackEvent(CLIENT_ANALYTICS_EVENTS.aiAssistantStarterClicked, {
                starterId,
                locale,
              })
              onSelect(starterId, t(`${starterId}.prompt`, { count: TECH_RADAR_COUNT }))
            }}
            className={
              compact
                ? 'h-auto whitespace-normal px-2 py-1 text-left text-[11px] leading-snug'
                : 'h-auto whitespace-normal px-2.5 py-1.5 text-left text-xs leading-snug'
            }
          >
            {t(`${starterId}.label`, { count: TECH_RADAR_COUNT })}
          </Button>
        ))}
      </div>
    </div>
  )
}
