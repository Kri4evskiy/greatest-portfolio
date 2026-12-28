'use client'

import { AI_TURNSTILE_ACTION } from '@repo/shared-schemas'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react'

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const TURNSTILE_EXEC_TIMEOUT_MS = 12_000

interface TurnstileRenderOptions {
  sitekey: string
  action: string
  execution: 'execute' | 'render'
  appearance: 'interaction-only' | 'always' | 'execute'
  callback: (token: string) => void
  'error-callback': () => void
  'expired-callback': () => void
}

interface TurnstileGlobal {
  render: (container: HTMLElement, options: TurnstileRenderOptions) => string
  execute: (container: HTMLElement | string) => void
  reset: (widgetId?: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileGlobal | undefined
  }
}

export interface AiTurnstileBridgeHandle {
  requestToken: () => Promise<string>
}

// Module-level singleton prevents duplicate `<script>` injections across React StrictMode
// double-effects and repeated AI sheet open/close cycles.
let scriptLoadPromise: Promise<void> | null = null

function loadTurnstileScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Turnstile requires browser runtime'))
  }
  if (window.turnstile) {
    return Promise.resolve()
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise
  }

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SCRIPT_SRC}"]`)
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Turnstile script failed to load')), { once: true })
      return
    }

    const script = document.createElement('script')
    script.src = TURNSTILE_SCRIPT_SRC
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => {
      scriptLoadPromise = null
      reject(new Error('Turnstile script failed to load'))
    }
    document.head.appendChild(script)
  })

  return scriptLoadPromise
}

/**
 * Lazy-loaded invisible Cloudflare Turnstile bridge (`action: 'ai_chat'`).
 * Mounted strictly inside the opened AI sheet for anonymous `GUEST` sessions when
 * `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is configured and the backend requires Turnstile.
 */
export const AiTurnstileBridge = forwardRef<AiTurnstileBridgeHandle, { siteKey: string }>(function AiTurnstileBridge(
  { siteKey },
  ref,
) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const widgetIdRef = useRef<string | null>(null)
  const pendingRef = useRef<{
    resolve: (token: string) => void
    reject: (error: Error) => void
    timeoutId: ReturnType<typeof setTimeout>
  } | null>(null)

  const settlePendingError = useCallback((message: string) => {
    const pending = pendingRef.current
    if (!pending) {
      return
    }
    clearTimeout(pending.timeoutId)
    pendingRef.current = null
    pending.reject(new Error(message))
  }, [])

  const settlePendingSuccess = useCallback((token: string) => {
    const pending = pendingRef.current
    if (!pending) {
      return
    }
    clearTimeout(pending.timeoutId)
    pendingRef.current = null
    pending.resolve(token)
  }, [])

  const ensureWidgetRendered = useCallback((): string | null => {
    if (widgetIdRef.current) {
      return widgetIdRef.current
    }
    if (!containerRef.current || !window.turnstile) {
      return null
    }
    widgetIdRef.current = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      action: AI_TURNSTILE_ACTION,
      execution: 'execute',
      appearance: 'interaction-only',
      callback: (token) => {
        settlePendingSuccess(token)
      },
      'error-callback': () => {
        settlePendingError('Turnstile verification error')
      },
      'expired-callback': () => {
        settlePendingError('Turnstile token expired')
      },
    })
    return widgetIdRef.current
  }, [settlePendingError, settlePendingSuccess, siteKey])

  useEffect(() => {
    let active = true

    const init = async () => {
      try {
        await loadTurnstileScript()
      } catch {
        return
      }
      if (!active) {
        return
      }
      ensureWidgetRendered()
    }

    void init()

    return () => {
      active = false
      settlePendingError('Turnstile widget unmounted')
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current)
        } catch {
          // Ignore teardown errors
        }
        widgetIdRef.current = null
      }
    }
  }, [ensureWidgetRendered, settlePendingError])

  useImperativeHandle(ref, () => ({
    async requestToken(): Promise<string> {
      await loadTurnstileScript()
      const widgetId = ensureWidgetRendered()
      if (!window.turnstile || !widgetId) {
        throw new Error('Turnstile widget not ready')
      }

      settlePendingError('Superseded Turnstile verification')
      // Turnstile tokens are strictly single-use and expire after 300s; always reset before executing.
      try {
        window.turnstile.reset(widgetId)
      } catch {
        // Ignore reset failures before execute
      }

      return new Promise<string>((resolve, reject) => {
        const timeoutId = setTimeout(() => {
          settlePendingError('Turnstile verification timed out')
        }, TURNSTILE_EXEC_TIMEOUT_MS)
        pendingRef.current = { resolve, reject, timeoutId }
        try {
          window.turnstile?.execute(widgetId)
        } catch {
          settlePendingError('Turnstile execute failed')
        }
      })
    },
  }))

  // Never hide with `display: none` (`hidden`): in `appearance: 'interaction-only'`, Cloudflare stays
  // 0px tall when invisible and expands ONLY when a VPN/privacy browser requires an interactive checkbox.
  return <div ref={containerRef} data-testid="ai-turnstile-container" className="pb-2 empty:pb-0" />
})
