import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiClientError } from '@/shared/lib/api-client'
import { uiStore } from '@/shared/store/use-ui-store'
import enMessages from '../../../../messages/en/auth.json'

const {
  pushMock,
  replaceMock,
  refreshMock,
  registerMutateAsyncMock,
  loginMutateAsyncMock,
  verifyMutateAsyncMock,
  resendMutateAsyncMock,
  forgotMutateAsyncMock,
  capabilitiesModeRef,
  oauthProvidersRef,
  searchParamsRef,
} = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  refreshMock: vi.fn(),
  registerMutateAsyncMock: vi.fn(),
  loginMutateAsyncMock: vi.fn(),
  verifyMutateAsyncMock: vi.fn(),
  resendMutateAsyncMock: vi.fn(),
  forgotMutateAsyncMock: vi.fn(),
  capabilitiesModeRef: { current: 'production' as 'production' | 'development' | 'demo' },
  oauthProvidersRef: { current: { google: false, github: false, telegram: false } },
  searchParamsRef: { current: new URLSearchParams() },
}))

vi.mock('next/navigation', () => ({
  useSearchParams: () => searchParamsRef.current,
}))

vi.mock('@/shared/i18n/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, refresh: refreshMock }),
  usePathname: () => '/',
  Link: ({ children, href, ...props }: { children: ReactNode; href: string } & Record<string, unknown>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock('@/shared/api/use-system-capabilities', () => ({
  useSystemCapabilities: () => ({
    data: { mode: capabilitiesModeRef.current, oauthProviders: oauthProvidersRef.current },
  }),
}))

vi.mock('../queries/use-visitor-profile', () => ({
  useRegisterMutation: () => ({
    mutateAsync: registerMutateAsyncMock,
    reset: vi.fn(),
    isPending: false,
    error: null,
  }),
  useLoginMutation: () => ({
    mutateAsync: loginMutateAsyncMock,
    reset: vi.fn(),
    isPending: false,
    error: null,
  }),
  useVerifyEmailMutation: () => ({
    mutateAsync: verifyMutateAsyncMock,
    reset: vi.fn(),
    isPending: false,
    error: null,
  }),
  useResendVerificationMutation: () => ({
    mutateAsync: resendMutateAsyncMock,
    reset: vi.fn(),
    isPending: false,
    error: null,
  }),
  useForgotPasswordMutation: () => ({
    mutateAsync: forgotMutateAsyncMock,
    reset: vi.fn(),
    isPending: false,
    error: null,
  }),
}))

import { AuthModal } from '../auth-modal'

function renderWithProviders(ui: ReactNode, queryClient = new QueryClient()) {
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="en" messages={{ AuthModal: enMessages.AuthModal }}>
          {ui}
        </NextIntlClientProvider>
      </QueryClientProvider>,
    ),
  }
}

describe('AuthModal (Minimalist Sign In / Sign Up, Privacy Notice, Verify OTP & Capability-Gated Dev Box)', () => {
  beforeEach(() => {
    capabilitiesModeRef.current = 'production'
    oauthProvidersRef.current = { google: false, github: false, telegram: false }
    searchParamsRef.current = new URLSearchParams()
    uiStore.getState().actions.openAuthModal('/knowledge-base', 'signin')
  })

  afterEach(() => {
    vi.clearAllMocks()
    uiStore.getState().actions.closeAuthModal()
  })

  it('shows Privacy Notice strictly on Sign Up, renders live password strength meter, and accepts 5+ char passwords', async () => {
    renderWithProviders(<AuthModal />)

    // Privacy notice is hidden on Sign In; local dev box is hidden in production; Coming Soon OAuth buttons are rendered disabled
    expect(screen.queryByTestId('auth-privacy-notice')).toBeNull()
    expect(screen.queryByTestId('auth-local-demo-box')).toBeNull()
    expect(screen.getByTestId('auth-social-section')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Google' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'GitHub' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Telegram' })).toHaveProperty('disabled', true)

    // Type email on Sign In -> switches to Sign Up via Radix TabsTrigger (mousedown + click) and carries email over
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'reader@example.com' } })
    const signUpTab = screen.getByTestId('auth-tab-signup')
    fireEvent.mouseDown(signUpTab, { button: 0 })
    fireEvent.click(signUpTab)

    expect(screen.getByTestId('auth-privacy-notice')).toBeTruthy()
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('reader@example.com')

    // Always rendered on Sign Up (zero layout shift): 4 muted bars with empty label before typing
    const meter = screen.getByTestId('password-strength-meter')
    expect(meter).toHaveAttribute('data-strength', 'empty')
    expect(meter).toHaveAttribute('data-filled-bars', '0')

    // 1/4 red (Weak): 1 criterion (only digits, < 8 chars)
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: '12345' } })
    expect(meter).toHaveAttribute('data-strength', 'weak')
    expect(meter).toHaveAttribute('data-filled-bars', '1')

    // 2/4 red (Weak): 2 criteria (`a-z` + `0-9`, < 8 chars)
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'abc12' } })
    expect(meter).toHaveAttribute('data-strength', 'weak')
    expect(meter).toHaveAttribute('data-filled-bars', '2')

    // 2/4 orange (Medium): 3 criteria (`a-z` + `A-Z` + `0-9`, < 8 chars)
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Abc12' } })
    expect(meter).toHaveAttribute('data-strength', 'medium')
    expect(meter).toHaveAttribute('data-filled-bars', '2')

    // Anti-repetition guard: `1AaAaAaAaAaA` has no special char & only 3 unique chars -> stays Weak
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: '1AaAaAaAaAaA' } })
    expect(meter).toHaveAttribute('data-strength', 'weak')
    expect(meter).toHaveAttribute('data-filled-bars', '2')

    // 3/4 orange (Medium): 4 criteria (`len >= 8` + `a-z` + `A-Z` + `0-9`, no special char)
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } })
    expect(meter).toHaveAttribute('data-strength', 'medium')
    expect(meter).toHaveAttribute('data-filled-bars', '3')

    // 4/4 green (Strong): all 5 criteria (`len >= 8` + `a-z` + `A-Z` + `0-9` + special char)
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass99!' } })
    expect(meter).toHaveAttribute('data-strength', 'strong')
    expect(meter).toHaveAttribute('data-filled-bars', '4')

    // Mismatched confirm password is rejected client-side
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Different123' } })
    fireEvent.click(screen.getByTestId('auth-signup-submit'))

    await waitFor(() => {
      const errorAlert = screen.getByText('Passwords do not match')
      expect(errorAlert).toBeTruthy()
      expect(errorAlert).toHaveAttribute('role', 'alert')
      expect(screen.getByLabelText('Confirm password')).toHaveAttribute('aria-invalid', 'true')
    })
    expect(registerMutateAsyncMock).not.toHaveBeenCalled()

    // Submit with a simple 5-char password -> matching valid passwords highlight both inputs in green
    registerMutateAsyncMock.mockResolvedValueOnce({ ok: true, requiresEmailVerification: true, message: 'Sent' })
    const passwordInput = screen.getByLabelText('Password')
    const confirmInput = screen.getByLabelText('Confirm password')
    fireEvent.change(passwordInput, { target: { value: '12345' } })
    fireEvent.change(confirmInput, { target: { value: '12345' } })
    expect(passwordInput.className).toContain('border-success')
    expect(confirmInput.className).toContain('border-success')
    fireEvent.click(screen.getByTestId('auth-signup-submit'))

    await waitFor(() => {
      expect(registerMutateAsyncMock).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'reader@example.com',
          password: '12345',
          locale: 'en',
        }),
      )
      expect(screen.getByTestId('auth-verify-otp-input')).toBeTruthy()
      expect(screen.getByTestId('auth-resend-btn')).toHaveProperty('disabled', true)
    })
  })

  it('auto-switches to Verify Email when Sign In receives 403 EMAIL_NOT_VERIFIED and shows local dev autofill only in dev/demo mode', async () => {
    capabilitiesModeRef.current = 'development'
    renderWithProviders(<AuthModal />)

    // Local dev autofill box is shown in development mode
    expect(screen.getByTestId('auth-local-demo-box')).toBeTruthy()
    fireEvent.click(screen.getByText('Fill Demo User'))
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('demo@workfolio.dev')

    // Simulate 403 EMAIL_NOT_VERIFIED -> switches directly to Verify Email view
    loginMutateAsyncMock.mockRejectedValueOnce(new ApiClientError('Verify first', 403, 'req-1', 'EMAIL_NOT_VERIFIED'))
    fireEvent.click(screen.getByTestId('auth-signin-submit'))

    await waitFor(() => {
      expect(screen.getByTestId('auth-verify-otp-input')).toBeTruthy()
    })
  })

  it('preserves pendingRedirectPath during local Sign In even when QueryCache marks session unlocked before onAuthenticated resolves', async () => {
    const targetPath = '/knowledge-base/react/compiler/auto-memoization-rules'
    uiStore.getState().actions.openAuthModal(targetPath, 'signin')

    const assignSpy = vi.fn()
    const originalLocation = window.location
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, assign: assignSpy },
    })

    try {
      const { queryClient } = renderWithProviders(<AuthModal />)

      loginMutateAsyncMock.mockImplementationOnce(async () => {
        // Mirror real useLoginMutation.onSuccess -> applyAuthenticatedProfile() updating QueryCache synchronously
        queryClient.setQueryData(['auth', 'me'], {
          id: 'user-1',
          email: 'demo@workfolio.dev',
          displayName: 'Demo User',
          role: 'USER',
          visitorType: 'RECRUITER',
          emailVerified: true,
        })
        await Promise.resolve()
        return { role: 'USER' }
      })

      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'demo@workfolio.dev' } })
      fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'WorkfolioDemo2026!' } })
      fireEvent.click(screen.getByTestId('auth-signin-submit'))

      await waitFor(() => {
        expect(assignSpy).toHaveBeenCalledWith(targetPath)
      })
      expect(uiStore.getState().isAuthModalOpen).toBe(false)
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        value: originalLocation,
      })
    }
  })

  it('renders capability-gated Google & GitHub OAuth links, Demo Mode credential autofill, and authError banner', () => {
    capabilitiesModeRef.current = 'demo'
    oauthProvidersRef.current = { google: true, github: true, telegram: false }
    searchParamsRef.current = new URLSearchParams('authError=oauth_cancelled')

    renderWithProviders(<AuthModal />)

    // Demo mode exposes the local credential autofill box
    expect(screen.getByTestId('auth-local-demo-box')).toBeTruthy()
    fireEvent.click(screen.getByText('Fill Local Admin'))
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('admin@workfolio.dev')
    expect((screen.getByLabelText('Password') as HTMLInputElement).value).toBe('WorkfolioAdmin2026!')

    // Google & GitHub OAuth anchors point to the same-origin backend start routes with redirect & locale
    const googleLink = screen.getByTestId('auth-oauth-google')
    expect(googleLink.tagName).toBe('A')
    expect(googleLink.getAttribute('href')).toBe('/api/auth/oauth/google?redirect=%2Fknowledge-base&locale=en')

    const githubLink = screen.getByTestId('auth-oauth-github')
    expect(githubLink.tagName).toBe('A')
    expect(githubLink.getAttribute('href')).toBe('/api/auth/oauth/github?redirect=%2Fknowledge-base&locale=en')

    // OAuth callback error banner renders localized feedback
    const oauthAlert = screen.getByTestId('auth-oauth-error')
    expect(oauthAlert).toHaveAttribute('role', 'alert')
    expect(oauthAlert.textContent).toContain('cancelled')
  })

  it('carries typed email across Sign In -> Forgot Password -> Back to Sign In and strips auth query params on close', () => {
    searchParamsRef.current = new URLSearchParams('unlock=access&redirect=%2Fknowledge-base&utm_source=github')

    renderWithProviders(<AuthModal />)

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'architect@example.com' } })
    fireEvent.click(screen.getByText('Forgot password?'))
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('architect@example.com')

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'updated@example.com' } })
    fireEvent.click(screen.getByText('Back to Sign In'))
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('updated@example.com')

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(replaceMock).toHaveBeenCalledWith('/?utm_source=github', { scroll: false })
  })

  it('prevents accidental outside-click dismissal during OTP verification while still allowing explicit Close', async () => {
    renderWithProviders(<AuthModal />)

    // Transition into the verify view via 403 EMAIL_NOT_VERIFIED
    loginMutateAsyncMock.mockRejectedValueOnce(new ApiClientError('Verify first', 403, 'req-otp', 'EMAIL_NOT_VERIFIED'))
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'otp-user@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Secret123!' } })
    fireEvent.click(screen.getByTestId('auth-signin-submit'))

    await waitFor(() => {
      expect(screen.getByTestId('auth-verify-otp-input')).toBeTruthy()
    })

    // Clicking outside the dialog (e.g. refocusing the browser after copying the email code) must keep it open
    fireEvent.pointerDown(document.body)
    fireEvent.click(document.body)
    expect(uiStore.getState().isAuthModalOpen).toBe(true)
    expect(screen.getByTestId('auth-verify-otp-input')).toBeTruthy()

    // Explicit Close button still dismisses the modal cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(uiStore.getState().isAuthModalOpen).toBe(false)
  })
})
