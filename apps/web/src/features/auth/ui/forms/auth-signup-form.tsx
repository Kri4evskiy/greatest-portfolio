'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { NormalizedEmailSchema, PasswordSchema, type SupportedLocale } from '@repo/shared-schemas'
import { Button, Input } from '@repo/ui'
import { Loader2, ShieldCheck } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useMemo, useRef } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { explorationStore } from '@/shared/store/use-exploration-store'
import { buildOnboardingSyncPayload } from '../../lib/onboarding-sync'
import { useRegisterMutation } from '../../queries/use-visitor-profile'
import { PasswordField } from '../password-field'
import { PasswordStrengthMeter } from '../password-strength-meter'

interface SignUpFormValues {
  email: string
  password: string
  confirmPassword: string
}

export interface AuthSignUpFormProps {
  readonly initialEmail: string
  readonly locale: SupportedLocale
  readonly onEmailChange: (email: string) => void
  readonly onRegistered: (normalizedEmail: string) => void
}

export function AuthSignUpForm({ initialEmail, locale, onEmailChange, onRegistered }: AuthSignUpFormProps) {
  const t = useTranslations('AuthModal')
  const registerMutation = useRegisterMutation()
  const inFlightRef = useRef(false)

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

  const form = useForm<SignUpFormValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { email: initialEmail, password: '', confirmPassword: '' },
  })

  const emailField = form.register('email', {
    onChange: (event: { target: { value: string } }) => onEmailChange(event.target.value),
  })

  const passwordValue = useWatch({ control: form.control, name: 'password' }) ?? ''
  const confirmPasswordValue = useWatch({ control: form.control, name: 'confirmPassword' }) ?? ''
  const passwordsMatchValid =
    passwordValue.length >= 5 && confirmPasswordValue.length >= 5 && passwordValue === confirmPasswordValue

  const passwordStrengthLabels = useMemo(
    () => ({
      weak: t('fields.passwordStrength.weak'),
      medium: t('fields.passwordStrength.medium'),
      strong: t('fields.passwordStrength.strong'),
    }),
    [t],
  )

  const handleSubmit = async (values: SignUpFormValues) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    registerMutation.reset()
    trackEvent(CLIENT_ANALYTICS_EVENTS.authSignUpSubmitted, { locale })

    try {
      const onboarding = buildOnboardingSyncPayload(explorationStore.getState().progress, 'pre_signup_merge')
      await registerMutation.mutateAsync({
        email: values.email,
        password: values.password,
        locale,
        ...(onboarding ? { onboarding } : {}),
      })
      onRegistered(values.email.trim().toLowerCase())
    } catch {
      // Displayed via registerMutation.error
    } finally {
      inFlightRef.current = false
    }
  }

  const isBusy = registerMutation.isPending

  return (
    <div className="space-y-3.5">
      {/* Privacy & Zero-Spam Notice — shown strictly on Sign Up */}
      <div
        data-testid="auth-privacy-notice"
        className="rounded-lg border border-border/70 bg-muted/35 p-3 text-xs leading-relaxed text-muted-foreground"
      >
        <div className="mb-1.5 flex items-center gap-1.5 font-medium text-foreground">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span>{t('privacyNotice.title')}</span>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-[11px] marker:text-muted-foreground/60">
          <li>{t('privacyNotice.onlyEmail')}</li>
          <li>{t('privacyNotice.zeroSpam')}</li>
          <li>{t('privacyNotice.minimalCookies')}</li>
        </ul>
      </div>

      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-3.5" noValidate>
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
            {...emailField}
          />
          {form.formState.errors.email ? (
            <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="auth-signup-password" className="text-xs font-medium">
            {t('fields.password')}
          </label>
          <PasswordField
            id="auth-signup-password"
            autoComplete="new-password"
            disabled={isBusy}
            placeholder={t('fields.newPasswordPlaceholder')}
            showPasswordLabel={t('fields.showPassword')}
            hidePasswordLabel={t('fields.hidePassword')}
            isMatchedValid={passwordsMatchValid}
            {...form.register('password')}
          />
          <PasswordStrengthMeter password={passwordValue} labels={passwordStrengthLabels} />
          {form.formState.errors.password ? (
            <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="auth-signup-confirm-password" className="text-xs font-medium">
            {t('fields.confirmPassword')}
          </label>
          <PasswordField
            id="auth-signup-confirm-password"
            autoComplete="new-password"
            disabled={isBusy}
            placeholder={t('fields.confirmPasswordPlaceholder')}
            showPasswordLabel={t('fields.showPassword')}
            hidePasswordLabel={t('fields.hidePassword')}
            isMatchedValid={passwordsMatchValid}
            {...form.register('confirmPassword')}
          />
          {form.formState.errors.confirmPassword ? (
            <p className="text-xs text-destructive">{form.formState.errors.confirmPassword.message}</p>
          ) : null}
        </div>

        {registerMutation.error ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {registerMutation.error instanceof Error ? registerMutation.error.message : t('errors.fallback')}
          </p>
        ) : null}

        <Button type="submit" data-testid="auth-signup-submit" disabled={isBusy} className="w-full gap-2">
          {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {isBusy ? t('actions.creatingAccount') : t('actions.createAccount')}
        </Button>
      </form>
    </div>
  )
}
