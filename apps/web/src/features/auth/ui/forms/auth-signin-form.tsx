'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { LoginSchema, NormalizedEmailSchema } from '@repo/shared-schemas'
import { Button, Input } from '@repo/ui'
import { Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRef } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { ApiClientError } from '@/shared/lib/api-client'
import { explorationStore } from '@/shared/store/use-exploration-store'
import { buildOnboardingSyncPayload } from '../../lib/onboarding-sync'
import { useLoginMutation } from '../../queries/use-visitor-profile'
import { LocalDevDemoBox } from '../local-dev-demo-box'
import { PasswordField } from '../password-field'

const SignInFormSchema = z.object({
  email: NormalizedEmailSchema,
  password: z.string().min(1, 'Password is required').max(128),
})
type SignInFormValues = z.infer<typeof SignInFormSchema>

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

  const form = useForm<SignInFormValues>({
    resolver: zodResolver(SignInFormSchema),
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
      await loginMutation.mutateAsync(
        LoginSchema.parse({
          email: values.email,
          password: values.password,
          ...(onboarding ? { onboarding } : {}),
        }),
      )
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

  return (
    <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-3.5" noValidate>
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
          {...emailField}
        />
        {form.formState.errors.email ? (
          <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="auth-signin-password" className="text-xs font-medium">
            {t('fields.password')}
          </label>
          <button
            type="button"
            onClick={() => onSwitchToForgot(form.getValues('email'))}
            className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            {t('forgotLink')}
          </button>
        </div>
        <PasswordField
          id="auth-signin-password"
          autoComplete="current-password"
          disabled={isBusy}
          placeholder={t('fields.passwordPlaceholder')}
          showPasswordLabel={t('fields.showPassword')}
          hidePasswordLabel={t('fields.hidePassword')}
          {...form.register('password')}
        />
        {form.formState.errors.password ? (
          <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
        ) : null}
      </div>

      {loginMutation.error ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {loginMutation.error instanceof Error ? loginMutation.error.message : t('errors.fallback')}
        </p>
      ) : null}

      <Button type="submit" data-testid="auth-signin-submit" disabled={isBusy} className="w-full gap-2">
        {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {isBusy ? t('actions.signingIn') : t('actions.signIn')}
      </Button>

      {/* Capability-Gated Local Dev / Demo Hint — strictly hidden in cloud production */}
      {showLocalDevDemoBox ? <LocalDevDemoBox disabled={isBusy} onFillCredentials={fillLocalDemoCredentials} /> : null}
    </form>
  )
}
