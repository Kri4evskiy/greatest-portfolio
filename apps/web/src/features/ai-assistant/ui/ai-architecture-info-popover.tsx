'use client'

import { AI_CHAT_LIMITS, AUTH_MODAL_SOURCES } from '@repo/shared-schemas'
import { Button, Popover, PopoverContent, PopoverTrigger, Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui'
import { ArrowRight, ArrowUpRight, BookOpen, Lock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Link } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useUIActions } from '@/shared/store/use-ui-store'

export const AI_GATEWAY_ARTICLE_PATH =
  '/knowledge-base/this-project/ai-gateway/provider-agnostic-ai-gateway-architecture-and-security'

interface AiArchitectureInfoPopoverProps {
  isUnlocked: boolean
  loginBonus?: number | undefined
  onCloseSheet: () => void
}

export function AiArchitectureInfoPopover({
  isUnlocked,
  loginBonus = AI_CHAT_LIMITS.userBonusOnLogin,
  onCloseSheet,
}: AiArchitectureInfoPopoverProps) {
  const t = useTranslations('AiAssistant.architecturePopover')
  const [popoverOpen, setPopoverOpen] = useState(false)
  const [tooltipOpen, setTooltipOpen] = useState(false)
  const { openAuthModal } = useUIActions()

  const handlePopoverOpenChange = (nextOpen: boolean) => {
    setPopoverOpen(nextOpen)
    if (nextOpen) {
      setTooltipOpen(false)
    }
  }

  const handleTooltipOpenChange = (nextOpen: boolean) => {
    setTooltipOpen(popoverOpen ? false : nextOpen)
  }

  const handleGuestReadClick = () => {
    setPopoverOpen(false)
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, {
      source: AUTH_MODAL_SOURCES.aiAssistantQuota,
    })
    openAuthModal(AI_GATEWAY_ARTICLE_PATH, 'signin')
  }

  return (
    <Popover open={popoverOpen} onOpenChange={handlePopoverOpenChange}>
      <Tooltip open={tooltipOpen} onOpenChange={handleTooltipOpenChange}>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={t('triggerAria')}
              data-testid="ai-architecture-info-trigger"
              className="bg-brand-accent/8 text-brand-accent hover:bg-brand-accent/15 hover:text-brand-accent"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom">{t('triggerAria')}</TooltipContent>
      </Tooltip>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={8}
        className="w-72 max-w-[calc(100vw-2rem)] space-y-3 p-3.5"
        data-testid="ai-architecture-info-popover"
      >
        <div className="space-y-1.5">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-brand-accent">
            {t('eyebrow')}
          </p>
          <p className="text-xs font-semibold text-foreground">{t('title')}</p>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {t('description', { max: AI_CHAT_LIMITS.defaultMaxMessageLength })}
          </p>
        </div>

        <div className="space-y-1.5">
          {isUnlocked ? (
            <Button
              asChild
              variant="accent"
              size="sm"
              data-testid="ai-architecture-article-link"
              className="w-full justify-between"
            >
              <Link
                href={AI_GATEWAY_ARTICLE_PATH}
                onClick={() => {
                  setPopoverOpen(false)
                  onCloseSheet()
                }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('ctaLabel')}</span>
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="accent"
                size="sm"
                data-testid="ai-architecture-article-cta"
                onClick={handleGuestReadClick}
                className="w-full justify-between"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('ctaLabel')}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Button>
              <p className="text-[10px] leading-snug text-muted-foreground">
                {t('guestFootnote', { bonus: loginBonus })}
              </p>
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
