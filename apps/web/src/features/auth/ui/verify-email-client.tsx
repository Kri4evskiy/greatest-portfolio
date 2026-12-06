'use client'

import { Button } from '@repo/ui'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { useRouter } from '@/shared/i18n/navigation'
import { useUIActions } from '@/shared/store/use-ui-store'
import { useVerifyEmailMutation } from '../queries/use-visitor-profile'

type VerifyPageStatus = 'verifying' | 'success' | 'invalid'

export function VerifyEmailClient() {
  const t = useTranslations('AuthPages.verifyEmail')
  const searchParams = useSearchParams()
  const router = useRouter()
  const { openAuthModal } = useUIActions()
  const { mutateAsync: verifyEmail, error } = useVerifyEmailMutation()

  const [status, setStatus] = useState<VerifyPageStatus>('verifying')
  const attemptedRef = useRef(false)

  useEffect(() => {
    if (attemptedRef.current) {
      return
    }
    attemptedRef.current = true

    const token = searchParams.get('token')?.trim() ?? ''
    // Immediately scrub single-use verification token from browser URL & Referer history
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname)
    }

    if (token.length < 16) {
      setStatus('invalid')
      return
    }

    void verifyEmail({ token })
      .then(() => {
        setStatus('success')
        window.setTimeout(() => {
          router.replace(APP_ROUTES.knowledgeBase)
          router.refresh()
        }, 1200)
      })
      .catch(() => {
        setStatus('invalid')
      })
  }, [router, searchParams, verifyEmail])

  return (
    <div
      data-ph-no-capture="true"
      className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-16 text-center"
    >
      <div className="w-full rounded-2xl border border-border/70 bg-card p-6 shadow-xs sm:p-8">
        {status === 'verifying' ? (
          <div className="space-y-3">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" />
            <h1 className="text-lg font-semibold tracking-tight">{t('verifyingTitle')}</h1>
            <p className="text-xs leading-relaxed text-muted-foreground">{t('verifyingSubtitle')}</p>
          </div>
        ) : null}

        {status === 'success' ? (
          <div className="space-y-3">
            <CheckCircle2 className="mx-auto h-7 w-7 text-success" />
            <h1 className="text-lg font-semibold tracking-tight">{t('successTitle')}</h1>
            <p className="text-xs leading-relaxed text-muted-foreground">{t('successSubtitle')}</p>
          </div>
        ) : null}

        {status === 'invalid' ? (
          <div className="space-y-4">
            <AlertCircle className="mx-auto h-7 w-7 text-destructive" />
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold tracking-tight">{t('errorTitle')}</h1>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {error instanceof Error ? error.message : t('errorSubtitle')}
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
              <Button type="button" onClick={() => openAuthModal(APP_ROUTES.knowledgeBase, 'signin')}>
                {t('openSignIn')}
              </Button>
              <Button type="button" variant="outline" onClick={() => router.push(APP_ROUTES.home)}>
                {t('backHome')}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
