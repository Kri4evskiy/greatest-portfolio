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
  const t = useTranslations('AiAssistant.providers')
  const activeOption = providers.find((item) => item.id === selectedProvider) ?? providers[0]
  const activeProfile = AI_PROVIDER_PROFILES[selectedProvider]
  const descriptionKey = activeOption?.descriptionKey ?? activeProfile.descriptionKey
  const privacyNoteKey = activeOption?.privacyNoteKey ?? activeProfile.privacyNoteKey
  const maxInputChars = activeOption?.maxInputChars ?? activeProfile.maxInputChars
  const maxOutputTokens = activeOption?.maxOutputTokens ?? activeProfile.maxOutputTokens
  const speedTier = activeOption?.speedTier ?? activeProfile.speedTier

  const stripPrefix = (key: string) => key.replace(/^providers\./, '')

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
    <div className="flex items-center gap-1.5">
      <Select value={selectedProvider} onValueChange={handleSelectChange} disabled={disabled}>
        <SelectTrigger
          size="sm"
          aria-label={t('selectorAria')}
          data-testid="ai-provider-select"
          className="h-8 min-w-[165px] max-w-[220px] text-xs"
        >
          <SelectValue placeholder={t('selectorLabel')} />
        </SelectTrigger>
        <SelectContent align="start">
          {providers.map((option) => (
            <SelectItem key={option.id} value={option.id} disabled={!option.available}>
              <span className="flex items-center gap-1.5">
                <span>{option.label}</span>
                {!option.available ? (
                  <Badge variant="muted" size="sm" className="font-mono text-[9px]">
                    {t('unavailableBadge')}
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
            aria-label={t('infoAria')}
            data-testid="ai-provider-info-trigger"
            className="shrink-0 text-muted-foreground hover:text-foreground"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 space-y-2.5" data-testid="ai-provider-info-popover">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t('infoTitle')}
            </span>
            <Badge
              variant={activeOption?.available === false ? 'warning' : 'secondary'}
              size="sm"
              className="font-mono"
            >
              {t(`speedTiers.${speedTier}`)}
            </Badge>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-semibold text-foreground">{activeOption?.label ?? activeProfile.label}</p>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{t(stripPrefix(descriptionKey))}</p>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-lg border border-border/60 bg-surface-subtle p-2 text-[11px]">
            <div>
              <span className="block font-mono text-[10px] text-muted-foreground">{t('maxInputLabel')}</span>
              <span className="font-mono font-medium text-foreground">
                {t('maxInputValue', { count: maxInputChars })}
              </span>
            </div>
            <div>
              <span className="block font-mono text-[10px] text-muted-foreground">{t('maxOutputLabel')}</span>
              <span className="font-mono font-medium text-foreground">
                {t('maxOutputValue', { count: maxOutputTokens })}
              </span>
            </div>
          </div>

          {activeOption?.modelHint ? (
            <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
              <span className="font-mono uppercase">{t('modelLabel')}</span>
              <span className="truncate font-mono text-foreground">{activeOption.modelHint}</span>
            </div>
          ) : null}

          {privacyNoteKey ? (
            <p className="border-t border-border/50 pt-2 text-[10px] leading-snug text-muted-foreground">
              {t(stripPrefix(privacyNoteKey))}
            </p>
          ) : null}
        </PopoverContent>
      </Popover>
    </div>
  )
}
