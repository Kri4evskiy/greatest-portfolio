'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { createNormalizedEmailSchema, type SupportedLocale } from '@repo/shared-schemas'
import { Button, Field, FieldError, FieldGroup, FieldLabel, Input } from '@repo/ui'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { CLIENT_ANALYTICS_EVENTS, trackEvent } from '@/shared/lib/analytics'
import { useForgotPasswordMutation } from '../../queries/use-visitor-profile'

interface ForgotFormValues {
  email: string
}

export interface AuthForgotFormProps {
  readonly initialEmail: string
  readonly locale: SupportedLocale
  readonly onEmailChange: (email: string) => void
  readonly onBackToSignIn: () => void
}

export function AuthForgotForm({ initialEmail, locale, onEmailChange, onBackToSignIn }: AuthForgotFormProps) {
  const t = useTranslations('AuthModal')
  const forgotMutation = useForgotPasswordMutation()
  const [forgotSent, setForgotSent] = useState(false)
  const inFlightRef = useRef(false)

  const forgotSchema = useMemo(
    () =>
      z.object({
        email: createNormalizedEmailSchema({
          invalid: t('errors.emailInvalid'),
          tooLong: t('errors.emailTooLong'),
        }),
      }),
    [t],
  )

  const form = useForm<ForgotFormValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: initialEmail },
  })

  const emailField = form.register('email', {
    onChange: (event: { target: { value: string } }) => onEmailChange(event.target.value),
  })

  const handleSubmit = async (values: ForgotFormValues) => {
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

  if (forgotSent) {
    return (
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-surface-subtle/60 p-3.5 text-xs leading-relaxed text-foreground">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
          <span>{t('forgotSentNotice')}</span>
        </div>
        <Button type="button" variant="outline" onClick={onBackToSignIn} className="w-full">
          {t('backToSignIn')}
        </Button>
      </div>
    )
  }

  const emailError = form.formState.errors.email

  return (
    <form onSubmit={form.handleSubmit(handleSubmit)} noValidate>
      <FieldGroup>
        <Field invalid={Boolean(emailError)}>
          <FieldLabel htmlFor="auth-forgot-email">{t('fields.email')}</FieldLabel>
          <Input
            id="auth-forgot-email"
            type="email"
            autoComplete="email"
            disabled={forgotMutation.isPending}
            aria-invalid={Boolean(emailError) || undefined}
            aria-describedby={emailError ? 'auth-forgot-email-error' : undefined}
            placeholder={t('fields.emailPlaceholder')}
            {...emailField}
          />
          <FieldError id="auth-forgot-email-error" errors={[emailError]} />
        </Field>

        {forgotMutation.error ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {forgotMutation.error instanceof Error ? forgotMutation.error.message : t('errors.fallback')}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="accent"
          data-testid="auth-forgot-submit"
          disabled={forgotMutation.isPending}
          className="w-full gap-2"
        >
          {forgotMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {forgotMutation.isPending ? t('actions.sendingReset') : t('actions.sendResetLink')}
        </Button>
      </FieldGroup>
    </form>
  )
}
