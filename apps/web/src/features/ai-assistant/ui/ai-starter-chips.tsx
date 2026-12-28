'use client'

import {
  AI_PROVIDERS,
  AI_STARTER_PROMPT_IDS,
  type AiProviderId,
  type AiStarterPromptId,
  type SupportedLocale,
  TECH_RADAR_COUNT,
} from '@repo/shared-schemas'
import { Badge, Button } from '@repo/ui'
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
  const showZeroQuota = selectedProvider === AI_PROVIDERS.auto
  const visibleIds = excludeIds ? AI_STARTER_PROMPT_IDS.filter((id) => !excludeIds.has(id)) : AI_STARTER_PROMPT_IDS

  if (visibleIds.length === 0) {
    return null
  }

  return (
    <div
      data-testid={compact ? 'ai-followup-starters' : 'ai-initial-starters'}
      className={compact ? 'space-y-1.5 border-t border-border/50 pt-3' : 'space-y-2'}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {compact ? t('followUpHeading') : t('heading')}
        </span>
        {showZeroQuota ? (
          <Badge variant="success" size="sm" className="font-mono text-[10px]">
            {t('zeroQuotaBadge')}
          </Badge>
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
