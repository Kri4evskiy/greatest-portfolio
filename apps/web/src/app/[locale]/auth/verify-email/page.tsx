import type { Metadata } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import { Suspense } from 'react'
import { VerifyEmailClient } from '@/features/auth/ui/verify-email-client'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'

export const metadata: Metadata = {
  title: 'Verify Email',
  robots: { index: false, follow: false },
}

export default async function VerifyEmailPage() {
  const messages = await getMessages()
  const pageMessages = pickIntlMessages(messages, ['AuthPages'])

  return (
    <NextIntlClientProvider messages={pageMessages}>
      <Suspense fallback={null}>
        <VerifyEmailClient />
      </Suspense>
    </NextIntlClientProvider>
  )
}
