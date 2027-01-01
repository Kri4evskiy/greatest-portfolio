'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { AUTH_FIELD_LIMITS, createPasswordSchema } from '@repo/shared-schemas'
import { Button, Field, FieldError, FieldGroup, FieldLabel, PasswordInput } from '@repo/ui'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useRef, useState } from 'react'
import { type Control, type FieldErrors, type UseFormRegister, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { useRouter } from '@/shared/i18n/navigation'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { useUIActions } from '@/shared/store/use-ui-store'
import { useResetPasswordMutation } from '../queries/use-visitor-profile'
import { PasswordStrengthMeter } from './password-strength-meter'

interface ResetPasswordValues {
  newPassword: string
  confirmPassword: string
}

type ResetPasswordStep =
  | { readonly status: 'checking' }
  | { readonly status: 'invalid' }
  | { readonly status: 'ready'; readonly token: string }
  | { readonly status: 'completed' }

interface ResetPasswordFieldsProps {
  readonly control: Control<ResetPasswordValues>
  readonly register: UseFormRegister<ResetPasswordValues>
  readonly errors: FieldErrors<ResetPasswordValues>
  readonly disabled: boolean
  readonly newPasswordLabel: string
  readonly confirmPasswordLabel: string
  readonly newPasswordPlaceholder: string
  readonly confirmPasswordPlaceholder: string
  readonly showPasswordLabel: string
  readonly hidePasswordLabel: string
  readonly strengthLabels: { readonly weak: string; readonly medium: string; readonly strong: string }
}

/**
 * Isolated leaf subscriber: scopes `useWatch` strictly to password fields so header
 * and submit button stay untouched on every keystroke.
 */
function ResetPasswordFields({
  control,
  register,
  errors,
  disabled,
  newPasswordLabel,
  confirmPasswordLabel,
  newPasswordPlaceholder,
  confirmPasswordPlaceholder,
  showPasswordLabel,
  hidePasswordLabel,
  strengthLabels,
}: ResetPasswordFieldsProps) {
  const newPasswordValue = useWatch({ control, name: 'newPassword' }) ?? ''
  const confirmPasswordValue = useWatch({ control, name: 'confirmPassword' }) ?? ''
  const passwordsMatchValid =
    newPasswordValue.length >= AUTH_FIELD_LIMITS.passwordMinLength &&
    confirmPasswordValue.length >= AUTH_FIELD_LIMITS.passwordMinLength &&
    newPasswordValue === confirmPasswordValue

  const newPasswordError = errors.newPassword
  const confirmError = errors.confirmPassword

  return (
    <>
      <Field invalid={Boolean(newPasswordError)}>
        <FieldLabel htmlFor="reset-new-password">{newPasswordLabel}</FieldLabel>
        <PasswordInput
          id="reset-new-password"
          autoComplete="new-password"
          disabled={disabled}
          aria-invalid={Boolean(newPasswordError) || undefined}
          aria-describedby={newPasswordError ? 'reset-new-password-error' : undefined}
          placeholder={newPasswordPlaceholder}
          showPasswordLabel={showPasswordLabel}
          hidePasswordLabel={hidePasswordLabel}
          isValid={passwordsMatchValid}
          {...register('newPassword')}
        />
        <PasswordStrengthMeter password={newPasswordValue} labels={strengthLabels} />
        <FieldError id="reset-new-password-error" errors={[newPasswordError]} />
      </Field>

      <Field invalid={Boolean(confirmError)}>
        <FieldLabel htmlFor="reset-confirm-password">{confirmPasswordLabel}</FieldLabel>
        <PasswordInput
          id="reset-confirm-password"
          autoComplete="new-password"
          disabled={disabled}
          aria-invalid={Boolean(confirmError) || undefined}
          aria-describedby={confirmError ? 'reset-confirm-password-error' : undefined}
          placeholder={confirmPasswordPlaceholder}
          showPasswordLabel={showPasswordLabel}
          hidePasswordLabel={hidePasswordLabel}
          isValid={passwordsMatchValid}
          {...register('confirmPassword')}
        />
        <FieldError id="reset-confirm-password-error" errors={[confirmError]} />
      </Field>
    </>
  )
}

export function ResetPasswordClient() {
  const t = useTranslations('AuthPages.resetPassword')
  const searchParams = useSearchParams()
  const router = useRouter()
  const { openAuthModal } = useUIActions()
  const resetMutation = useResetPasswordMutation()

  const [step, setStep] = useState<ResetPasswordStep>({ status: 'checking' })
  const capturedRef = useRef(false)
  const inFlightRef = useRef(false)

  useEffect(() => {
    if (capturedRef.current) {
      return
    }
    capturedRef.current = true
    const rawToken = searchParams.get('token')?.trim() ?? ''

    // Immediately scrub sensitive reset token from browser URL & Referer history
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname)
    }

    setStep(rawToken.length >= 16 ? { status: 'ready', token: rawToken } : { status: 'invalid' })
  }, [searchParams])

  const schema = useMemo(
    () =>
      z
        .object({
          newPassword: createPasswordSchema({
            tooShort: t('passwordTooShort'),
            tooLong: t('passwordTooLong'),
          }),
          confirmPassword: z.string().min(1, t('confirmRequired')),
        })
        .refine((values) => values.newPassword === values.confirmPassword, {
          message: t('passwordMismatch'),
          path: ['confirmPassword'],
        }),
    [t],
  )

  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  })

  const passwordStrengthLabels = useMemo(
    () => ({
      weak: t('passwordStrength.weak'),
      medium: t('passwordStrength.medium'),
      strong: t('passwordStrength.strong'),
    }),
    [t],
  )

  const onSubmit = async (values: ResetPasswordValues) => {
    if (step.status !== 'ready' || inFlightRef.current || resetMutation.isPending) {
      return
    }
    inFlightRef.current = true
    resetMutation.reset()
    try {
      await resetMutation.mutateAsync({ token: step.token, newPassword: values.newPassword })
      setStep({ status: 'completed' })
    } catch {
      // Displayed via resetMutation.error
    } finally {
      inFlightRef.current = false
    }
  }

  return (
    <div
      data-ph-no-capture="true"
      className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center px-4 py-16"
    >
      <div className="w-full rounded-2xl border border-border/75 bg-surface-subtle/45 p-6 sm:p-8">
        {step.status === 'checking' ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-6 w-6 animate-spin text-brand-accent" />
          </div>
        ) : step.status === 'completed' ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-success" />
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold tracking-tight">{t('successTitle')}</h1>
              <p className="text-xs leading-relaxed text-muted-foreground">{t('successSubtitle')}</p>
            </div>
            <Button
              type="button"
              variant="accent"
              onClick={() => {
                router.push(APP_ROUTES.home)
                openAuthModal(APP_ROUTES.knowledgeBase, 'signin')
              }}
              className="w-full"
            >
              {t('signInNow')}
            </Button>
          </div>
        ) : step.status === 'invalid' ? (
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

            <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
              <FieldGroup>
                <ResetPasswordFields
                  control={form.control}
                  register={form.register}
                  errors={form.formState.errors}
                  disabled={resetMutation.isPending}
                  newPasswordLabel={t('newPasswordLabel')}
                  confirmPasswordLabel={t('confirmPasswordLabel')}
                  newPasswordPlaceholder={t('newPasswordPlaceholder')}
                  confirmPasswordPlaceholder={t('confirmPasswordPlaceholder')}
                  showPasswordLabel={t('showPassword')}
                  hidePasswordLabel={t('hidePassword')}
                  strengthLabels={passwordStrengthLabels}
                />

                {resetMutation.error ? (
                  <p
                    role="alert"
                    className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                  >
                    {resetMutation.error instanceof Error ? resetMutation.error.message : t('errorFallback')}
                  </p>
                ) : null}

                <Button type="submit" variant="accent" disabled={resetMutation.isPending} className="w-full gap-2">
                  {resetMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  {resetMutation.isPending ? t('submitting') : t('submit')}
                </Button>
              </FieldGroup>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
