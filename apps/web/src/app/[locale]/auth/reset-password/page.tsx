import { DEFAULT_LOCALE, SUPPORTED_LOCALES, SupportedLocaleEnum } from '@repo/shared-schemas'
import type { Metadata } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import { Suspense } from 'react'
import { ResetPasswordClient } from '@/features/auth/ui/reset-password-client'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }))
}

export const metadata: Metadata = {
  title: 'Reset Password',
  robots: { index: false, follow: false },
}

export default async function ResetPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const messages = await getMessages({ locale: resolvedLocale })
  const pageMessages = pickIntlMessages(messages, ['AuthPages'])

  return (
    <NextIntlClientProvider locale={resolvedLocale} messages={pageMessages}>
      <Suspense fallback={null}>
        <ResetPasswordClient />
      </Suspense>
    </NextIntlClientProvider>
  )
}
