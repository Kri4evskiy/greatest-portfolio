'use client'

import { AI_CHAT_LIMITS, AUTH_MODAL_SOURCES } from '@repo/shared-schemas'
import { Badge, Button, Popover, PopoverContent, PopoverTrigger } from '@repo/ui'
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
  const [open, setOpen] = useState(false)
  const { openAuthModal } = useUIActions()

  const handleGuestReadClick = () => {
    setOpen(false)
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, {
      source: AUTH_MODAL_SOURCES.aiAssistantQuota,
    })
    openAuthModal(AI_GATEWAY_ARTICLE_PATH, 'signin')
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('triggerAria')}
          data-testid="ai-architecture-info-trigger"
          className="h-5.5 shrink-0 gap-1 rounded-md border border-brand-accent/30 bg-brand-accent/10 px-1.5 font-mono text-[10px] font-medium text-brand-accent hover:border-brand-accent/50 hover:bg-brand-accent/15 hover:text-brand-accent"
        >
          <BookOpen className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{t('triggerLabel')}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={8}
        className="w-76 max-w-[calc(100vw-2rem)] space-y-2.5 p-3.5"
        data-testid="ai-architecture-info-popover"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-brand-accent">
            {t('eyebrow')}
          </span>
          <Badge variant="secondary" size="sm" className="font-mono text-[9px]">
            {t('limitBadge', { max: AI_CHAT_LIMITS.defaultMaxMessageLength })}
          </Badge>
        </div>

        <div className="space-y-1">
          <p className="text-xs font-semibold text-foreground">{t('title')}</p>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {t('description', { max: AI_CHAT_LIMITS.defaultMaxMessageLength })}
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          <Badge variant="muted" size="sm" className="font-mono text-[9px]">
            {t('pillars.providers')}
          </Badge>
          <Badge variant="muted" size="sm" className="font-mono text-[9px]">
            {t('pillars.retrieval')}
          </Badge>
          <Badge variant="muted" size="sm" className="font-mono text-[9px]">
            {t('pillars.security')}
          </Badge>
        </div>

        <div className="space-y-1.5 border-t border-border/50 pt-2.5">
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
                  setOpen(false)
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
