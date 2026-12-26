'use client'

import {
  AI_PROVIDER_PROFILES,
  type AiProviderId,
  type AiProviderOption,
  type SupportedLocale,
} from '@repo/shared-schemas'
import {
  Badge,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@repo/ui'
import { Info } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'

interface AiModelSelectorProps {
  providers: readonly AiProviderOption[]
  selectedProvider: AiProviderId
  locale: SupportedLocale
  disabled?: boolean | undefined
  onChange: (provider: AiProviderId) => void
}

export function AiModelSelector({
  providers,
  selectedProvider,
  locale,
  disabled = false,
  onChange,
}: AiModelSelectorProps) {
  const t = useTranslations('AiAssistant')
  const activeOption = providers.find((item) => item.id === selectedProvider) ?? providers[0]
  const activeProfile = AI_PROVIDER_PROFILES[selectedProvider]
  const descriptionKey = activeOption?.descriptionKey ?? activeProfile.descriptionKey
  const privacyNoteKey = activeOption?.privacyNoteKey ?? activeProfile.privacyNoteKey
  const maxInputChars = activeOption?.maxInputChars ?? activeProfile.maxInputChars
  const maxOutputTokens = activeOption?.maxOutputTokens ?? activeProfile.maxOutputTokens
  const speedTier = activeOption?.speedTier ?? activeProfile.speedTier

  const handleSelectChange = (value: string) => {
    const matched = providers.find((item) => item.id === value)
    if (!matched) {
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.aiAssistantProviderSelected, {
      provider: matched.id,
      locale,
    })
    onChange(matched.id)
  }

  return (
    <div className="flex min-w-0 items-center gap-0.5">
      <Select value={selectedProvider} onValueChange={handleSelectChange} disabled={disabled}>
        <SelectTrigger
          variant="ghost"
          size="xs"
          aria-label={t('providers.selectorAria')}
          data-testid="ai-provider-select"
          className="max-w-[175px] font-medium"
        >
          <SelectValue placeholder={t('providers.selectorLabel')} />
        </SelectTrigger>
        <SelectContent side="top" align="start">
          {providers.map((option) => (
            <SelectItem key={option.id} value={option.id} disabled={!option.available}>
              <span className="flex items-center gap-1.5">
                <span>{option.label}</span>
                {!option.available ? (
                  <Badge variant="muted" size="sm" className="font-mono text-[9px]">
                    {t('providers.unavailableBadge')}
                  </Badge>
                ) : null}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('providers.infoAria')}
            data-testid="ai-provider-info-trigger"
            className="h-6 w-6 shrink-0 text-muted-foreground hover:text-foreground"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="top" align="start" className="w-72 space-y-2.5" data-testid="ai-provider-info-popover">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t('providers.infoTitle')}
            </span>
            <Badge
              variant={activeOption?.available === false ? 'warning' : 'secondary'}
              size="sm"
              className="font-mono"
            >
              {t(`providers.speedTiers.${speedTier}`)}
            </Badge>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-semibold text-foreground">{activeOption?.label ?? activeProfile.label}</p>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{t(descriptionKey)}</p>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/60 bg-surface-subtle p-2 text-[11px]">
            <div>
              <span className="block font-mono text-[10px] text-muted-foreground">{t('providers.maxInputLabel')}</span>
              <span className="font-mono font-medium text-foreground">
                {t('providers.maxInputValue', { count: maxInputChars })}
              </span>
            </div>
            <div>
              <span className="block font-mono text-[10px] text-muted-foreground">{t('providers.maxOutputLabel')}</span>
              <span className="font-mono font-medium text-foreground">
                {t('providers.maxOutputValue', { count: maxOutputTokens })}
              </span>
            </div>
          </div>

          {activeOption?.modelHint ? (
            <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
              <span className="font-mono uppercase">{t('providers.modelLabel')}</span>
              <span className="truncate font-mono text-foreground">{activeOption.modelHint}</span>
            </div>
          ) : null}

          <div className="space-y-1 border-t border-border/50 pt-2 text-[10px] leading-snug text-muted-foreground">
            {privacyNoteKey ? <p>{t(privacyNoteKey)}</p> : null}
            <p>{t('sheet.privacyHint')}</p>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
