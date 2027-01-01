'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { AUTH_FIELD_LIMITS, createOtpCodeSchema, type SupportedLocale } from '@repo/shared-schemas'
import { Button, Field, FieldError, FieldGroup, FieldLabel, Input } from '@repo/ui'
import { Loader2, MailCheck } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { useResendVerificationMutation, useVerifyEmailMutation } from '../../queries/use-visitor-profile'

export const OTP_RESEND_COOLDOWN_SECONDS = 60

interface VerifyOtpFormValues {
  code: string
}

export interface AuthVerifyOtpFormProps {
  readonly email: string
  readonly locale: SupportedLocale
  readonly initialCooldownSeconds: number
  readonly onVerified: () => void
}

export function AuthVerifyOtpForm({ email, locale, initialCooldownSeconds, onVerified }: AuthVerifyOtpFormProps) {
  const t = useTranslations('AuthModal')
  const verifyMutation = useVerifyEmailMutation()
  const resendMutation = useResendVerificationMutation()
  const [resendCooldown, setResendCooldown] = useState(initialCooldownSeconds)
  const inFlightRef = useRef(false)

  const verifyOtpSchema = useMemo(
    () =>
      z.object({
        code: createOtpCodeSchema(t('errors.otpInvalid')),
      }),
    [t],
  )

  const form = useForm<VerifyOtpFormValues>({
    resolver: zodResolver(verifyOtpSchema),
    defaultValues: { code: '' },
  })

  const isCoolingDown = resendCooldown > 0

  useEffect(() => {
    if (!isCoolingDown) {
      return undefined
    }
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [isCoolingDown])

  const handleSubmit = async (values: VerifyOtpFormValues) => {
    if (inFlightRef.current || !email) return
    inFlightRef.current = true
    verifyMutation.reset()

    try {
      await verifyMutation.mutateAsync({ email, code: values.code })
      onVerified()
    } catch {
      // Displayed via verifyMutation.error
    } finally {
      inFlightRef.current = false
    }
  }

  const handleResendCode = async () => {
    if (!email || resendCooldown > 0 || resendMutation.isPending) return
    resendMutation.reset()
    try {
      await resendMutation.mutateAsync({ email, locale })
      setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS)
    } catch {
      // Displayed via resendMutation.error
    }
  }

  const activeError = verifyMutation.error ?? resendMutation.error
  const codeError = form.formState.errors.code

  return (
    <form onSubmit={form.handleSubmit(handleSubmit)} noValidate>
      <FieldGroup className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-surface-subtle/60 p-3 text-xs text-muted-foreground">
          <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" />
          <span>{t('verifyHint')}</span>
        </div>

        <Field invalid={Boolean(codeError)}>
          <FieldLabel htmlFor="auth-verify-otp">{t('fields.otpCode')}</FieldLabel>
          <Input
            id="auth-verify-otp"
            data-testid="auth-verify-otp-input"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={AUTH_FIELD_LIMITS.otpLength}
            disabled={verifyMutation.isPending}
            aria-invalid={Boolean(codeError) || undefined}
            aria-describedby={codeError ? 'auth-verify-otp-error' : undefined}
            placeholder="000000"
            className="text-center font-mono text-lg tabular-nums tracking-[0.35em]"
            {...form.register('code')}
          />
          <FieldError id="auth-verify-otp-error" errors={[codeError]} />
        </Field>

        {activeError ? (
          <p
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {activeError instanceof Error ? activeError.message : t('errors.fallback')}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="accent"
          data-testid="auth-verify-submit"
          disabled={verifyMutation.isPending}
          className="w-full gap-2"
        >
          {verifyMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {verifyMutation.isPending ? t('actions.verifying') : t('actions.verifyEmail')}
        </Button>

        <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
          <span>{t('didNotReceiveCode')}</span>
          <Button
            type="button"
            variant="link"
            size="inline"
            data-testid="auth-resend-btn"
            disabled={resendCooldown > 0 || resendMutation.isPending}
            onClick={() => void handleResendCode()}
            className="text-brand-accent hover:text-brand-accent"
          >
            {resendCooldown > 0 ? t('actions.resendCooldown', { seconds: resendCooldown }) : t('actions.resendCode')}
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}
