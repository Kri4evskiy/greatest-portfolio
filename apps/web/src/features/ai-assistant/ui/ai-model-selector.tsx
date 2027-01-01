'use client'

import {
  AI_PROVIDER_PROFILES,
  AI_PROVIDER_UNAVAILABLE_REASON,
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
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@repo/ui'
import { Check, ChevronDown, Info, Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type KeyboardEvent, useRef, useState } from 'react'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { AiProviderInfoPopover } from './ai-provider-info-popover'

const LISTBOX_NAV_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End'])
const DEFAULT_COOLDOWN_FALLBACK_SECONDS = 60

interface AiModelSelectorProps {
  providers: readonly AiProviderOption[]
  selectedProvider: AiProviderId
  locale: SupportedLocale
  disabled?: boolean | undefined
  isLoading?: boolean | undefined
  onChange: (provider: AiProviderId) => void
}

/**
 * Provider switcher + details popover.
 * Intentionally uses a non-modal `@repo/ui` `Popover` with manual `role="listbox"` arrow navigation
 * instead of `@radix-ui/react-select`: Radix Select forces `react-remove-scroll` (`body[data-scroll-locked]`),
 * which hides the page scrollbar and shifts fixed right-anchored widgets sideways by ~15px.
 */
export function AiModelSelector({
  providers,
  selectedProvider,
  locale,
  disabled = false,
  isLoading = false,
  onChange,
}: AiModelSelectorProps) {
  const t = useTranslations('AiAssistant')
  const [menuOpen, setMenuOpen] = useState(false)
  const optionRefs = useRef<Map<AiProviderId, HTMLButtonElement>>(new Map())

  const activeOption = providers.find((item) => item.id === selectedProvider) ?? providers[0]
  const activeProfile = AI_PROVIDER_PROFILES[selectedProvider]
  const isTriggerDisabled = disabled || isLoading
  const isMenuOpen = menuOpen && !isTriggerDisabled

  const handleSelectChange = (providerId: AiProviderId) => {
    trackEvent(CLIENT_ANALYTICS_EVENTS.aiAssistantProviderSelected, {
      provider: providerId,
      locale,
    })
    onChange(providerId)
    setMenuOpen(false)
  }

  const getEnabledOptionButtons = (): HTMLButtonElement[] => {
    const buttons: HTMLButtonElement[] = []
    for (const option of providers) {
      if (!option.available) continue
      const button = optionRefs.current.get(option.id)
      if (button && !button.disabled) {
        buttons.push(button)
      }
    }
    return buttons
  }

  const handleListboxKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!LISTBOX_NAV_KEYS.has(event.key)) {
      return
    }
    const enabledOptions = getEnabledOptionButtons()
    if (enabledOptions.length === 0) {
      return
    }
    event.preventDefault()
    const currentIndex = enabledOptions.indexOf(document.activeElement as HTMLButtonElement)
    let nextIndex = 0
    if (event.key === 'ArrowDown') {
      nextIndex = currentIndex >= 0 ? (currentIndex + 1) % enabledOptions.length : 0
    } else if (event.key === 'ArrowUp') {
      nextIndex =
        currentIndex >= 0
          ? (currentIndex - 1 + enabledOptions.length) % enabledOptions.length
          : enabledOptions.length - 1
    } else if (event.key === 'End') {
      nextIndex = enabledOptions.length - 1
    }
    enabledOptions[nextIndex]?.focus()
  }

  return (
    <div className="flex min-w-0 items-center gap-0.5">
      <Popover open={isMenuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isTriggerDisabled}
            aria-busy={isLoading || undefined}
            aria-haspopup="listbox"
            aria-expanded={isMenuOpen}
            aria-label={t('providers.selectorAria')}
            data-testid="ai-provider-select"
            className="h-7 max-w-[175px] gap-1.5 rounded-md px-2 text-[11px] font-medium text-muted-foreground hover:bg-accent/70 hover:text-foreground"
          >
            <span className="truncate">{activeOption?.label ?? activeProfile.label}</span>
            {isLoading ? (
              <Loader2 aria-hidden="true" className="h-3 w-3 shrink-0 animate-spin opacity-70" />
            ) : (
              <ChevronDown
                aria-hidden="true"
                className={`h-3 w-3 shrink-0 opacity-75 transition-transform ${isMenuOpen ? 'rotate-180' : ''}`}
              />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          side="top"
          align="start"
          sideOffset={8}
          className="w-68 p-1"
          onOpenAutoFocus={(event) => {
            const selectedButton = optionRefs.current.get(selectedProvider)
            const target =
              selectedButton && !selectedButton.disabled ? selectedButton : (getEnabledOptionButtons()[0] ?? null)
            if (target) {
              event.preventDefault()
              target.focus()
            }
          }}
        >
          <TooltipProvider delayDuration={150}>
            <div
              role="listbox"
              aria-label={t('providers.selectorAria')}
              onKeyDown={handleListboxKeyDown}
              className="space-y-0.5"
            >
              {providers.map((option) => {
                const isSelected = option.id === selectedProvider
                const isCooldown =
                  !option.available && option.unavailableReason === AI_PROVIDER_UNAVAILABLE_REASON.cooldown
                const cooldownSeconds = option.cooldownRemainingSeconds ?? DEFAULT_COOLDOWN_FALLBACK_SECONDS

                return (
                  <div key={option.id} className="flex items-center gap-0.5">
                    <Button
                      ref={(element) => {
                        if (element) {
                          optionRefs.current.set(option.id, element)
                        } else {
                          optionRefs.current.delete(option.id)
                        }
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      variant="ghost"
                      size="sm"
                      disabled={!option.available}
                      data-testid={`ai-provider-option-${option.id}`}
                      onClick={() => handleSelectChange(option.id)}
                      className={`h-auto min-w-0 flex-1 justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs font-normal ${
                        isSelected ? 'bg-accent/60 text-foreground' : 'text-popover-foreground'
                      }`}
                    >
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate font-medium">{option.label}</span>
                          {!option.available ? (
                            <Badge
                              variant={isCooldown ? 'warning' : 'muted'}
                              size="sm"
                              className="shrink-0 font-mono text-[9px]"
                            >
                              {isCooldown ? t('providers.cooldownBadge') : t('providers.unavailableBadge')}
                            </Badge>
                          ) : null}
                        </span>
                        {isCooldown ? (
                          <span className="truncate text-[10px] text-muted-foreground">
                            {t('providers.cooldownHint', { seconds: cooldownSeconds })}
                          </span>
                        ) : option.modelHint ? (
                          <span className="truncate font-mono text-[10px] text-muted-foreground">
                            {option.modelHint}
                          </span>
                        ) : null}
                      </span>
                      {isSelected ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-brand-accent" aria-hidden="true" />
                      ) : null}
                    </Button>

                    {isCooldown ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t('providers.cooldownInfoAria', { provider: option.label })}
                            data-testid={`ai-provider-cooldown-info-${option.id}`}
                            className="h-6 w-6 shrink-0 text-warning hover:text-warning"
                          >
                            <Info className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="max-w-56 text-[11px] leading-snug">
                          {t('providers.cooldownTooltip', { seconds: cooldownSeconds })}
                        </TooltipContent>
                      </Tooltip>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </TooltipProvider>
        </PopoverContent>
      </Popover>

      <AiProviderInfoPopover activeOption={activeOption} selectedProvider={selectedProvider} />
    </div>
  )
}
