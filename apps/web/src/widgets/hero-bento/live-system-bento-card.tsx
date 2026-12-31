'use client'

import type { AuthModalOpenSource } from '@repo/shared-schemas'
import { Button, HairlineRowButton } from '@repo/ui'
import { ArrowUpRight, KeyRound, Lock } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { type PointerEvent, useRef } from 'react'
import { useVisitorProfile } from '@/features/auth/queries/use-visitor-profile'
import { useSystemCapabilities } from '@/shared/api/use-system-capabilities'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useUIActions } from '@/shared/store/use-ui-store'

interface LiveSystemBentoCardProps {
  architectureNotesCount: number
  labCount: number
}

export function LiveSystemBentoCard({ architectureNotesCount, labCount }: LiveSystemBentoCardProps) {
  const t = useTranslations('LiveSystemBento')
  const router = useRouter()
  const { openAuthModal } = useUIActions()
  const { data: profile } = useVisitorProfile()
  const { data: capabilities, isPending: isCapabilitiesPending, isError: isCapabilitiesError } = useSystemCapabilities()

  const cardRef = useRef<HTMLDivElement>(null)

  const currentRole = profile?.role ?? 'GUEST'
  const isUnlocked = currentRole === 'USER' || currentRole === 'ADMIN'

  // Zero-rerender spotlight position via CSS custom properties on ref
  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    el.style.setProperty('--my', `${e.clientY - rect.top}px`)
  }

  const isRedisLive = capabilities?.integrations.redisCache === true || capabilities?.rateLimiter === 'redis'
  const isApiOnline = Boolean(capabilities) && !isCapabilitiesError
  const isApiChecking = isCapabilitiesPending && !capabilities && !isCapabilitiesError
  const statusText = isApiOnline
    ? isRedisLive
      ? t('statusOnline')
      : t('statusFallback')
    : isApiChecking
      ? t('statusChecking')
      : t('statusOffline')

  const openProtectedTarget = (href: string, source: AuthModalOpenSource) => {
    if (isUnlocked) {
      router.push(href)
      return
    }
    trackEvent(CLIENT_ANALYTICS_EVENTS.authModalOpened, { source })
    openAuthModal(href)
  }

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      className="group/bento relative overflow-hidden rounded-2xl border border-border/80 bg-surface-subtle/65 p-4 shadow-2xs sm:p-4.5"
    >
      {/* Subtle zero-rerender spotlight glow (dark & light friendly, disabled under reduced-motion) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-px opacity-0 transition-opacity duration-300 group-hover/bento:opacity-100 motion-reduce:hidden"
        style={{
          background:
            'radial-gradient(360px circle at var(--mx, 50%) var(--my, 0%), hsl(var(--brand-accent) / 0.08), transparent 70%)',
        }}
      />

      <div className="relative space-y-3">
        {/* 1. Live System Heartbeat Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
          <Button
            type="button"
            variant="ghost"
            size="inline"
            onClick={() => openProtectedTarget(APP_ROUTES.systemStatus, 'bento_status_bar')}
            className="min-w-0 justify-start gap-2 font-mono text-[11px] text-foreground hover:bg-transparent hover:text-brand-accent"
          >
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              {isApiOnline ? (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-70" />
              ) : null}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  isApiOnline ? 'bg-success' : 'bg-muted-foreground/60'
                }`}
              />
            </span>
            <span className="truncate">{statusText}</span>
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="inline"
            onClick={() => openProtectedTarget(APP_ROUTES.systemStatus, 'bento_inspect_btn')}
            className="group shrink-0 gap-1 font-mono text-[11px] font-normal text-muted-foreground hover:bg-transparent hover:text-brand-accent"
          >
            {!isUnlocked ? <Lock aria-hidden="true" className="h-2.5 w-2.5 opacity-70" /> : null}
            <span>{t('inspectStatus')}</span>
            <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Button>
        </div>

        {/* 2. Platform Access Doors & Auth Funnel CTA */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {t('platformHeading')}
            </p>
            <span
              className={`font-mono text-[10px] ${isUnlocked ? 'font-medium text-success' : 'text-muted-foreground'}`}
            >
              {isUnlocked ? t('platformBadgeUnlocked', { role: currentRole }) : t('platformBadgeLocked')}
            </span>
          </div>

          <div className="divide-y divide-border/45">
            <HairlineRowButton
              onClick={() => openProtectedTarget(`${APP_ROUTES.knowledgeBase}/this-project`, 'bento_door_this_project')}
              className="group flex items-center justify-between gap-3 py-1.5"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {!isUnlocked ? (
                    <Lock aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                  ) : null}
                  <span className="truncate">{t('doorNotesTitle', { count: architectureNotesCount })}</span>
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorNotesMeta')}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </HairlineRowButton>

            <HairlineRowButton
              onClick={() => openProtectedTarget(APP_ROUTES.knowledgeBase, 'bento_door_kb')}
              className="group flex items-center justify-between gap-3 py-1.5"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {!isUnlocked ? (
                    <Lock aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                  ) : null}
                  <span className="truncate">{t('doorKbTitle')}</span>
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorKbMeta')}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </HairlineRowButton>

            <HairlineRowButton
              onClick={() => openProtectedTarget(APP_ROUTES.systemStatus, 'bento_door_status')}
              className="group flex items-center justify-between gap-3 py-1.5"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {!isUnlocked ? (
                    <Lock aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                  ) : null}
                  <span className="truncate">{t('doorStatusTitle')}</span>
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorStatusMeta')}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </HairlineRowButton>

            <HairlineRowButton
              onClick={() => openProtectedTarget(APP_ROUTES.lab, 'bento_door_lab')}
              className="group flex items-center justify-between gap-3 py-1.5"
            >
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground group-hover:text-brand-accent">
                  {!isUnlocked ? (
                    <Lock aria-hidden="true" className="h-3 w-3 shrink-0 text-muted-foreground/70" />
                  ) : null}
                  <span className="truncate">{t('doorLabTitle')}</span>
                </p>
                <p className="font-mono text-[10px] text-muted-foreground">{t('doorLabMeta', { count: labCount })}</p>
              </div>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-accent" />
            </HairlineRowButton>
          </div>

          {!isUnlocked ? (
            <div className="space-y-1.5 pt-1">
              <Button
                type="button"
                variant="accent"
                size="sm"
                onClick={() => openProtectedTarget(APP_ROUTES.knowledgeBase, 'bento_unlock_cta')}
                className="h-9 w-full justify-center gap-2 text-xs font-medium"
              >
                <KeyRound className="h-3.5 w-3.5 shrink-0" />
                <span>{t('unlockCta')}</span>
              </Button>
              <p className="text-center font-mono text-[10px] text-muted-foreground">{t('unlockHint')}</p>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => router.push(APP_ROUTES.knowledgeBase)}
              className="h-8 w-full justify-between px-3 font-mono text-xs"
            >
              <span>{t('openWorkspaceCta')}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-brand-accent" />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
