'use client'

import { type SupportedLocale, SupportedLocaleEnum } from '@repo/shared-schemas'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@repo/ui'
import { ArrowLeft } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { useSystemCapabilities } from '@/features/telemetry-stream/queries/use-system-observability'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import {
  APP_ROUTES,
  AUTH_REDIRECT_QUERY_PARAMS,
  isAuthRedirectTarget,
  normalizeAuthRedirectPath,
} from '@/shared/i18n/app-routes'
import { usePathname, useRouter } from '@/shared/i18n/navigation'
import {
  useAuthModalInitialTab,
  useIsAuthModalOpen,
  usePendingRedirectPath,
  useUIActions,
} from '@/shared/store/use-ui-store'
import { AuthForgotForm } from './ui/forms/auth-forgot-form'
import { AuthSignInForm } from './ui/forms/auth-signin-form'
import { AuthSignUpForm } from './ui/forms/auth-signup-form'
import { AuthVerifyOtpForm } from './ui/forms/auth-verify-otp-form'
import { SocialAuthDivider } from './ui/social-auth-divider'

type AuthModalView = 'signin' | 'signup' | 'verify' | 'forgot'

const RESEND_COOLDOWN_SECONDS = 60

export interface AuthModalProps {
  /** Extension slot reserved for capability-gated Social OAuth buttons (Google / GitHub / Telegram). */
  socialAuthSlot?: ReactNode
}

export function AuthModal({ socialAuthSlot }: AuthModalProps = {}) {
  const t = useTranslations('AuthModal')
  const rawLocale = useLocale()
  const locale: SupportedLocale = SupportedLocaleEnum.safeParse(rawLocale).data ?? 'en'
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const isOpen = useIsAuthModalOpen()
  const initialTab = useAuthModalInitialTab()
  const pendingRedirectPath = usePendingRedirectPath()
  const { openAuthModal, closeAuthModal } = useUIActions()
  const { isUnlocked } = useCachedAuth()
  const { data: capabilities } = useSystemCapabilities()

  const isUnlockedRef = useRef(isUnlocked)
  isUnlockedRef.current = isUnlocked
  const wasUnlockedOnOpenRef = useRef(false)

  const [view, setView] = useState<AuthModalView>(initialTab)
  const [sharedEmail, setSharedEmail] = useState('')
  const [pendingEmail, setPendingEmail] = useState('')
  const [verifyInitialCooldown, setVerifyInitialCooldown] = useState(0)

  const showLocalDevDemoBox = capabilities?.mode === 'development' || capabilities?.mode === 'demo'

  // Sync active tab when the modal opens with an explicit initial tab
  useEffect(() => {
    if (isOpen) {
      wasUnlockedOnOpenRef.current = isUnlockedRef.current
      setView(initialTab)
    }
  }, [initialTab, isOpen])

  const clearUnlockSearchParams = useCallback(() => {
    const hasUnlockParam = isAuthRedirectTarget(searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.unlock))
    const hasRefreshParam = isAuthRedirectTarget(searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.refresh))
    if (!hasUnlockParam && !hasRefreshParam) {
      return
    }
    const nextParams = new URLSearchParams(searchParams.toString())
    nextParams.delete(AUTH_REDIRECT_QUERY_PARAMS.unlock)
    nextParams.delete(AUTH_REDIRECT_QUERY_PARAMS.refresh)
    nextParams.delete(AUTH_REDIRECT_QUERY_PARAMS.redirect)
    const queryString = nextParams.toString()
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false })
  }, [pathname, router, searchParams])

  const handleCloseModal = useCallback(() => {
    setSharedEmail('')
    setPendingEmail('')
    setVerifyInitialCooldown(0)
    closeAuthModal()
    clearUnlockSearchParams()
  }, [clearUnlockSearchParams, closeAuthModal])

  // Cross-tab auto-close: if a guest opened AuthModal (e.g. waiting on Verify Email)
  // and completed verification or sign-in in another tab, close this modal automatically.
  useEffect(() => {
    if (!isOpen || wasUnlockedOnOpenRef.current || !isUnlocked) {
      return
    }
    handleCloseModal()
  }, [handleCloseModal, isOpen, isUnlocked])

  const completeAuthRedirect = useCallback(() => {
    const stayOnSystemStatus = pendingRedirectPath === APP_ROUTES.systemStatus && pathname === APP_ROUTES.systemStatus
    const redirectTarget = stayOnSystemStatus ? null : normalizeAuthRedirectPath(pendingRedirectPath)

    setSharedEmail('')
    setPendingEmail('')
    setVerifyInitialCooldown(0)
    closeAuthModal()

    if (redirectTarget) {
      const localePrefix = locale === 'uk' ? '/ua' : locale === 'ru' ? '/ru' : ''
      // Full document navigation guarantees the browser sends the fresh HttpOnly cookie
      // straight to Edge Proxy, bypassing any stale client Router Cache 307 redirect.
      window.location.assign(`${localePrefix}${redirectTarget}`)
      return
    }

    clearUnlockSearchParams()
    router.refresh()
  }, [clearUnlockSearchParams, closeAuthModal, locale, pathname, pendingRedirectPath, router])

  const openVerificationView = useCallback((normalizedEmail: string, initialCooldown: number) => {
    setSharedEmail(normalizedEmail)
    setPendingEmail(normalizedEmail)
    setVerifyInitialCooldown(initialCooldown)
    setView('verify')
  }, [])

  const isPrimaryView = view === 'signin' || view === 'signup'

  return (
    <Dialog open={isOpen} onOpenChange={(open) => (open ? openAuthModal() : handleCloseModal())}>
      <DialogContent
        data-testid="auth-dialog"
        data-ph-no-capture="true"
        className="max-h-[92dvh] w-[calc(100vw-1.5rem)] overflow-y-auto scrollbar-gutter-stable p-5 sm:max-w-[440px] sm:p-6"
      >
        <DialogHeader className="items-center space-y-1 px-6 text-center">
          {!isPrimaryView ? (
            <button
              type="button"
              onClick={() => setView('signin')}
              className="mb-1 inline-flex w-fit items-center gap-1.5 self-start text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('backToSignIn')}
            </button>
          ) : null}

          <DialogTitle className="text-lg font-semibold leading-snug tracking-tight">
            {view === 'signin'
              ? t('signInTitle')
              : view === 'signup'
                ? t('signUpTitle')
                : view === 'verify'
                  ? t('verifyTitle')
                  : t('forgotTitle')}
          </DialogTitle>
          <DialogDescription className="text-xs leading-snug text-muted-foreground">
            {view === 'signin'
              ? t('signInSubtitle')
              : view === 'signup'
                ? t('signUpSubtitle')
                : view === 'verify'
                  ? t('verifySubtitle', { email: pendingEmail })
                  : t('forgotSubtitle')}
          </DialogDescription>
        </DialogHeader>

        {/* Minimalist Segmented Mode Switch: Sign In | Sign Up */}
        {isPrimaryView ? (
          <div
            role="tablist"
            aria-label={t('modeSwitchAria')}
            className="grid grid-cols-2 rounded-lg border border-border/70 bg-muted/45 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === 'signin'}
              data-testid="auth-tab-signin"
              onClick={() => setView('signin')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                view === 'signin'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('tabs.signIn')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'signup'}
              data-testid="auth-tab-signup"
              onClick={() => setView('signup')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                view === 'signup'
                  ? 'bg-background text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t('tabs.signUp')}
            </button>
          </div>
        ) : null}

        {view === 'signin' ? (
          <AuthSignInForm
            initialEmail={sharedEmail}
            showLocalDevDemoBox={showLocalDevDemoBox}
            onEmailChange={setSharedEmail}
            onSwitchToForgot={(email) => {
              setSharedEmail(email)
              setView('forgot')
            }}
            onRequireVerification={(email) => openVerificationView(email, 0)}
            onAuthenticated={completeAuthRedirect}
          />
        ) : null}

        {view === 'signup' ? (
          <AuthSignUpForm
            initialEmail={sharedEmail}
            locale={locale}
            onEmailChange={setSharedEmail}
            onRegistered={(email) => openVerificationView(email, RESEND_COOLDOWN_SECONDS)}
          />
        ) : null}

        {view === 'verify' ? (
          <AuthVerifyOtpForm
            email={pendingEmail}
            locale={locale}
            initialCooldownSeconds={verifyInitialCooldown}
            onVerified={completeAuthRedirect}
          />
        ) : null}

        {view === 'forgot' ? (
          <AuthForgotForm
            initialEmail={sharedEmail}
            locale={locale}
            onEmailChange={setSharedEmail}
            onBackToSignIn={() => setView('signin')}
          />
        ) : null}

        {isPrimaryView ? <SocialAuthDivider socialAuthSlot={socialAuthSlot} /> : null}
      </DialogContent>
    </Dialog>
  )
}
