'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { createNormalizedEmailSchema, createSignInPasswordSchema } from '@repo/shared-schemas'
import { Button, Field, FieldError, FieldGroup, FieldLabel, Input, PasswordInput } from '@repo/ui'
import { Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useMemo, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { ApiClientError } from '@/shared/lib/api-client'
import { explorationStore } from '@/shared/store/use-exploration-store'
import { buildOnboardingSyncPayload } from '../../lib/onboarding-sync'
import { useLoginMutation } from '../../queries/use-visitor-profile'
import { LocalDevDemoBox } from '../local-dev-demo-box'

interface SignInFormValues {
  email: string
  password: string
}

export interface AuthSignInFormProps {
  readonly initialEmail: string
  readonly showLocalDevDemoBox: boolean
  readonly onEmailChange: (email: string) => void
  readonly onSwitchToForgot: (email: string) => void
  readonly onRequireVerification: (email: string) => void
  readonly onAuthenticated: () => void
}

export function AuthSignInForm({
  initialEmail,
  showLocalDevDemoBox,
  onEmailChange,
  onSwitchToForgot,
  onRequireVerification,
  onAuthenticated,
}: AuthSignInFormProps) {
  const t = useTranslations('AuthModal')
  const loginMutation = useLoginMutation()
  const inFlightRef = useRef(false)

  const signInSchema = useMemo(
    () =>
      z.object({
        email: createNormalizedEmailSchema({
          invalid: t('errors.emailInvalid'),
          tooLong: t('errors.emailTooLong'),
        }),
        password: createSignInPasswordSchema({
          required: t('errors.passwordRequired'),
          tooLong: t('errors.passwordTooLong'),
        }),
      }),
    [t],
  )

  const form = useForm<SignInFormValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: initialEmail, password: '' },
  })

  const emailField = form.register('email', {
    onChange: (event: { target: { value: string } }) => onEmailChange(event.target.value),
  })

  const handleSubmit = async (values: SignInFormValues) => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    loginMutation.reset()
    trackEvent(CLIENT_ANALYTICS_EVENTS.authLoginSubmitted, { mode: 'password' })

    try {
      const onboarding = buildOnboardingSyncPayload(explorationStore.getState().progress, 'web')
      await loginMutation.mutateAsync({
        email: values.email,
        password: values.password,
        ...(onboarding ? { onboarding } : {}),
      })
      onAuthenticated()
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 403 && error.code === 'EMAIL_NOT_VERIFIED') {
        onRequireVerification(values.email.trim().toLowerCase())
      }
    } finally {
      inFlightRef.current = false
    }
  }

  const fillLocalDemoCredentials = (email: string, password: string) => {
    form.setValue('email', email, { shouldValidate: true })
    form.setValue('password', password, { shouldValidate: true })
    onEmailChange(email)
  }

  const isBusy = loginMutation.isPending
  const emailError = form.formState.errors.email
  const passwordError = form.formState.errors.password

  return (
    <form onSubmit={form.handleSubmit(handleSubmit)} noValidate>
      <FieldGroup>
        <Field invalid={Boolean(emailError)}>
          <FieldLabel htmlFor="auth-signin-email">{t('fields.email')}</FieldLabel>
          <Input
            id="auth-signin-email"
            type="email"
            autoComplete="email"
            disabled={isBusy}
            aria-invalid={Boolean(emailError) || undefined}
            aria-describedby={emailError ? 'auth-signin-email-error' : undefined}
            placeholder={t('fields.emailPlaceholder')}
            {...emailField}
          />
          <FieldError id="auth-signin-email-error" errors={[emailError]} />
        </Field>

        <Field invalid={Boolean(passwordError)}>
          <div className="flex items-center justify-between">
            <FieldLabel htmlFor="auth-signin-password">{t('fields.password')}</FieldLabel>
            <Button
              type="button"
              variant="link"
              size="inline"
              onClick={() => onSwitchToForgot(form.getValues('email'))}
              className="text-[11px] text-muted-foreground hover:text-brand-accent"
            >
              {t('forgotLink')}
            </Button>
          </div>
          <PasswordInput
            id="auth-signin-password"
            autoComplete="current-password"
            disabled={isBusy}
            aria-invalid={Boolean(passwordError) || undefined}
            aria-describedby={passwordError ? 'auth-signin-password-error' : undefined}
            placeholder={t('fields.passwordPlaceholder')}
            showPasswordLabel={t('fields.showPassword')}
            hidePasswordLabel={t('fields.hidePassword')}
            {...form.register('password')}
          />
          <FieldError id="auth-signin-password-error" errors={[passwordError]} />
        </Field>

        {loginMutation.error ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {loginMutation.error instanceof Error ? loginMutation.error.message : t('errors.fallback')}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="accent"
          data-testid="auth-signin-submit"
          disabled={isBusy}
          className="w-full gap-2"
        >
          {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {isBusy ? t('actions.signingIn') : t('actions.signIn')}
        </Button>

        {/* Capability-Gated Local Dev / Demo Hint — strictly hidden in cloud production */}
        {showLocalDevDemoBox ? (
          <LocalDevDemoBox disabled={isBusy} onFillCredentials={fillLocalDemoCredentials} />
        ) : null}
      </FieldGroup>
    </form>
  )
}
