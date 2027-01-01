'use client'

import { DEFAULT_LOCALE, SupportedLocaleEnum } from '@repo/shared-schemas'
import { Button } from '@repo/ui'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'
import { APP_ROUTES } from '@/shared/i18n/app-routes'
import { useRouter } from '@/shared/i18n/navigation'
import { useUIActions } from '@/shared/store/use-ui-store'
import { useVerifyEmailMutation } from '../queries/use-visitor-profile'

type VerifyPageStatus = 'verifying' | 'success' | 'invalid'

export function VerifyEmailClient() {
  const t = useTranslations('AuthPages.verifyEmail')
  const rawLocale = useLocale()
  const locale = SupportedLocaleEnum.safeParse(rawLocale).data ?? DEFAULT_LOCALE
  const searchParams = useSearchParams()
  const router = useRouter()
  const { openAuthModal } = useUIActions()
  const { mutateAsync: verifyEmail, error } = useVerifyEmailMutation()

  const [status, setStatus] = useState<VerifyPageStatus>('verifying')
  const attemptedRef = useRef(false)
  const redirectTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current)
      }
    }
  }, [])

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

    const localePrefix = locale === 'uk' ? '/ua' : locale === 'ru' ? '/ru' : ''
    const targetPath = `${localePrefix}${APP_ROUTES.knowledgeBase}`

    void verifyEmail({ token })
      .then(() => {
        setStatus('success')
        // Use full document navigation so the browser sends the freshly minted HttpOnly cookie
        // straight to Edge Proxy, bypassing any stale client-side Router Cache 307 redirect.
        redirectTimerRef.current = window.setTimeout(() => {
          redirectTimerRef.current = null
          window.location.replace(targetPath)
        }, 900)
      })
      .catch(() => {
        setStatus('invalid')
      })
  }, [locale, searchParams, verifyEmail])

  return (
    <div
      data-ph-no-capture="true"
      className="mx-auto flex min-h-[65vh] max-w-md flex-col items-center justify-center px-4 py-16 text-center"
    >
      <div className="w-full rounded-2xl border border-border/75 bg-surface-subtle/45 p-6 sm:p-8">
        {status === 'verifying' ? (
          <div className="space-y-3">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-brand-accent" />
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
              <Button type="button" variant="accent" onClick={() => openAuthModal(APP_ROUTES.knowledgeBase, 'signin')}>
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
