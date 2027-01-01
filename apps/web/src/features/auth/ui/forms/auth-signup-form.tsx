'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  AUTH_FIELD_LIMITS,
  createNormalizedEmailSchema,
  createPasswordSchema,
  type SupportedLocale,
} from '@repo/shared-schemas'
import { Button, Field, FieldError, FieldGroup, FieldLabel, Input, PasswordInput } from '@repo/ui'
import { Loader2, ShieldCheck } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useMemo, useRef } from 'react'
import { type Control, type FieldErrors, type UseFormRegister, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Link } from '@/shared/i18n/navigation'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { APP_ROUTES } from '@/shared/routes/app-routes'
import { explorationStore } from '@/shared/store/use-exploration-store'
import { buildOnboardingSyncPayload } from '../../lib/onboarding-sync'
import { useRegisterMutation } from '../../queries/use-visitor-profile'
import { PasswordStrengthMeter } from '../password-strength-meter'

interface SignUpFormValues {
  email: string
  password: string
  confirmPassword: string
}

interface SignUpPasswordFieldsProps {
  readonly control: Control<SignUpFormValues>
  readonly register: UseFormRegister<SignUpFormValues>
  readonly errors: FieldErrors<SignUpFormValues>
  readonly disabled: boolean
  readonly passwordLabel: string
  readonly confirmPasswordLabel: string
  readonly passwordPlaceholder: string
  readonly confirmPasswordPlaceholder: string
  readonly showPasswordLabel: string
  readonly hidePasswordLabel: string
  readonly strengthLabels: { readonly weak: string; readonly medium: string; readonly strong: string }
}

/**
 * Isolated leaf subscriber: `useWatch` runs strictly inside this component so typing
 * in Password / Confirm Password never re-renders Privacy Notice, Email, or Submit.
 */
function SignUpPasswordFields({
  control,
  register,
  errors,
  disabled,
  passwordLabel,
  confirmPasswordLabel,
  passwordPlaceholder,
  confirmPasswordPlaceholder,
  showPasswordLabel,
  hidePasswordLabel,
  strengthLabels,
}: SignUpPasswordFieldsProps) {
  const passwordValue = useWatch({ control, name: 'password' }) ?? ''
  const confirmPasswordValue = useWatch({ control, name: 'confirmPassword' }) ?? ''
  const passwordsMatchValid =
    passwordValue.length >= AUTH_FIELD_LIMITS.passwordMinLength &&
    confirmPasswordValue.length >= AUTH_FIELD_LIMITS.passwordMinLength &&
    passwordValue === confirmPasswordValue

  const passwordError = errors.password
  const confirmError = errors.confirmPassword

  return (
    <>
      <Field invalid={Boolean(passwordError)}>
        <FieldLabel htmlFor="auth-signup-password">{passwordLabel}</FieldLabel>
        <PasswordInput
          id="auth-signup-password"
          autoComplete="new-password"
          disabled={disabled}
          aria-invalid={Boolean(passwordError) || undefined}
          aria-describedby={passwordError ? 'auth-signup-password-error' : undefined}
          placeholder={passwordPlaceholder}
          showPasswordLabel={showPasswordLabel}
          hidePasswordLabel={hidePasswordLabel}
          isValid={passwordsMatchValid}
          {...register('password')}
        />
        <PasswordStrengthMeter password={passwordValue} labels={strengthLabels} />
        <FieldError id="auth-signup-password-error" errors={[passwordError]} />
      </Field>

      <Field invalid={Boolean(confirmError)}>
        <FieldLabel htmlFor="auth-signup-confirm-password">{confirmPasswordLabel}</FieldLabel>
        <PasswordInput
          id="auth-signup-confirm-password"
          autoComplete="new-password"
          disabled={disabled}
          aria-invalid={Boolean(confirmError) || undefined}
          aria-describedby={confirmError ? 'auth-signup-confirm-error' : undefined}
          placeholder={confirmPasswordPlaceholder}
          showPasswordLabel={showPasswordLabel}
          hidePasswordLabel={hidePasswordLabel}
          isValid={passwordsMatchValid}
          {...register('confirmPassword')}
        />
        <FieldError id="auth-signup-confirm-error" errors={[confirmError]} />
      </Field>
    </>
  )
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
          email: createNormalizedEmailSchema({
            invalid: t('errors.emailInvalid'),
            tooLong: t('errors.emailTooLong'),
          }),
          password: createPasswordSchema({
            tooShort: t('errors.passwordTooShort'),
            tooLong: t('errors.passwordTooLong'),
          }),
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
  const emailError = form.formState.errors.email

  return (
    <div className="space-y-3.5">
      {/* Privacy & Zero-Spam Notice — shown strictly on Sign Up */}
      <div
        data-testid="auth-privacy-notice"
        className="rounded-lg border border-border/70 bg-surface-subtle/60 p-3 text-xs leading-relaxed text-muted-foreground"
      >
        <div className="mb-1.5 flex items-center gap-1.5 font-medium text-foreground">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-brand-accent" />
          <span>{t('privacyNotice.title')}</span>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-[11px] marker:text-muted-foreground/60">
          <li>{t('privacyNotice.onlyEmail')}</li>
          <li>{t('privacyNotice.zeroSpam')}</li>
          <li>{t('privacyNotice.minimalCookies')}</li>
        </ul>
        <div className="mt-2 pl-5">
          <Link
            href={APP_ROUTES.privacy}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex text-[11px] font-medium text-foreground underline underline-offset-4 transition-colors hover:text-brand-accent"
          >
            {t('privacyNotice.policyLink')}
          </Link>
        </div>
      </div>

      <form onSubmit={form.handleSubmit(handleSubmit)} noValidate>
        <FieldGroup>
          <Field invalid={Boolean(emailError)}>
            <FieldLabel htmlFor="auth-signup-email">{t('fields.email')}</FieldLabel>
            <Input
              id="auth-signup-email"
              type="email"
              autoComplete="email"
              disabled={isBusy}
              aria-invalid={Boolean(emailError) || undefined}
              aria-describedby={emailError ? 'auth-signup-email-error' : undefined}
              placeholder={t('fields.emailPlaceholder')}
              {...emailField}
            />
            <FieldError id="auth-signup-email-error" errors={[emailError]} />
          </Field>

          <SignUpPasswordFields
            control={form.control}
            register={form.register}
            errors={form.formState.errors}
            disabled={isBusy}
            passwordLabel={t('fields.password')}
            confirmPasswordLabel={t('fields.confirmPassword')}
            passwordPlaceholder={t('fields.newPasswordPlaceholder')}
            confirmPasswordPlaceholder={t('fields.confirmPasswordPlaceholder')}
            showPasswordLabel={t('fields.showPassword')}
            hidePasswordLabel={t('fields.hidePassword')}
            strengthLabels={passwordStrengthLabels}
          />

          {registerMutation.error ? (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {registerMutation.error instanceof Error ? registerMutation.error.message : t('errors.fallback')}
            </p>
          ) : null}

          <Button
            type="submit"
            variant="accent"
            data-testid="auth-signup-submit"
            disabled={isBusy}
            className="w-full gap-2"
          >
            {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {isBusy ? t('actions.creatingAccount') : t('actions.createAccount')}
          </Button>
        </FieldGroup>
      </form>
    </div>
  )
}
