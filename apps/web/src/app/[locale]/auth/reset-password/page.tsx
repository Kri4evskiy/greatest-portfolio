import type { Metadata } from 'next'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import { Suspense } from 'react'
import { ResetPasswordClient } from '@/features/auth/ui/reset-password-client'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'

export const metadata: Metadata = {
  title: 'Reset Password',
  robots: { index: false, follow: false },
}

export default async function ResetPasswordPage() {
  const messages = await getMessages()
  const pageMessages = pickIntlMessages(messages, ['AuthPages'])

  return (
    <NextIntlClientProvider messages={pageMessages}>
      <Suspense fallback={null}>
        <ResetPasswordClient />
      </Suspense>
    </NextIntlClientProvider>
  )
}
