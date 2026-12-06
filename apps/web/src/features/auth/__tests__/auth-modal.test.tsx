import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiClientError } from '@/shared/lib/api-client'
import { uiStore } from '@/shared/store/use-ui-store'
import enMessages from '../../../../messages/en.json'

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
}))

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@/shared/i18n/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock, refresh: refreshMock }),
  usePathname: () => '/',
}))

vi.mock('@/features/telemetry-stream/queries/use-system-observability', () => ({
  useSystemCapabilities: () => ({
    data: { mode: capabilitiesModeRef.current },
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

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient()
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={{ AuthModal: enMessages.AuthModal }}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  )
}

describe('AuthModal (Minimalist Sign In / Sign Up, Privacy Notice, Verify OTP & Capability-Gated Dev Box)', () => {
  beforeEach(() => {
    capabilitiesModeRef.current = 'production'
    uiStore.getState().actions.openAuthModal('/knowledge-base', 'signin')
  })

  afterEach(() => {
    vi.clearAllMocks()
    uiStore.getState().actions.closeAuthModal()
  })

  it('shows Privacy Notice strictly on Sign Up, renders live password strength meter, and accepts 5+ char passwords', async () => {
    renderWithProviders(<AuthModal />)

    // Privacy notice is hidden on Sign In; local dev box is hidden in production
    expect(screen.queryByTestId('auth-privacy-notice')).toBeNull()
    expect(screen.queryByTestId('auth-local-demo-box')).toBeNull()

    // Type email on Sign In -> switches to Sign Up and carries email over
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'reader@example.com' } })
    fireEvent.click(screen.getByTestId('auth-tab-signup'))

    expect(screen.getByTestId('auth-privacy-notice')).toBeTruthy()
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('reader@example.com')

    // Always rendered on Sign Up (zero layout shift): 4 muted bars with empty label before typing
    const meter = screen.getByTestId('password-strength-meter')
    expect(meter).toHaveAttribute('data-strength', 'empty')
    expect(meter).toHaveAttribute('data-score', '0')

    // 1/4 red (Weak) for simple 5-char numeric password without blocking submission
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: '12345' } })
    expect(meter).toHaveAttribute('data-strength', 'weak')
    expect(meter).toHaveAttribute('data-score', '1')

    // 2/4 red (Weak) for 5+ chars with 2 classes
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'abc12' } })
    expect(meter).toHaveAttribute('data-strength', 'weak')
    expect(meter).toHaveAttribute('data-score', '2')

    // 3/4 yellow (Medium) for 8+ chars with 2 classes
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hello123' } })
    expect(meter).toHaveAttribute('data-strength', 'medium')
    expect(meter).toHaveAttribute('data-score', '3')

    // 4/4 green (Strong)
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass99!' } })
    expect(meter).toHaveAttribute('data-strength', 'strong')
    expect(meter).toHaveAttribute('data-score', '4')

    // Mismatched confirm password is rejected client-side
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Different123' } })
    fireEvent.click(screen.getByTestId('auth-signup-submit'))

    await waitFor(() => {
      expect(screen.getByText('Passwords do not match')).toBeTruthy()
    })
    expect(registerMutateAsyncMock).not.toHaveBeenCalled()

    // Submit with a simple 5-char password -> registers & transitions cleanly to Verify Email OTP screen
    registerMutateAsyncMock.mockResolvedValueOnce({ ok: true, requiresEmailVerification: true, message: 'Sent' })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: '12345' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: '12345' } })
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
})
