import '../globals.css'
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, SupportedLocaleEnum } from '@repo/shared-schemas'
import { TooltipProvider } from '@repo/ui'
import type { Metadata, Viewport } from 'next'
import { Inter, JetBrains_Mono, Lora } from 'next/font/google'
import { notFound } from 'next/navigation'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages, getTranslations } from 'next-intl/server'
import { type ReactNode, Suspense } from 'react'
import { AiAssistantLoader } from '@/features/ai-assistant/ai-assistant-loader'
import { AuthCrossTabSyncBridge } from '@/features/auth/auth-cross-tab-sync-bridge'
import { AuthModalLoader } from '@/features/auth/auth-modal-loader'
import { ObservabilityIdentityBridge } from '@/features/auth/observability-identity-bridge'
import { CommandPaletteLoader } from '@/features/search/command-palette-loader'
import { resolvePublicSiteUrl } from '@/shared/config/env'
import { pickIntlMessages } from '@/shared/i18n/pick-messages'
import { PALETTE_INIT_SCRIPT } from '@/shared/lib/palette'
import { buildOpenGraphMetadata, buildPageAlternates } from '@/shared/lib/seo'
import { PostHogProvider } from '@/shared/providers/posthog-provider'
import { QueryProvider } from '@/shared/providers/query-provider'
import { ThemeProvider } from '@/shared/providers/theme-provider'
import { WorkfolioFooter } from '@/widgets/footer/workfolio-footer'
import { WorkfolioHeader } from '@/widgets/header/workfolio-header'

const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-inter',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

const lora = Lora({
  subsets: ['latin', 'cyrillic'],
  style: ['italic'],
  weight: ['400', '500'],
  variable: '--font-lora',
  display: 'swap',
})

export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }))
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FAF8F5' },
    { media: '(prefers-color-scheme: dark)', color: '#121211' },
  ],
  colorScheme: 'light dark',
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  const resolvedLocale = parsed.success ? parsed.data : DEFAULT_LOCALE
  const t = await getTranslations({ locale: resolvedLocale, namespace: 'Metadata' })
  const title = t('title')
  const description = t('description')

  return {
    metadataBase: new URL(resolvePublicSiteUrl()),
    title,
    description,
    authors: [{ name: 'Stanislav Krychevskyi', url: 'https://github.com/Kri4evskiy' }],
    creator: 'Stanislav Krychevskyi',
    publisher: 'Stanislav Krychevskyi',
    verification: {
      google: 'H603de6CQVQrTxTCrVYBraRV-wuoT62sf3AsPoHYaBU',
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
        'max-video-preview': -1,
      },
    },
    alternates: buildPageAlternates('/', resolvedLocale),
    openGraph: buildOpenGraphMetadata({
      title,
      description,
      pathname: '/',
      locale: resolvedLocale,
      type: 'website',
    }),
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  }
}

export default async function LocaleRootLayout({
  children,
  params,
}: {
  children: ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const parsed = SupportedLocaleEnum.safeParse(locale)
  if (!parsed.success) {
    notFound()
  }

  const messages = await getMessages()
  const rootClientMessages = pickIntlMessages(messages, [
    'Header',
    'AuthModal',
    'KnowledgeBase',
    'ErrorPage',
    'AiAssistant',
  ])

  return (
    <html
      lang={parsed.data}
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${jetbrainsMono.variable} ${lora.variable}`}
      suppressHydrationWarning
    >
      <head>
        <link rel="describedby" href="/llms.txt" type="text/markdown" />
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: Static compile-time PALETTE_INIT_SCRIPT executed synchronously before first paint to prevent palette FOUC */}
        <script id="palette-init" dangerouslySetInnerHTML={{ __html: PALETTE_INIT_SCRIPT }} />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-background font-sans text-foreground antialiased selection:bg-primary selection:text-primary-foreground"
      >
        <NextIntlClientProvider locale={parsed.data} messages={rootClientMessages}>
          <ThemeProvider>
            <PostHogProvider>
              <QueryProvider>
                <AuthCrossTabSyncBridge />
                <ObservabilityIdentityBridge />
                <TooltipProvider delayDuration={300} skipDelayDuration={200}>
                  <div className="flex min-h-screen flex-col">
                    <WorkfolioHeader />
                    <Suspense fallback={null}>
                      <AuthModalLoader />
                    </Suspense>
                    <CommandPaletteLoader locale={parsed.data} />
                    <AiAssistantLoader locale={parsed.data} />
                    <main className="flex-1">{children}</main>
                    <WorkfolioFooter locale={parsed.data} />
                  </div>
                </TooltipProvider>
              </QueryProvider>
            </PostHogProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
