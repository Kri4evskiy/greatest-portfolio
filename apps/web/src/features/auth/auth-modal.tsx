'use client'

import { type SupportedLocale, SupportedLocaleEnum } from '@repo/shared-schemas'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@repo/ui'
import { ArrowLeft } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { useSystemCapabilities } from '@/shared/api/use-system-capabilities'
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
import { subscribeAuthSessionChange } from './lib/auth-cross-tab-sync'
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

  // Set strictly by BroadcastChannel / storage events from OTHER tabs (never fires in the origin tab)
  const crossTabAuthSignalRef = useRef(false)
  // Ref instead of state: carries typed email across Sign In / Sign Up / Forgot views with zero parent re-renders
  const sharedEmailRef = useRef('')

  const [view, setView] = useState<AuthModalView>(initialTab)
  const [pendingEmail, setPendingEmail] = useState('')
  const [verifyInitialCooldown, setVerifyInitialCooldown] = useState(0)

  const showLocalDevDemoBox = capabilities?.mode === 'development' || capabilities?.mode === 'demo'

  const handleEmailChange = useCallback((email: string) => {
    sharedEmailRef.current = email
  }, [])

  // Sync active tab when the modal opens with an explicit initial tab
  useEffect(() => {
    if (isOpen) {
      crossTabAuthSignalRef.current = false
      setView(initialTab)
    }
  }, [initialTab, isOpen])

  // Listen strictly for auth sync broadcasts originating from OTHER tabs (e.g. Magic Link or OAuth popup)
  useEffect(() => {
    if (!isOpen) {
      return undefined
    }
    return subscribeAuthSessionChange((reason) => {
      if (reason !== 'logout') {
        crossTabAuthSignalRef.current = true
      }
    })
  }, [isOpen])

  const clearUnlockSearchParams = useCallback(() => {
    const hasUnlockParam = isAuthRedirectTarget(searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.unlock))
    const hasRefreshParam = isAuthRedirectTarget(searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.refresh))
    const hasAuthErrorParam = searchParams.has(AUTH_REDIRECT_QUERY_PARAMS.authError)
    if (!hasUnlockParam && !hasRefreshParam && !hasAuthErrorParam) {
      return
    }
    const nextParams = new URLSearchParams(searchParams.toString())
    nextParams.delete(AUTH_REDIRECT_QUERY_PARAMS.authError)
    nextParams.delete(AUTH_REDIRECT_QUERY_PARAMS.unlock)
    nextParams.delete(AUTH_REDIRECT_QUERY_PARAMS.refresh)
    nextParams.delete(AUTH_REDIRECT_QUERY_PARAMS.redirect)
    const queryString = nextParams.toString()
    router.replace(queryString ? `${pathname}?${queryString}` : pathname, { scroll: false })
  }, [pathname, router, searchParams])

  const handleCloseModal = useCallback(() => {
    sharedEmailRef.current = ''
    setPendingEmail('')
    setVerifyInitialCooldown(0)
    closeAuthModal()
    clearUnlockSearchParams()
  }, [clearUnlockSearchParams, closeAuthModal])

  // Cross-tab auto-close: close automatically only after another tab authenticated and synced QueryCache.
  // Never fires during local Sign In / Verify OTP / OAuth submissions in this tab.
  useEffect(() => {
    if (!isOpen || !isUnlocked || !crossTabAuthSignalRef.current) {
      return
    }
    crossTabAuthSignalRef.current = false
    handleCloseModal()
  }, [handleCloseModal, isOpen, isUnlocked])

  const completeAuthRedirect = useCallback(() => {
    const stayOnSystemStatus = pendingRedirectPath === APP_ROUTES.systemStatus && pathname === APP_ROUTES.systemStatus
    const redirectTarget = stayOnSystemStatus ? null : normalizeAuthRedirectPath(pendingRedirectPath)

    crossTabAuthSignalRef.current = false
    sharedEmailRef.current = ''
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
    sharedEmailRef.current = normalizedEmail
    setPendingEmail(normalizedEmail)
    setVerifyInitialCooldown(initialCooldown)
    setView('verify')
  }, [])

  const handleSwitchToForgot = useCallback((email: string) => {
    sharedEmailRef.current = email
    setView('forgot')
  }, [])

  const handleRequireVerification = useCallback(
    (email: string) => {
      openVerificationView(email, 0)
    },
    [openVerificationView],
  )

  const handleRegistered = useCallback(
    (email: string) => {
      openVerificationView(email, RESEND_COOLDOWN_SECONDS)
    },
    [openVerificationView],
  )

  const handleBackToSignIn = useCallback(() => {
    setView('signin')
  }, [])

  const isPrimaryView = view === 'signin' || view === 'signup'

  return (
    <Dialog open={isOpen} onOpenChange={(open) => (open ? openAuthModal() : handleCloseModal())}>
      <DialogContent
        data-testid="auth-dialog"
        data-ph-no-capture="true"
        closeLabel={t('closeDialog')}
        className="max-h-[92dvh] w-[calc(100vw-1.5rem)] overflow-y-auto scrollbar-gutter-stable p-5 sm:max-w-[440px] sm:p-6"
      >
        <DialogHeader className="items-center space-y-1 px-6 text-center">
          {!isPrimaryView ? (
            <Button
              type="button"
              variant="link"
              size="inline"
              onClick={handleBackToSignIn}
              className="mb-1 self-start gap-1.5 text-muted-foreground hover:text-foreground hover:no-underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('backToSignIn')}
            </Button>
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

        {/* Radix Tabs Mode Switch: Sign In | Sign Up */}
        {isPrimaryView ? (
          <Tabs value={view} onValueChange={(nextValue) => setView(nextValue as 'signin' | 'signup')}>
            <TabsList aria-label={t('modeSwitchAria')} className="grid w-full grid-cols-2">
              <TabsTrigger value="signin" data-testid="auth-tab-signin">
                {t('tabs.signIn')}
              </TabsTrigger>
              <TabsTrigger value="signup" data-testid="auth-tab-signup">
                {t('tabs.signUp')}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="signin" className="mt-4">
              <AuthSignInForm
                initialEmail={sharedEmailRef.current}
                showLocalDevDemoBox={showLocalDevDemoBox}
                onEmailChange={handleEmailChange}
                onSwitchToForgot={handleSwitchToForgot}
                onRequireVerification={handleRequireVerification}
                onAuthenticated={completeAuthRedirect}
              />
            </TabsContent>

            <TabsContent value="signup" className="mt-4">
              <AuthSignUpForm
                initialEmail={sharedEmailRef.current}
                locale={locale}
                onEmailChange={handleEmailChange}
                onRegistered={handleRegistered}
              />
            </TabsContent>
          </Tabs>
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
            initialEmail={sharedEmailRef.current}
            locale={locale}
            onEmailChange={handleEmailChange}
            onBackToSignIn={handleBackToSignIn}
          />
        ) : null}

        {isPrimaryView ? (
          <SocialAuthDivider
            socialAuthSlot={socialAuthSlot}
            oauthProviders={capabilities?.oauthProviders}
            redirectPath={pendingRedirectPath ? normalizeAuthRedirectPath(pendingRedirectPath) : undefined}
            locale={locale}
            authError={searchParams.get(AUTH_REDIRECT_QUERY_PARAMS.authError)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
