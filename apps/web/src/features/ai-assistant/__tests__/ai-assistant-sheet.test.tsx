import { AI_CHAT_LIMITS, AI_PROVIDER_PROFILES, AI_STARTER_PROMPT_IDS, AI_TURNSTILE_ACTION } from '@repo/shared-schemas'
import { TooltipProvider } from '@repo/ui'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { setupServer } from 'msw/node'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactNode } from 'react'
import { createRef } from 'react'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { uiStore } from '@/shared/store/use-ui-store'
import enMessages from '../../../../messages/en/ai-assistant.json'
import { AiAssistantLoader } from '../ai-assistant-loader'
import { AI_CHAT_SESSION_STORAGE_KEY } from '../lib/ai-chat-session-storage'
import { AI_GATEWAY_ARTICLE_PATH, AiArchitectureInfoPopover } from '../ui/ai-architecture-info-popover'
import { AiAssistantSheet } from '../ui/ai-assistant-sheet'
import { AiTurnstileBridge, type AiTurnstileBridgeHandle } from '../ui/ai-turnstile-bridge'

const mockUsePathname = vi.fn(() => '/')

vi.mock('@/shared/i18n/navigation', () => ({
  usePathname: () => mockUsePathname(),
  Link: ({
    href,
    children,
    ...rest
  }: {
    href: string
    children: ReactNode
    className?: string
    onClick?: () => void
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

const server = setupServer()

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

afterEach(() => {
  server.resetHandlers()
  window.sessionStorage.clear()
  uiStore.getState().actions.closeAuthModal()
})

afterAll(() => {
  server.close()
})

function buildConfigResponse(overrides?: {
  remainingToday?: number
  mode?: 'live' | 'local-fallback'
  openRouterCooldownSeconds?: number
}) {
  const remainingToday = overrides?.remainingToday ?? 3
  const openRouterCooldownSeconds = overrides?.openRouterCooldownSeconds
  return {
    enabled: true,
    mode: overrides?.mode ?? 'live',
    defaultProvider: 'auto' as const,
    turnstileRequired: false,
    turnstileAction: AI_TURNSTILE_ACTION,
    providers: [
      {
        id: 'auto' as const,
        label: AI_PROVIDER_PROFILES.auto.label,
        available: true,
        isDefault: true,
        maxInputChars: AI_PROVIDER_PROFILES.auto.maxInputChars,
        maxOutputTokens: AI_PROVIDER_PROFILES.auto.maxOutputTokens,
        speedTier: AI_PROVIDER_PROFILES.auto.speedTier,
        modelHint: 'smart-fallback',
        descriptionKey: AI_PROVIDER_PROFILES.auto.descriptionKey,
      },
      {
        id: 'groq' as const,
        label: AI_PROVIDER_PROFILES.groq.label,
        available: true,
        isDefault: false,
        maxInputChars: AI_PROVIDER_PROFILES.groq.maxInputChars,
        maxOutputTokens: AI_PROVIDER_PROFILES.groq.maxOutputTokens,
        speedTier: AI_PROVIDER_PROFILES.groq.speedTier,
        modelHint: 'qwen/qwen3.8-27b',
        descriptionKey: AI_PROVIDER_PROFILES.groq.descriptionKey,
      },
      {
        id: 'openrouter' as const,
        label: AI_PROVIDER_PROFILES.openrouter.label,
        available: openRouterCooldownSeconds === undefined,
        ...(openRouterCooldownSeconds !== undefined
          ? { unavailableReason: 'cooldown' as const, cooldownRemainingSeconds: openRouterCooldownSeconds }
          : {}),
        isDefault: false,
        maxInputChars: AI_PROVIDER_PROFILES.openrouter.maxInputChars,
        maxOutputTokens: AI_PROVIDER_PROFILES.openrouter.maxOutputTokens,
        speedTier: AI_PROVIDER_PROFILES.openrouter.speedTier,
        modelHint: 'openrouter/free',
        descriptionKey: AI_PROVIDER_PROFILES.openrouter.descriptionKey,
      },
      {
        id: 'cloudflare' as const,
        label: AI_PROVIDER_PROFILES.cloudflare.label,
        available: true,
        isDefault: false,
        maxInputChars: AI_PROVIDER_PROFILES.cloudflare.maxInputChars,
        maxOutputTokens: AI_PROVIDER_PROFILES.cloudflare.maxOutputTokens,
        speedTier: AI_PROVIDER_PROFILES.cloudflare.speedTier,
        modelHint: '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
        descriptionKey: AI_PROVIDER_PROFILES.cloudflare.descriptionKey,
        privacyNoteKey: AI_PROVIDER_PROFILES.cloudflare.privacyNoteKey,
      },
      {
        id: 'nvidia-nim' as const,
        label: AI_PROVIDER_PROFILES['nvidia-nim'].label,
        available: false,
        isDefault: false,
        maxInputChars: AI_PROVIDER_PROFILES['nvidia-nim'].maxInputChars,
        maxOutputTokens: AI_PROVIDER_PROFILES['nvidia-nim'].maxOutputTokens,
        speedTier: AI_PROVIDER_PROFILES['nvidia-nim'].speedTier,
        modelHint: 'meta/llama-3.3-70b-instruct',
        descriptionKey: AI_PROVIDER_PROFILES['nvidia-nim'].descriptionKey,
        privacyNoteKey: AI_PROVIDER_PROFILES['nvidia-nim'].privacyNoteKey,
      },
      {
        id: 'local-fallback' as const,
        label: AI_PROVIDER_PROFILES['local-fallback'].label,
        available: true,
        isDefault: false,
        maxInputChars: AI_PROVIDER_PROFILES['local-fallback'].maxInputChars,
        maxOutputTokens: AI_PROVIDER_PROFILES['local-fallback'].maxOutputTokens,
        speedTier: AI_PROVIDER_PROFILES['local-fallback'].speedTier,
        modelHint: 'local-deterministic',
        descriptionKey: AI_PROVIDER_PROFILES['local-fallback'].descriptionKey,
      },
    ],
    starterPromptIds: [...AI_STARTER_PROMPT_IDS],
    limits: {
      minMessageLength: AI_CHAT_LIMITS.minMessageLength,
      defaultMaxMessageLength: AI_CHAT_LIMITS.defaultMaxMessageLength,
      absoluteMaxMessageLength: AI_CHAT_LIMITS.absoluteMaxMessageLength,
      maxHistoryMessages: AI_CHAT_LIMITS.maxHistoryMessages,
      maxHistoryItemLength: AI_CHAT_LIMITS.maxHistoryItemLength,
      burstPerMinute: AI_CHAT_LIMITS.burstPerMinute,
      guestDailyLimit: AI_CHAT_LIMITS.guestDailyLimit,
      userDailyLimit: AI_CHAT_LIMITS.userDailyLimit,
      userBonusOnLogin: AI_CHAT_LIMITS.userBonusOnLogin,
      globalDailyLimit: AI_CHAT_LIMITS.defaultGlobalDailyLimit,
    },
    quota: {
      role: 'GUEST' as const,
      usedToday: 3 - remainingToday,
      remainingToday,
      dailyLimit: 3,
      burstLimitPerMinute: 3,
      canUpgradeForMore: true,
      loginBonusRequests: 7,
      globalDegraded: false,
    },
  }
}

function createSseResponse(events: unknown[]): Response {
  const encoder = new TextEncoder()
  const payload = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')
  return new Response(encoder.encode(payload), {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
  })
}

function renderSheet() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <NextIntlClientProvider locale="en" messages={enMessages}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <AiAssistantSheet locale="en" isOpen onClose={() => undefined} />
        </TooltipProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  )
}

describe('AiAssistantSheet (MSW Integration)', () => {
  it('loads config, renders data-ph-no-capture textarea, opens info popover, and streams starter chip at 0 quota', async () => {
    server.use(
      http.get('http://localhost:3000/api/ai/config', () => HttpResponse.json(buildConfigResponse())),
      http.post('http://localhost:3000/api/ai/chat', () =>
        createSseResponse([
          {
            type: 'meta',
            requestId: 'req-cur-1',
            provider: 'local-fallback',
            model: 'curated-starter',
            source: 'curated',
            cached: true,
            degraded: false,
            citations: ['/architecture'],
            remainingToday: 3,
            dailyLimit: 3,
          },
          { type: 'delta', text: 'Grounded **19 ADRs** summary.' },
          {
            type: 'done',
            provider: 'local-fallback',
            model: 'curated-starter',
            source: 'curated',
            cached: true,
            degraded: false,
            citations: ['/architecture'],
            latencyMs: 3,
            remainingToday: 3,
            dailyLimit: 3,
          },
        ]),
      ),
    )

    renderSheet()

    expect(await screen.findByTestId('ai-quota-badge')).toHaveTextContent('3 / 3 today')
    expect(screen.getByTestId('ai-starter-zero-quota')).toHaveTextContent('0 quota')
    expect(screen.getByTestId('ai-chat-input')).toHaveAttribute('data-ph-no-capture', 'true')
    expect(screen.getByTestId('ai-chat-input')).toHaveAttribute('data-gramm', 'false')
    expect(screen.getByTestId('ai-char-counter')).toHaveTextContent('0/250')

    // Open (i) Info Popover
    fireEvent.click(screen.getByTestId('ai-provider-info-trigger'))
    expect(await screen.findByTestId('ai-provider-info-popover')).toHaveTextContent('250 chars')

    // Click starter chip -> shows live Thinking indicator briefly without flashing Offline/Local badge, then streams curated SSE answer
    fireEvent.click(screen.getByTestId('ai-starter-stack_overview'))
    expect(await screen.findByTestId('ai-thinking-indicator')).toHaveTextContent(/Thinking · 0\./)
    expect(screen.queryByText(enMessages.AiAssistant.sources.localFallback)).not.toBeInTheDocument()
    expect(await screen.findByText(/19 ADRs/)).toBeInTheDocument()
    expect(screen.getByTestId('ai-quota-badge')).toHaveTextContent('3 / 3 today')

    // Remaining unclicked quick prompts stay available inline below the answer (already-clicked starter & turn-1 0-quota label are hidden)
    expect(await screen.findByTestId('ai-followup-starters')).toBeInTheDocument()
    expect(screen.queryByTestId('ai-starter-zero-quota')).not.toBeInTheDocument()
    expect(screen.queryByTestId('ai-starter-stack_overview')).not.toBeInTheDocument()
    expect(screen.getByTestId('ai-starter-zero_dollar_cloud')).toBeInTheDocument()
  })

  it('keeps unified 250-char limit when Groq is selected via session state and shows upsell on 429', async () => {
    window.sessionStorage.setItem(
      AI_CHAT_SESSION_STORAGE_KEY,
      JSON.stringify({ messages: [], draft: 'Hello world', provider: 'groq' }),
    )

    server.use(
      http.get('http://localhost:3000/api/ai/config', () =>
        HttpResponse.json(buildConfigResponse({ remainingToday: 1 })),
      ),
      http.post('http://localhost:3000/api/ai/chat', () =>
        HttpResponse.json(
          { code: 'GUEST_DAILY_LIMIT_REACHED', message: 'Daily limit reached', quotaLimit: 3 },
          { status: 429, headers: { 'Retry-After': '3600' } },
        ),
      ),
    )

    renderSheet()

    await waitFor(() => {
      expect(screen.getByTestId('ai-char-counter')).toHaveTextContent('11/250')
    })

    fireEvent.click(screen.getByTestId('ai-send-button'))
    expect(await screen.findByTestId('ai-quota-upsell-card')).toBeInTheDocument()

    fireEvent.click(screen.getByTestId('ai-upsell-signin'))
    expect(uiStore.getState().isAuthModalOpen).toBe(true)
    expect(uiStore.getState().pendingRedirectPath).toBeNull()
  })

  it('shows Cloudflare privacy note, unified 250-char limit across providers, and falls back from unavailable nvidia-nim to auto', async () => {
    window.sessionStorage.setItem(
      AI_CHAT_SESSION_STORAGE_KEY,
      JSON.stringify({ messages: [], draft: 'Hello', provider: 'cloudflare' }),
    )
    server.use(http.get('http://localhost:3000/api/ai/config', () => HttpResponse.json(buildConfigResponse())))

    const first = renderSheet()
    await screen.findByTestId('ai-quota-badge')
    await waitFor(() => {
      expect(screen.getByTestId('ai-char-counter')).toHaveTextContent('5/250')
    })
    fireEvent.click(screen.getByTestId('ai-provider-info-trigger'))
    expect(await screen.findByTestId('ai-provider-info-popover')).toHaveTextContent(
      'Cloudflare Workers AI states prompts are not used for model training.',
    )
    first.unmount()

    window.sessionStorage.setItem(
      AI_CHAT_SESSION_STORAGE_KEY,
      JSON.stringify({ messages: [], draft: 'Hello', provider: 'openrouter' }),
    )
    const second = renderSheet()
    await screen.findByTestId('ai-quota-badge')
    await waitFor(() => {
      expect(screen.getByTestId('ai-char-counter')).toHaveTextContent('5/250')
    })
    second.unmount()

    window.sessionStorage.setItem(
      AI_CHAT_SESSION_STORAGE_KEY,
      JSON.stringify({ messages: [], draft: 'Hello', provider: 'nvidia-nim' }),
    )
    renderSheet()
    await screen.findByTestId('ai-quota-badge')
    await waitFor(() => {
      expect(screen.getByTestId('ai-provider-select')).toHaveTextContent('Auto (Smart Fallback)')
      expect(screen.getByTestId('ai-char-counter')).toHaveTextContent('5/250')
    })
  })

  it('opens model selector as non-modal Popover without locking body scroll and switches provider', async () => {
    server.use(http.get('http://localhost:3000/api/ai/config', () => HttpResponse.json(buildConfigResponse())))

    renderSheet()
    await screen.findByTestId('ai-quota-badge')

    fireEvent.click(screen.getByTestId('ai-provider-select'))
    expect(document.body.hasAttribute('data-scroll-locked')).toBe(false)
    expect(await screen.findByTestId('ai-provider-option-nvidia-nim')).toBeDisabled()
    expect(screen.getByTestId('ai-provider-option-groq')).toHaveTextContent('qwen/qwen3.8-27b')
    expect(screen.getByTestId('ai-provider-option-openrouter')).toHaveTextContent('openrouter/free')
    expect(screen.getByTestId('ai-provider-option-groq')).not.toHaveTextContent('250')

    // Keyboard ArrowDown moves focus across enabled listbox options
    const autoOption = screen.getByTestId('ai-provider-option-auto')
    autoOption.focus()
    fireEvent.keyDown(autoOption, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByTestId('ai-provider-option-groq'))

    fireEvent.click(screen.getByTestId('ai-provider-option-openrouter'))
    await waitFor(() => {
      expect(screen.getByTestId('ai-provider-select')).toHaveTextContent('OpenRouter · Free Pool')
      expect(screen.getByTestId('ai-char-counter')).toHaveTextContent('0/250')
    })
  })

  it('disables Send for punctuation-only or <3 char prompts and strips empty assistant stub on Stop', async () => {
    server.use(
      http.get('http://localhost:3000/api/ai/config', () => HttpResponse.json(buildConfigResponse())),
      http.post(
        'http://localhost:3000/api/ai/chat',
        ({ request }) =>
          new Promise<Response>((resolve) => {
            request.signal.addEventListener('abort', () => resolve(new Response(null, { status: 499 })), {
              once: true,
            })
          }),
      ),
    )

    renderSheet()
    await screen.findByTestId('ai-quota-badge')

    const input = screen.getByTestId('ai-chat-input')
    const sendBtn = screen.getByTestId('ai-send-button')

    fireEvent.change(input, { target: { value: '???' } })
    expect(sendBtn).toBeDisabled()
    fireEvent.change(input, { target: { value: 'hi' } })
    expect(sendBtn).toBeDisabled()

    fireEvent.change(input, { target: { value: 'CV?  ' } })
    expect(sendBtn).toBeEnabled()
    expect(screen.getByTestId('ai-char-counter')).toHaveTextContent('3/250')

    fireEvent.click(sendBtn)
    expect(await screen.findByTestId('ai-thinking-indicator')).toBeInTheDocument()

    // Stopping mid-thinking removes both the empty assistant stub and unanswered user turn, restoring text to draft
    fireEvent.click(screen.getByTestId('ai-stop-button'))
    await waitFor(() => {
      expect(screen.queryByTestId('ai-thinking-indicator')).not.toBeInTheDocument()
      expect(screen.queryByRole('log')).not.toBeInTheDocument()
      expect(screen.getByTestId('ai-chat-input')).toHaveValue('CV?')
    })
  })

  it('strips trailing unanswered user bubbles on session hydration and avoids duplicate Fallback badges on local-fallback', async () => {
    window.sessionStorage.setItem(
      AI_CHAT_SESSION_STORAGE_KEY,
      JSON.stringify({
        messages: [
          { id: 'u-1', role: 'user', content: 'Answered question' },
          {
            id: 'a-1',
            role: 'assistant',
            content: 'Offline reply',
            provider: 'local-fallback',
            source: 'local-fallback',
            degraded: true,
          },
          { id: 'u-orphan', role: 'user', content: 'Orphan unanswered question' },
        ],
        draft: '',
        provider: 'auto',
      }),
    )
    server.use(http.get('http://localhost:3000/api/ai/config', () => HttpResponse.json(buildConfigResponse())))

    renderSheet()
    await screen.findByTestId('ai-quota-badge')

    expect(screen.getByText('Answered question')).toBeInTheDocument()
    expect(screen.getByText('Offline reply')).toBeInTheDocument()
    expect(screen.queryByText('Orphan unanswered question')).not.toBeInTheDocument()
    expect(screen.getByText(enMessages.AiAssistant.sources.localFallback)).toBeInTheDocument()
    expect(screen.queryByText(enMessages.AiAssistant.providers.degradedBadge)).not.toBeInTheDocument()
  })

  it('renders AiTurnstileBridge container visibly (no display:none) and lazily renders widget on immediate requestToken', async () => {
    const callbacks: { onSuccess?: (token: string) => void } = {}
    const renderMock = vi.fn((_el: HTMLElement, opts: { callback: (token: string) => void }) => {
      callbacks.onSuccess = opts.callback
      return 'widget-123'
    })
    const executeMock = vi.fn(() => {
      callbacks.onSuccess?.('verified-cf-token')
    })
    const resetMock = vi.fn()
    const removeMock = vi.fn()
    window.turnstile = {
      render: renderMock,
      execute: executeMock,
      reset: resetMock,
      remove: removeMock,
    }

    const bridgeRef = createRef<AiTurnstileBridgeHandle>()
    const { unmount } = render(<AiTurnstileBridge ref={bridgeRef} siteKey="1x00000000000000000000AA" />)

    const container = screen.getByTestId('ai-turnstile-container')
    expect(container.className).not.toContain('hidden')
    expect(container).not.toHaveAttribute('aria-hidden', 'true')

    const token = await bridgeRef.current?.requestToken()
    expect(token).toBe('verified-cf-token')
    expect(renderMock).toHaveBeenCalledTimes(1)
    expect(executeMock).toHaveBeenCalledWith('widget-123')

    unmount()
    expect(removeMock).toHaveBeenCalledWith('widget-123')
    window.turnstile = undefined
  })

  it('cycles Tab and Shift+Tab inside the non-modal sheet without locking scroll and yields when a Popover is open', async () => {
    server.use(http.get('http://localhost:3000/api/ai/config', () => HttpResponse.json(buildConfigResponse())))

    const onClose = vi.fn()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <button type="button" data-testid="outside-page-button">
              Outside Page Action
            </button>
            <AiAssistantSheet locale="en" isOpen onClose={onClose} />
          </TooltipProvider>
        </QueryClientProvider>
      </NextIntlClientProvider>,
    )

    await screen.findByTestId('ai-quota-badge')
    expect(document.body.hasAttribute('data-scroll-locked')).toBe(false)

    // Initial focus moves into the textarea on desktop
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByTestId('ai-chat-input'))
    })

    const firstHeaderBtn = screen.getByTestId('ai-architecture-info-trigger')
    const infoBtn = screen.getByTestId('ai-provider-info-trigger')

    // Tab on the last enabled focusable wraps cleanly back to the first control ($0/mo Architecture button)
    infoBtn.focus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(firstHeaderBtn)

    // Shift+Tab on the first focusable wraps cleanly to the last enabled control (Info trigger while Send is disabled)
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(infoBtn)

    // Clicking the non-focusable sheet background focuses the sheet container (tabIndex=-1), and Tab enters the first control
    const sheet = screen.getByTestId('ai-assistant-sheet')
    sheet.focus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(firstHeaderBtn)

    // Deliberately clicking an outside page control on desktop keeps main-page Tab untouched
    const outsideBtn = screen.getByTestId('outside-page-button')
    outsideBtn.focus()
    const outsideTab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    window.dispatchEvent(outsideTab)
    expect(outsideTab.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(outsideBtn)

    // Opening the model Popover yields both Escape and Tab to Radix Popover
    fireEvent.click(screen.getByTestId('ai-provider-select'))
    expect(await screen.findByTestId('ai-provider-option-auto')).toBeInTheDocument()
    const popoverTab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    window.dispatchEvent(popoverTab)
    expect(popoverTab.defaultPrevented).toBe(false)

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('opens $0/mo Architecture Popover redirecting guests to AuthModal for the AI Gateway article and linking unlocked users directly', async () => {
    server.use(http.get('http://localhost:3000/api/ai/config', () => HttpResponse.json(buildConfigResponse())))

    const guestView = renderSheet()
    await screen.findByTestId('ai-quota-badge')

    fireEvent.click(screen.getByTestId('ai-architecture-info-trigger'))
    const popover = await screen.findByTestId('ai-architecture-info-popover')
    expect(popover).toHaveTextContent('Built on a $0/mo production stack')
    expect(popover).toHaveTextContent('250-char input')
    expect(screen.getByTestId('ai-assistant-sheet').className).toContain('rounded-t-2xl rounded-br-none rounded-bl-2xl')

    fireEvent.click(screen.getByTestId('ai-architecture-article-cta'))
    expect(uiStore.getState().isAuthModalOpen).toBe(true)
    expect(uiStore.getState().pendingRedirectPath).toBe(AI_GATEWAY_ARTICLE_PATH)
    guestView.unmount()

    const onCloseSheet = vi.fn()
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <TooltipProvider>
          <AiArchitectureInfoPopover isUnlocked onCloseSheet={onCloseSheet} />
        </TooltipProvider>
      </NextIntlClientProvider>,
    )

    fireEvent.click(screen.getByTestId('ai-architecture-info-trigger'))
    const directLink = await screen.findByTestId('ai-architecture-article-link')
    expect(directLink).toHaveAttribute('href', AI_GATEWAY_ARTICLE_PATH)
    fireEvent.click(directLink)
    expect(onCloseSheet).toHaveBeenCalledTimes(1)
  })

  it('mounts AiAssistantLoader FAB strictly on public pages and hides it on protected workspace routes', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const renderLoader = () =>
      render(
        <NextIntlClientProvider locale="en" messages={enMessages}>
          <QueryClientProvider client={queryClient}>
            <AiAssistantLoader locale="en" />
          </QueryClientProvider>
        </NextIntlClientProvider>,
      )

    for (const publicPath of ['/', '/architecture', '/cv', '/privacy']) {
      mockUsePathname.mockReturnValue(publicPath)
      const view = renderLoader()
      expect(screen.getByTestId('ai-assistant-fab')).toBeInTheDocument()
      view.unmount()
    }

    for (const protectedPath of [
      '/knowledge-base',
      '/knowledge-base/this-project/ai-gateway/provider-agnostic-ai-gateway-architecture-and-security',
      '/lab',
      '/lab/redis-playground',
      '/system-status',
      '/auth/verify-email',
    ]) {
      mockUsePathname.mockReturnValue(protectedPath)
      const view = renderLoader()
      expect(screen.queryByTestId('ai-assistant-fab')).not.toBeInTheDocument()
      view.unmount()
    }

    mockUsePathname.mockReturnValue('/')
  })

  it('distinguishes temporary provider cooldown (with warning badge and info icon) from permanently unconfigured Offline providers', async () => {
    server.use(
      http.get('http://localhost:3000/api/ai/config', () =>
        HttpResponse.json(buildConfigResponse({ openRouterCooldownSeconds: 42 })),
      ),
    )

    renderSheet()
    await screen.findByTestId('ai-quota-badge')

    fireEvent.click(screen.getByTestId('ai-provider-select'))
    const openRouterOption = await screen.findByTestId('ai-provider-option-openrouter')
    expect(openRouterOption).toBeDisabled()
    expect(openRouterOption).toHaveTextContent('Cooldown')
    expect(openRouterOption).toHaveTextContent('Resumes in ~42s')
    expect(screen.getByTestId('ai-provider-cooldown-info-openrouter')).toBeEnabled()

    const nvidiaOption = screen.getByTestId('ai-provider-option-nvidia-nim')
    expect(nvidiaOption).toBeDisabled()
    expect(nvidiaOption).toHaveTextContent('Offline')
    expect(screen.queryByTestId('ai-provider-cooldown-info-nvidia-nim')).not.toBeInTheDocument()
  })
})
