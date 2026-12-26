'use client'

import { AI_CHAT_LIMITS, AUTH_MODAL_SOURCES } from '@repo/shared-schemas'
import { Button, Card, CardContent } from '@repo/ui'
import { useTranslations } from 'next-intl'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useUIActions } from '@/shared/store/use-ui-store'

interface AiQuotaUpsellCardProps {
  loginBonus?: number | undefined
}

export function AiQuotaUpsellCard({ loginBonus = AI_CHAT_LIMITS.userBonusOnLogin }: AiQuotaUpsellCardProps) {
  const t = useTranslations('AiAssistant.upsell')
  const { openAuthModal } = useUIActions()

  const handleOpenAuth = (tab: 'signin' | 'signup') => {
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, {
      source: AUTH_MODAL_SOURCES.aiAssistantQuota,
    })
    // Pass `null` redirectPath so user remains on the current public page while unlocking +7 quota.
    openAuthModal(null, tab)
  }

  return (
    <Card data-testid="ai-quota-upsell-card" className="border-warning/40 bg-warning/5 shadow-none">
      <CardContent className="space-y-3 p-3.5">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-foreground">{t('title')}</p>
          <p className="text-[11px] leading-relaxed text-muted-foreground">{t('description', { bonus: loginBonus })}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="accent"
            size="sm"
            data-testid="ai-upsell-signin"
            onClick={() => handleOpenAuth('signin')}
          >
            {t('signIn', { bonus: loginBonus })}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="ai-upsell-signup"
            onClick={() => handleOpenAuth('signup')}
          >
            {t('signUp')}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
