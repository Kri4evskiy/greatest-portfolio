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
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSystemCapabilities } from '@/shared/api/use-system-capabilities'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import { usePathname, useRouter } from '@/shared/i18n/navigation'
import {
  APP_ROUTES,
  AUTH_REDIRECT_QUERY_PARAMS,
  buildLocalizedPath,
  normalizeAuthRedirectPath,
} from '@/shared/routes/app-routes'
import {
  useAuthModalInitialTab,
  useIsAuthModalOpen,
  usePendingRedirectPath,
  useUIActions,
} from '@/shared/store/use-ui-store'
import { subscribeAuthSessionChange } from './lib/auth-cross-tab-sync'
import { buildCleanedAuthUrl } from './lib/auth-query-params'
import { AuthForgotForm } from './ui/forms/auth-forgot-form'
import { AuthSignInForm } from './ui/forms/auth-signin-form'
import { AuthSignUpForm } from './ui/forms/auth-signup-form'
import { AuthVerifyOtpForm, OTP_RESEND_COOLDOWN_SECONDS } from './ui/forms/auth-verify-otp-form'
import { SocialAuthDivider } from './ui/social-auth-divider'

type AuthModalView = 'signin' | 'signup' | 'verify' | 'forgot'

export function AuthModal() {
  const t = useTranslations('AuthModal')
  const rawLocale = useLocale()
  const locale: SupportedLocale = SupportedLocaleEnum.safeParse(rawLocale).data ?? 'en'
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const isOpen = useIsAuthModalOpen()
  const initialTab = useAuthModalInitialTab()
  const pendingRedirectPath = usePendingRedirectPath()
  const { closeAuthModal } = useUIActions()
  const { isUnlocked } = useCachedAuth()
  const { data: capabilities } = useSystemCapabilities()

  // Mutable ref tracks live email keystrokes with zero parent re-renders;
  // `carriedEmail` state is synced strictly inside view-switch handlers so JSX never reads `ref.current`.
  const sharedEmailRef = useRef('')
  const [carriedEmail, setCarriedEmail] = useState('')
  const [view, setView] = useState<AuthModalView>(initialTab)
  const [pendingEmail, setPendingEmail] = useState('')
  const [verifyInitialCooldown, setVerifyInitialCooldown] = useState(0)
  // Set strictly by BroadcastChannel events from OTHER tabs (never fires in the origin tab).
  const [crossTabAuthenticated, setCrossTabAuthenticated] = useState(false)

  // Synchronize active view when the modal opens or initialTab changes without an extra post-paint effect.
  const [prevOpenState, setPrevOpenState] = useState({ isOpen, initialTab })
  if (prevOpenState.isOpen !== isOpen || prevOpenState.initialTab !== initialTab) {
    setPrevOpenState({ isOpen, initialTab })
    if (isOpen) {
      setView(initialTab)
    }
    if (prevOpenState.isOpen !== isOpen) {
      setCrossTabAuthenticated(false)
    }
  }

  const showLocalDevDemoBox = capabilities?.mode === 'development' || capabilities?.mode === 'demo'

  const clearUnlockSearchParams = useCallback(() => {
    const cleanedUrl = buildCleanedAuthUrl(pathname, searchParams)
    if (cleanedUrl) {
      router.replace(cleanedUrl, { scroll: false })
    }
  }, [pathname, router, searchParams])

  const resetLocalModalState = useCallback(() => {
    sharedEmailRef.current = ''
    setCarriedEmail('')
    setPendingEmail('')
    setVerifyInitialCooldown(0)
    setCrossTabAuthenticated(false)
  }, [])

  const handleCloseModal = useCallback(() => {
    resetLocalModalState()
    closeAuthModal()
    clearUnlockSearchParams()
  }, [clearUnlockSearchParams, closeAuthModal, resetLocalModalState])

  // Listen strictly for auth sync broadcasts originating from OTHER tabs (e.g. Magic Link or OAuth popup)
  useEffect(() => {
    if (!isOpen) {
      return undefined
    }
    return subscribeAuthSessionChange((reason) => {
      if (reason !== 'logout') {
        setCrossTabAuthenticated(true)
      }
    })
  }, [isOpen])

  // Cross-tab auto-close: close automatically only after another tab authenticated and synced QueryCache.
  // Never fires during local Sign In / Verify OTP / OAuth submissions in this tab.
  useEffect(() => {
    if (!isOpen || !isUnlocked || !crossTabAuthenticated) {
      return
    }
    handleCloseModal()
  }, [crossTabAuthenticated, handleCloseModal, isOpen, isUnlocked])

  const handleEmailChange = (email: string) => {
    sharedEmailRef.current = email
  }

  const completeAuthRedirect = () => {
    const stayOnSystemStatus = pendingRedirectPath === APP_ROUTES.systemStatus && pathname === APP_ROUTES.systemStatus
    const redirectTarget = stayOnSystemStatus ? null : normalizeAuthRedirectPath(pendingRedirectPath)

    resetLocalModalState()
    closeAuthModal()

    if (redirectTarget) {
      // Full document navigation guarantees the browser sends the fresh HttpOnly cookie
      // straight to Edge Proxy, bypassing any stale client Router Cache 307 redirect.
      window.location.assign(buildLocalizedPath(redirectTarget, locale))
      return
    }

    clearUnlockSearchParams()
    router.refresh()
  }

  const openVerificationView = (normalizedEmail: string, initialCooldown: number) => {
    sharedEmailRef.current = normalizedEmail
    setCarriedEmail(normalizedEmail)
    setPendingEmail(normalizedEmail)
    setVerifyInitialCooldown(initialCooldown)
    setView('verify')
  }

  const handlePrimaryTabChange = (nextValue: string) => {
    setCarriedEmail(sharedEmailRef.current)
    setView(nextValue as 'signin' | 'signup')
  }

  const handleSwitchToForgot = (email: string) => {
    sharedEmailRef.current = email
    setCarriedEmail(email)
    setView('forgot')
  }

  const handleRequireVerification = (email: string) => {
    openVerificationView(email, 0)
  }

  const handleRegistered = (email: string) => {
    openVerificationView(email, OTP_RESEND_COOLDOWN_SECONDS)
  }

  const handleBackToSignIn = () => {
    setCarriedEmail(sharedEmailRef.current)
    setView('signin')
  }

  const isPrimaryView = view === 'signin' || view === 'signup'

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          handleCloseModal()
        }
      }}
    >
      <DialogContent
        data-testid="auth-dialog"
        data-ph-no-capture="true"
        closeLabel={t('closeDialog')}
        onInteractOutside={(event) => {
          if (view === 'verify') {
            event.preventDefault()
          }
        }}
        className="max-h-[92dvh] w-[calc(100vw-1.5rem)] overflow-y-auto scrollbar-gutter-stable p-5 sm:max-w-110 sm:p-6"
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
          <Tabs value={view} onValueChange={handlePrimaryTabChange}>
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
                initialEmail={carriedEmail}
                showLocalDevDemoBox={showLocalDevDemoBox}
                onEmailChange={handleEmailChange}
                onSwitchToForgot={handleSwitchToForgot}
                onRequireVerification={handleRequireVerification}
                onAuthenticated={completeAuthRedirect}
              />
            </TabsContent>

            <TabsContent value="signup" className="mt-4">
              <AuthSignUpForm
                initialEmail={carriedEmail}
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
            initialEmail={carriedEmail}
            locale={locale}
            onEmailChange={handleEmailChange}
            onBackToSignIn={handleBackToSignIn}
          />
        ) : null}

        {isPrimaryView ? (
          <SocialAuthDivider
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
