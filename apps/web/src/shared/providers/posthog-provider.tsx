'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import posthog from 'posthog-js'
import { PostHogProvider as PHProvider } from 'posthog-js/react'
import { type ReactNode, Suspense, useEffect } from 'react'
import {
  isWebPosthogEnabled,
  POSTHOG_EU_UI_HOST,
  POSTHOG_INGEST_PROXY_PATH,
  resolvePublicPosthogKey,
} from '@/shared/config/posthog/posthog.config'
import { buildSafePageviewUrl, sanitizePosthogEvent } from '@/shared/lib/url-redaction'

let isPosthogInitialized = false

function ensurePosthogInitialized(): boolean {
  if (typeof window === 'undefined' || !isWebPosthogEnabled()) {
    return false
  }

  if (isPosthogInitialized) {
    return true
  }

  const key = resolvePublicPosthogKey()
  if (!key) {
    return false
  }

  posthog.init(key, {
    api_host: POSTHOG_INGEST_PROXY_PATH,
    ui_host: POSTHOG_EU_UI_HOST,
    person_profiles: 'identified_only',
    capture_pageview: false,
    capture_pageleave: true,
    session_recording: {
      maskAllInputs: true,
    },
    before_send: (event) => sanitizePosthogEvent(event),
  })

  isPosthogInitialized = true
  return true
}

function PostHogPageView(): null {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    if (!pathname || !ensurePosthogInitialized()) {
      return
    }

    const currentUrl = buildSafePageviewUrl(window.location.origin, pathname, searchParams.toString())
    posthog.capture('$pageview', { $current_url: currentUrl })
  }, [pathname, searchParams])

  return null
}

export function PostHogProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    ensurePosthogInitialized()
  }, [])

  return (
    <PHProvider client={posthog}>
      <Suspense fallback={null}>
        <PostHogPageView />
      </Suspense>
      {children}
    </PHProvider>
  )
}
