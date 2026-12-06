'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  ForgotPasswordSchema,
  LoginSchema,
  NormalizedEmailSchema,
  PasswordSchema,
  type SupportedLocale,
  SupportedLocaleEnum,
} from '@repo/shared-schemas'
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input } from '@repo/ui'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, MailCheck, ShieldCheck, Terminal } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { useSystemCapabilities } from '@/features/telemetry-stream/queries/use-system-observability'
import { useCachedAuth } from '@/shared/hooks/use-cached-auth'
import {
  APP_ROUTES,
  AUTH_REDIRECT_QUERY_PARAMS,
  isAuthRedirectTarget,
  normalizeAuthRedirectPath,
} from '@/shared/i18n/app-routes'
import { usePathname, useRouter } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { ApiClientError } from '@/shared/lib/api-client'
import { explorationStore } from '@/shared/store/use-exploration-store'
import {
  useAuthModalInitialTab,
  useIsAuthModalOpen,
  usePendingRedirectPath,
  useUIActions,
} from '@/shared/store/use-ui-store'
import { GithubIcon, GoogleIcon, TelegramIcon } from '@/shared/ui/brand-icons'
import { buildOnboardingSyncPayload } from './lib/onboarding-sync'
import {
  useForgotPasswordMutation,
  useLoginMutation,
  useRegisterMutation,
  useResendVerificationMutation,
  useVerifyEmailMutation,
} from './queries/use-visitor-profile'
import { PasswordStrengthMeter } from './ui/password-strength-meter'

type AuthModalView = 'signin' | 'signup' | 'verify' | 'forgot'

const RESEND_COOLDOWN_SECONDS = 60

const SignInFormSchema = z.object({
  email: NormalizedEmailSchema,
  password: z.string().min(1, 'Password is required').max(128),
})
type SignInFormValues = z.infer<typeof SignInFormSchema>

const VerifyOtpFormSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code'),
})
type VerifyOtpFormValues = z.infer<typeof VerifyOtpFormSchema>

const ForgotFormSchema = z.object({
  email: ForgotPasswordSchema.shape.email,
})
type ForgotFormValues = z.infer<typeof ForgotFormSchema>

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
  const [pendingEmail, setPendingEmail] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)
  const [forgotSent, setForgotSent] = useState(false)
  const [showSignInPassword, setShowSignInPassword] = useState(false)
  const [showSignUpPassword, setShowSignUpPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const inFlightRef = useRef(false)

  const registerMutation = useRegisterMutation()
  const loginMutation = useLoginMutation()
  const verifyMutation = useVerifyEmailMutation()
  const resendMutation = useResendVerificationMutation()
  const forgotMutation = useForgotPasswordMutation()

  const showLocalDevDemoBox = capabilities?.mode === 'development' || capabilities?.mode === 'demo'

  const signUpSchema = useMemo(
    () =>
      z
        .object({
          email: NormalizedEmailSchema,
          password: PasswordSchema,
          confirmPassword: z.string().min(1, t('errors.confirmRequired')),
        })
        .refine((values) => values.password === values.confirmPassword, {
          message: t('errors.passwordMismatch'),
          path: ['confirmPassword'],
        }),
    [t],
  )

  const signInForm = useForm<SignInFormValues>({
    resolver: zodResolver(SignInFormSchema),
    defaultValues: { email: '', password: '' },
  })

  const signUpForm = useForm<{ email: string; password: string; confirmPassword: string }>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { email: '', password: '', confirmPassword: '' },
  })

  const verifyForm = useForm<VerifyOtpFormValues>({
    resolver: zodResolver(VerifyOtpFormSchema),
    defaultValues: { code: '' },
  })

  const forgotForm = useForm<ForgotFormValues>({
    resolver: zodResolver(ForgotFormSchema),
    defaultValues: { email: '' },
  })

  const signUpPasswordValue = useWatch({ control: signUpForm.control, name: 'password' }) ?? ''
  const signUpConfirmPasswordValue = useWatch({ control: signUpForm.control, name: 'confirmPassword' }) ?? ''
  const signUpPasswordsMatchValid =
    signUpPasswordValue.length >= 5 &&
    signUpConfirmPasswordValue.length >= 5 &&
    signUpPasswordValue === signUpConfirmPasswordValue
  const matchedPasswordRingClass = signUpPasswordsMatchValid
    ? 'border-success focus-visible:border-success focus-visible:ring-success/30'
    : ''

  const passwordStrengthLabels = useMemo(
    () => ({
      weak: t('fields.passwordStrength.weak'),
      medium: t('fields.passwordStrength.medium'),
      strong: t('fields.passwordStrength.strong'),
    }),
    [t],
  )

  // Sync active tab when the modal opens with an explicit initial tab
  useEffect(() => {
    if (isOpen) {
      wasUnlockedOnOpenRef.current = isUnlockedRef.current
      setView(initialTab)
      setForgotSent(false)
    }
  }, [initialTab, isOpen])

  // 60-second resend countdown timer on the Verify Email view
  useEffect(() => {
    if (resendCooldown <= 0) {
      return undefined
    }
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendCooldown])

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

  const resetAllMutationErrors = useCallback(() => {
    registerMutation.reset()
    loginMutation.reset()
    verifyMutation.reset()
    resendMutation.reset()
    forgotMutation.reset()
  }, [forgotMutation, loginMutation, registerMutation, resendMutation, verifyMutation])

  const resetAllFormsAndVisibility = useCallback(() => {
    signInForm.reset({ email: '', password: '' })
    signUpForm.reset({ email: '', password: '', confirmPassword: '' })
    verifyForm.reset({ code: '' })
    forgotForm.reset({ email: '' })
    setShowSignInPassword(false)
    setShowSignUpPassword(false)
    setShowConfirmPassword(false)
    setPendingEmail('')
    setForgotSent(false)
  }, [forgotForm, signInForm, signUpForm, verifyForm])

  const handleCloseModal = useCallback(() => {
    resetAllMutationErrors()
    resetAllFormsAndVisibility()
    closeAuthModal()
    clearUnlockSearchParams()
  }, [clearUnlockSearchParams, closeAuthModal, resetAllFormsAndVisibility, resetAllMutationErrors])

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

    resetAllMutationErrors()
    resetAllFormsAndVisibility()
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
  }, [
    clearUnlockSearchParams,
    closeAuthModal,
    locale,
    pathname,
    pendingRedirectPath,
    resetAllFormsAndVisibility,
    resetAllMutationErrors,
    router,
  ])

  const switchView = (nextView: AuthModalView) => {
    // Carry over typed email across tabs while the modal stays open,
    // but always clear sensitive password inputs and reveal toggles.
    const currentEmail =
      view === 'signin'
        ? signInForm.getValues('email')
        : view === 'signup'
          ? signUpForm.getValues('email')
          : view === 'forgot'
            ? forgotForm.getValues('email')
            : pendingEmail

    resetAllMutationErrors()
    setForgotSent(false)
    setShowSignInPassword(false)
    setShowSignUpPassword(false)
    setShowConfirmPassword(false)

    if (nextView === 'signin') {
      signInForm.reset({ email: currentEmail, password: '' })
    } else if (nextView === 'signup') {
      signUpForm.reset({ email: currentEmail, password: '', confirmPassword: '' })
    } else if (nextView === 'forgot') {
      forgotForm.reset({ email: currentEmail })
    }

    setView(nextView)
  }

  const handleSignInSubmit = async (values: SignInFormValues) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    resetAllMutationErrors()
    trackEvent(CLIENT_ANALYTICS_EVENTS.authLoginSubmitted, { mode: 'password' })

    try {
      const onboarding = buildOnboardingSyncPayload(explorationStore.getState().progress, 'web')
      await loginMutation.mutateAsync(
        LoginSchema.parse({
          email: values.email,
          password: values.password,
          ...(onboarding ? { onboarding } : {}),
        }),
      )
      completeAuthRedirect()
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 403 && error.code === 'EMAIL_NOT_VERIFIED') {
        const normalized = values.email.trim().toLowerCase()
        setPendingEmail(normalized)
        verifyForm.reset({ code: '' })
        setView('verify')
      }
    } finally {
      inFlightRef.current = false
    }
  }

  const handleSignUpSubmit = async (values: { email: string; password: string; confirmPassword: string }) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    resetAllMutationErrors()
    trackEvent(CLIENT_ANALYTICS_EVENTS.authSignUpSubmitted, { locale })

    try {
      const onboarding = buildOnboardingSyncPayload(explorationStore.getState().progress, 'pre_signup_merge')
      await registerMutation.mutateAsync({
        email: values.email,
        password: values.password,
        locale,
        ...(onboarding ? { onboarding } : {}),
      })
      const normalized = values.email.trim().toLowerCase()
      setPendingEmail(normalized)
      verifyForm.reset({ code: '' })
      setResendCooldown(RESEND_COOLDOWN_SECONDS)
      setView('verify')
    } catch {
      // Displayed via registerMutation.error
    } finally {
      inFlightRef.current = false
    }
  }

  const handleVerifyOtpSubmit = async (values: VerifyOtpFormValues) => {
    if (inFlightRef.current || !pendingEmail) return
    inFlightRef.current = true
    verifyMutation.reset()

    try {
      await verifyMutation.mutateAsync({
        email: pendingEmail,
        code: values.code,
      })
      completeAuthRedirect()
    } catch {
      // Displayed via verifyMutation.error
    } finally {
      inFlightRef.current = false
    }
  }

  const handleResendCode = async () => {
    if (!pendingEmail || resendCooldown > 0 || resendMutation.isPending) return
    resendMutation.reset()
    try {
      await resendMutation.mutateAsync({ email: pendingEmail, locale })
      setResendCooldown(RESEND_COOLDOWN_SECONDS)
    } catch {
      // Displayed via resendMutation.error
    }
  }

  const handleForgotSubmit = async (values: ForgotFormValues) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    forgotMutation.reset()
    trackEvent(CLIENT_ANALYTICS_EVENTS.authPasswordResetRequested, { locale })

    try {
      await forgotMutation.mutateAsync({ email: values.email, locale })
      setForgotSent(true)
    } catch {
      // Displayed via forgotMutation.error
    } finally {
      inFlightRef.current = false
    }
  }

  const fillLocalDemoCredentials = (email: string, password: string) => {
    signInForm.setValue('email', email, { shouldValidate: true })
    signInForm.setValue('password', password, { shouldValidate: true })
  }

  const isPrimaryView = view === 'signin' || view === 'signup'
  const isBusy =
    loginMutation.isPending || registerMutation.isPending || verifyMutation.isPending || forgotMutation.isPending

  const activeError =
    (view === 'signin' ? loginMutation.error : null) ??
    (view === 'signup' ? registerMutation.error : null) ??
    (view === 'verify' ? (verifyMutation.error ?? resendMutation.error) : null) ??
    (view === 'forgot' ? forgotMutation.error : null)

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
              onClick={() => switchView('signin')}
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
              onClick={() => switchView('signin')}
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
              onClick={() => switchView('signup')}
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

        {/* Privacy & Zero-Spam Notice — shown strictly on Sign Up */}
        {view === 'signup' ? (
          <div
            data-testid="auth-privacy-notice"
            className="rounded-lg border border-border/70 bg-muted/35 p-3 text-xs leading-relaxed text-muted-foreground"
          >
            <div className="mb-1.5 flex items-center gap-1.5 font-medium text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span>{t('privacyNotice.title')}</span>
            </div>
            <ul className="space-y-1 pl-5 text-[11px] list-disc marker:text-muted-foreground/60">
              <li>{t('privacyNotice.onlyEmail')}</li>
              <li>{t('privacyNotice.zeroSpam')}</li>
              <li>{t('privacyNotice.minimalCookies')}</li>
            </ul>
          </div>
        ) : null}

        {/* SIGN IN FORM */}
        {view === 'signin' ? (
          <form onSubmit={signInForm.handleSubmit(handleSignInSubmit)} className="space-y-3.5" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="auth-signin-email" className="text-xs font-medium">
                {t('fields.email')}
              </label>
              <Input
                id="auth-signin-email"
                type="email"
                autoComplete="email"
                disabled={isBusy}
                placeholder={t('fields.emailPlaceholder')}
                {...signInForm.register('email')}
              />
              {signInForm.formState.errors.email ? (
                <p className="text-xs text-destructive">{signInForm.formState.errors.email.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="auth-signin-password" className="text-xs font-medium">
                  {t('fields.password')}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    forgotForm.setValue('email', signInForm.getValues('email'))
                    switchView('forgot')
                  }}
                  className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-primary"
                >
                  {t('forgotLink')}
                </button>
              </div>
              <div className="relative">
                <Input
                  id="auth-signin-password"
                  type={showSignInPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  disabled={isBusy}
                  placeholder={t('fields.passwordPlaceholder')}
                  className="pr-9"
                  {...signInForm.register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowSignInPassword((prev) => !prev)}
                  aria-label={showSignInPassword ? t('fields.hidePassword') : t('fields.showPassword')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showSignInPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {signInForm.formState.errors.password ? (
                <p className="text-xs text-destructive">{signInForm.formState.errors.password.message}</p>
              ) : null}
            </div>

            {activeError ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {activeError instanceof Error ? activeError.message : t('errors.fallback')}
              </p>
            ) : null}

            <Button type="submit" data-testid="auth-signin-submit" disabled={isBusy} className="w-full gap-2">
              {loginMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {loginMutation.isPending ? t('actions.signingIn') : t('actions.signIn')}
            </Button>

            {/* Capability-Gated Local Dev / Demo Hint — strictly hidden in cloud production */}
            {showLocalDevDemoBox ? (
              <div
                data-testid="auth-local-demo-box"
                className="rounded-lg border border-dashed border-border bg-muted/25 p-3 text-[11px] text-muted-foreground"
              >
                <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-foreground">
                  <Terminal className="h-3 w-3 text-primary" />
                  <span>{t('localDev.title')}</span>
                </div>
                <p className="mb-2 leading-relaxed">{t('localDev.hint')}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => fillLocalDemoCredentials('demo@workfolio.dev', 'WorkfolioDemo2026!')}
                    className="h-7 text-[11px]"
                  >
                    {t('localDev.fillUser')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => fillLocalDemoCredentials('admin@workfolio.dev', 'WorkfolioAdmin2026!')}
                    className="h-7 text-[11px]"
                  >
                    {t('localDev.fillAdmin')}
                  </Button>
                </div>
              </div>
            ) : null}
          </form>
        ) : null}

        {/* SIGN UP FORM */}
        {view === 'signup' ? (
          <form onSubmit={signUpForm.handleSubmit(handleSignUpSubmit)} className="space-y-3.5" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="auth-signup-email" className="text-xs font-medium">
                {t('fields.email')}
              </label>
              <Input
                id="auth-signup-email"
                type="email"
                autoComplete="email"
                disabled={isBusy}
                placeholder={t('fields.emailPlaceholder')}
                {...signUpForm.register('email')}
              />
              {signUpForm.formState.errors.email ? (
                <p className="text-xs text-destructive">{signUpForm.formState.errors.email.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-signup-password" className="text-xs font-medium">
                {t('fields.password')}
              </label>
              <div className="relative">
                <Input
                  id="auth-signup-password"
                  type={showSignUpPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  disabled={isBusy}
                  placeholder={t('fields.newPasswordPlaceholder')}
                  className={`pr-9 transition-colors ${matchedPasswordRingClass}`}
                  {...signUpForm.register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowSignUpPassword((prev) => !prev)}
                  aria-label={showSignUpPassword ? t('fields.hidePassword') : t('fields.showPassword')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showSignUpPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <PasswordStrengthMeter password={signUpPasswordValue} labels={passwordStrengthLabels} />
              {signUpForm.formState.errors.password ? (
                <p className="text-xs text-destructive">{signUpForm.formState.errors.password.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-signup-confirm-password" className="text-xs font-medium">
                {t('fields.confirmPassword')}
              </label>
              <div className="relative">
                <Input
                  id="auth-signup-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  disabled={isBusy}
                  placeholder={t('fields.confirmPasswordPlaceholder')}
                  className={`pr-9 transition-colors ${matchedPasswordRingClass}`}
                  {...signUpForm.register('confirmPassword')}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? t('fields.hidePassword') : t('fields.showPassword')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {signUpForm.formState.errors.confirmPassword ? (
                <p className="text-xs text-destructive">{signUpForm.formState.errors.confirmPassword.message}</p>
              ) : null}
            </div>

            {activeError ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {activeError instanceof Error ? activeError.message : t('errors.fallback')}
              </p>
            ) : null}

            <Button type="submit" data-testid="auth-signup-submit" disabled={isBusy} className="w-full gap-2">
              {registerMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {registerMutation.isPending ? t('actions.creatingAccount') : t('actions.createAccount')}
            </Button>
          </form>
        ) : null}

        {/* VERIFY EMAIL (6-DIGIT OTP) VIEW */}
        {view === 'verify' ? (
          <form onSubmit={verifyForm.handleSubmit(handleVerifyOtpSubmit)} className="space-y-4" noValidate>
            <div className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-muted/35 p-3 text-xs text-muted-foreground">
              <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>{t('verifyHint')}</span>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="auth-verify-otp" className="text-xs font-medium">
                {t('fields.otpCode')}
              </label>
              <Input
                id="auth-verify-otp"
                data-testid="auth-verify-otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                disabled={isBusy}
                placeholder="000000"
                className="text-center font-mono text-lg tracking-[0.35em]"
                {...verifyForm.register('code')}
              />
              {verifyForm.formState.errors.code ? (
                <p className="text-xs text-destructive">{verifyForm.formState.errors.code.message}</p>
              ) : null}
            </div>

            {activeError ? (
              <p
                role="alert"
                className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {activeError instanceof Error ? activeError.message : t('errors.fallback')}
              </p>
            ) : null}

            <Button type="submit" data-testid="auth-verify-submit" disabled={isBusy} className="w-full gap-2">
              {verifyMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {verifyMutation.isPending ? t('actions.verifying') : t('actions.verifyEmail')}
            </Button>

            <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
              <span>{t('didNotReceiveCode')}</span>
              <button
                type="button"
                data-testid="auth-resend-btn"
                disabled={resendCooldown > 0 || resendMutation.isPending}
                onClick={() => void handleResendCode()}
                className="font-medium text-primary transition-opacity hover:underline disabled:cursor-not-allowed disabled:opacity-50"
              >
                {resendCooldown > 0
                  ? t('actions.resendCooldown', { seconds: resendCooldown })
                  : t('actions.resendCode')}
              </button>
            </div>
          </form>
        ) : null}

        {/* FORGOT PASSWORD VIEW */}
        {view === 'forgot' ? (
          forgotSent ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-muted/35 p-3.5 text-xs leading-relaxed text-foreground">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>{t('forgotSentNotice')}</span>
              </div>
              <Button type="button" variant="outline" onClick={() => switchView('signin')} className="w-full">
                {t('backToSignIn')}
              </Button>
            </div>
          ) : (
            <form onSubmit={forgotForm.handleSubmit(handleForgotSubmit)} className="space-y-3.5" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="auth-forgot-email" className="text-xs font-medium">
                  {t('fields.email')}
                </label>
                <Input
                  id="auth-forgot-email"
                  type="email"
                  autoComplete="email"
                  disabled={isBusy}
                  placeholder={t('fields.emailPlaceholder')}
                  {...forgotForm.register('email')}
                />
                {forgotForm.formState.errors.email ? (
                  <p className="text-xs text-destructive">{forgotForm.formState.errors.email.message}</p>
                ) : null}
              </div>

              {activeError ? (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {activeError instanceof Error ? activeError.message : t('errors.fallback')}
                </p>
              ) : null}

              <Button type="submit" data-testid="auth-forgot-submit" disabled={isBusy} className="w-full gap-2">
                {forgotMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {forgotMutation.isPending ? t('actions.sendingReset') : t('actions.sendResetLink')}
              </Button>
            </form>
          )
        ) : null}

        {/* Social OAuth / Telegram section — Coming Soon preview until OAuth providers are wired */}
        {isPrimaryView ? (
          <div data-testid="auth-social-section" className="space-y-2.5 pt-1">
            <div className="relative flex items-center justify-center">
              <span aria-hidden="true" className="w-full border-t border-border/70" />
              <span className="inline-flex shrink-0 items-center gap-1.5 bg-surface-elevated px-2.5 text-[11px] text-muted-foreground">
                <span>{t('orContinueWith')}</span>
                {!socialAuthSlot ? (
                  <span className="rounded-xs border border-border/70 px-1 py-px font-mono text-[9px] uppercase tracking-wider text-muted-foreground/80">
                    {t('socialSoon')}
                  </span>
                ) : null}
              </span>
              <span aria-hidden="true" className="w-full border-t border-border/70" />
            </div>

            {socialAuthSlot ?? (
              <div className="grid grid-cols-3 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled
                  aria-disabled="true"
                  className="h-9 cursor-not-allowed gap-1.5 text-xs opacity-60"
                >
                  <GoogleIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Google</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled
                  aria-disabled="true"
                  className="h-9 cursor-not-allowed gap-1.5 text-xs opacity-60"
                >
                  <GithubIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>GitHub</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled
                  aria-disabled="true"
                  className="h-9 cursor-not-allowed gap-1.5 text-xs opacity-60"
                >
                  <TelegramIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Telegram</span>
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
