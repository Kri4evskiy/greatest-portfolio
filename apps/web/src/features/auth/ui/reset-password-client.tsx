'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { PasswordSchema } from '@repo/shared-schemas'
import { Button, Input } from '@repo/ui'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { useRouter } from '@/shared/i18n/navigation'
import { useUIActions } from '@/shared/store/use-ui-store'
import { useResetPasswordMutation } from '../queries/use-visitor-profile'
import { PasswordStrengthMeter } from './password-strength-meter'

export function ResetPasswordClient() {
  const t = useTranslations('AuthPages.resetPassword')
  const searchParams = useSearchParams()
  const router = useRouter()
  const { openAuthModal } = useUIActions()
  const resetMutation = useResetPasswordMutation()

  const [token, setToken] = useState<string | null>(null)
  const [tokenChecked, setTokenChecked] = useState(false)
  const [completed, setCompleted] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const capturedRef = useRef(false)

  useEffect(() => {
    if (capturedRef.current) {
      return
    }
    capturedRef.current = true
    const rawToken = searchParams.get('token')?.trim() ?? ''

    // Immediately scrub sensitive reset token from browser URL & Referer history
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname)
    }

    setToken(rawToken.length >= 16 ? rawToken : null)
    setTokenChecked(true)
  }, [searchParams])

  const schema = useMemo(
    () =>
      z
        .object({
          newPassword: PasswordSchema,
          confirmPassword: z.string().min(1, t('confirmRequired')),
        })
        .refine((values) => values.newPassword === values.confirmPassword, {
          message: t('passwordMismatch'),
          path: ['confirmPassword'],
        }),
    [t],
  )

  const form = useForm<{ newPassword: string; confirmPassword: string }>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  })

  const newPasswordValue = useWatch({ control: form.control, name: 'newPassword' }) ?? ''
  const confirmPasswordValue = useWatch({ control: form.control, name: 'confirmPassword' }) ?? ''
  const passwordsMatchValid =
    newPasswordValue.length >= 5 && confirmPasswordValue.length >= 5 && newPasswordValue === confirmPasswordValue
  const matchedPasswordRingClass = passwordsMatchValid
    ? 'border-success focus-visible:border-success focus-visible:ring-success/30'
    : ''
  const passwordStrengthLabels = useMemo(
    () => ({
      weak: t('passwordStrength.weak'),
      medium: t('passwordStrength.medium'),
      strong: t('passwordStrength.strong'),
    }),
    [t],
  )

  const onSubmit = async (values: { newPassword: string; confirmPassword: string }) => {
    if (!token || resetMutation.isPending) {
      return
    }
    resetMutation.reset()
    try {
      await resetMutation.mutateAsync({ token, newPassword: values.newPassword })
      setCompleted(true)
    } catch {
      // Displayed via resetMutation.error
    }
  }

  return (
    <div
      data-ph-no-capture="true"
      className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center px-4 py-16"
    >
      <div className="w-full rounded-2xl border border-border/70 bg-card p-6 shadow-xs sm:p-8">
        {!tokenChecked ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : completed ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-success" />
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold tracking-tight">{t('successTitle')}</h1>
              <p className="text-xs leading-relaxed text-muted-foreground">{t('successSubtitle')}</p>
            </div>
            <Button
              type="button"
              onClick={() => {
                router.push(APP_ROUTES.home)
                openAuthModal(APP_ROUTES.knowledgeBase, 'signin')
              }}
              className="w-full"
            >
              {t('signInNow')}
            </Button>
          </div>
        ) : !token ? (
          <div className="space-y-4 text-center">
            <AlertCircle className="mx-auto h-7 w-7 text-destructive" />
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold tracking-tight">{t('invalidTitle')}</h1>
              <p className="text-xs leading-relaxed text-muted-foreground">{t('invalidSubtitle')}</p>
            </div>
            <Button type="button" variant="outline" onClick={() => router.push(APP_ROUTES.home)} className="w-full">
              {t('backHome')}
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold tracking-tight">{t('title')}</h1>
              <p className="text-xs leading-relaxed text-muted-foreground">{t('subtitle')}</p>
            </div>

            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="reset-new-password" className="text-xs font-medium">
                  {t('newPasswordLabel')}
                </label>
                <div className="relative">
                  <Input
                    id="reset-new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    disabled={resetMutation.isPending}
                    placeholder={t('newPasswordPlaceholder')}
                    className={`pr-9 transition-colors ${matchedPasswordRingClass}`}
                    {...form.register('newPassword')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <PasswordStrengthMeter password={newPasswordValue} labels={passwordStrengthLabels} />
                {form.formState.errors.newPassword ? (
                  <p className="text-xs text-destructive">{form.formState.errors.newPassword.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reset-confirm-password" className="text-xs font-medium">
                  {t('confirmPasswordLabel')}
                </label>
                <div className="relative">
                  <Input
                    id="reset-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    disabled={resetMutation.isPending}
                    placeholder={t('confirmPasswordPlaceholder')}
                    className={`pr-9 transition-colors ${matchedPasswordRingClass}`}
                    {...form.register('confirmPassword')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? t('hidePassword') : t('showPassword')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {form.formState.errors.confirmPassword ? (
                  <p className="text-xs text-destructive">{form.formState.errors.confirmPassword.message}</p>
                ) : null}
              </div>

              {resetMutation.error ? (
                <p
                  role="alert"
                  className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {resetMutation.error instanceof Error ? resetMutation.error.message : t('errorFallback')}
                </p>
              ) : null}

              <Button type="submit" disabled={resetMutation.isPending} className="w-full gap-2">
                {resetMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {resetMutation.isPending ? t('submitting') : t('submit')}
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
