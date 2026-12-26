'use client'

import {
  AI_PROVIDERS,
  AI_STARTER_PROMPT_IDS,
  type AiProviderId,
  type AiStarterPromptId,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { Badge, Button } from '@repo/ui'
import { useTranslations } from 'next-intl'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'

interface AiStarterChipsProps {
  selectedProvider: AiProviderId
  locale: SupportedLocale
  disabled?: boolean | undefined
  onSelect: (starterId: AiStarterPromptId, promptText: string) => void
}

export function AiStarterChips({ selectedProvider, locale, disabled = false, onSelect }: AiStarterChipsProps) {
  const t = useTranslations('AiAssistant.starters')
  const showZeroQuota = selectedProvider === AI_PROVIDERS.auto

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t('heading')}
        </span>
        {showZeroQuota ? (
          <Badge variant="success" size="sm" className="font-mono text-[10px]">
            {t('zeroQuotaBadge')}
          </Badge>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {AI_STARTER_PROMPT_IDS.map((starterId) => (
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
              onSelect(starterId, t(`${starterId}.prompt`))
            }}
            className="h-auto whitespace-normal px-2.5 py-1.5 text-left text-xs leading-snug"
          >
            {t(`${starterId}.label`)}
          </Button>
        ))}
      </div>
    </div>
  )
}
