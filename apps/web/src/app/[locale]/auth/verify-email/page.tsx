import { DEFAULT_LOCALE, SUPPORTED_LOCALES, SupportedLocaleEnum } from '@repo/shared-schemas'
import type { Metadata } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import { Suspense } from 'react'
import { VerifyEmailClient } from '@/features/auth/ui/verify-email-client'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }))
}

export const metadata: Metadata = {
  title: 'Verify Email',
  robots: { index: false, follow: false },
}

export default async function VerifyEmailPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const messages = await getMessages({ locale: resolvedLocale })
  const pageMessages = pickIntlMessages(messages, ['AuthPages'])

  return (
    <NextIntlClientProvider locale={resolvedLocale} messages={pageMessages}>
      <Suspense fallback={null}>
        <VerifyEmailClient />
      </Suspense>
    </NextIntlClientProvider>
  )
}
