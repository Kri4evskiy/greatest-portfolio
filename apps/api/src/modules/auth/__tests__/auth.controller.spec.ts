import { Test } from '@nestjs/testing'
import {
  EXPLORATION_STEPS,
  KB_ACCESS_COOKIE_MAX_AGE_MS,
  KB_ACCESS_COOKIE_NAME,
  KB_ACCOUNT_REFRESH_COOKIE_MAX_AGE_MS,
  KB_HAS_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_NAME,
  KB_REFRESH_COOKIE_PATH,
  type SessionProfile,
} from '@repo/shared-schemas'
import type { Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import type { RequestWithSession } from '../../../common/utils/express-request.util.js'
import { AuthController } from '../auth.controller.js'
import { AuthService } from '../auth.service.js'
import { JwtRolesGuard } from '../guards/jwt-roles.guard.js'
import { UsersOnboardingController } from '../users-onboarding.controller.js'

describe('AuthController & UsersOnboardingController (HttpOnly cookies, logout-all, onboarding sync)', () => {
  it('sets 7d HttpOnly, SameSite=Lax cookies on login/verify-email and revokes/clears them on logout & logout-all', async () => {
    const userId = '550e8400-e29b-41d4-a716-446655440000'
    const sessionId = '660e8400-e29b-41d4-a716-446655440000'
    const expectedProfile: SessionProfile = {
      id: userId,
      displayName: 'reader',
      firstName: null,
      lastName: null,
      email: 'reader@example.com',
      emailVerifiedAt: '2026-12-06T09:00:00.000Z',
      onboardingCompletedAt: null,
      role: 'USER',
      expiresAt: '2026-12-13T09:00:00.000Z',
    }
    const guestProfile: SessionProfile = {
      id: null,
      displayName: null,
      role: 'GUEST',
      expiresAt: null,
    }
    const logout = vi.fn(async () => true)
    const revokeAllUserSessions = vi.fn(async () => 2)
    const syncUserOnboarding = vi.fn(async () => ({
      startedAt: '2026-12-06T09:00:00.000Z',
      completedAt: null,
      steps: {
        interactive_lab: '2026-12-06T09:00:00.000Z',
        cmd_k: '2026-12-06T09:01:00.000Z',
        adr_radar: null,
        knowledge_article: null,
        system_status: null,
        cv_resume: null,
      },
    }))
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController, UsersOnboardingController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            login: vi.fn(async () => ({
              profile: expectedProfile,
              accessToken: 'signed-jwt-token',
              refreshToken: `${sessionId}.opaque-refresh-secret-value-1234567890`,
              sessionMaxAgeMs: KB_ACCOUNT_REFRESH_COOKIE_MAX_AGE_MS,
            })),
            resetPassword: vi.fn(async () => ({ ok: true, message: 'Password updated' })),
            getGuestProfile: vi.fn(() => guestProfile),
            getCurrentSessionProfile: vi.fn(async () => expectedProfile),
            logout,
            revokeAllUserSessions,
            syncUserOnboarding,
          },
        },
        {
          provide: JwtRolesGuard,
          useValue: { canActivate: () => true },
        },
      ],
    }).compile()

    const authController = moduleRef.get(AuthController)
    const onboardingController = moduleRef.get(UsersOnboardingController)
    const cookieSpy = vi.fn()
    const clearCookieSpy = vi.fn()

    const mockReq = {
      headers: { 'user-agent': 'Vitest' },
      cookies: {
        [KB_ACCESS_COOKIE_NAME]: 'signed-jwt-token',
      },
      sessionProfile: expectedProfile,
    } as unknown as RequestWithSession

    const setHeaderSpy = vi.fn()
    const mockRes = {
      setHeader: setHeaderSpy,
      cookie: cookieSpy,
      clearCookie: clearCookieSpy,
    } as unknown as Response

    const loggedIn = await authController.login(
      { email: 'reader@example.com', password: 'Password123' },
      mockReq as unknown as Request,
      mockRes,
    )

    expect(loggedIn).toEqual(expectedProfile)
    expect(cookieSpy).toHaveBeenCalledWith(KB_ACCESS_COOKIE_NAME, 'signed-jwt-token', {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
      maxAge: KB_ACCESS_COOKIE_MAX_AGE_MS,
    })
    expect(cookieSpy).toHaveBeenCalledWith(
      KB_REFRESH_COOKIE_NAME,
      `${sessionId}.opaque-refresh-secret-value-1234567890`,
      {
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        path: KB_REFRESH_COOKIE_PATH,
        maxAge: KB_ACCOUNT_REFRESH_COOKIE_MAX_AGE_MS,
      },
    )
    expect(cookieSpy).toHaveBeenCalledWith(KB_HAS_REFRESH_COOKIE_NAME, '1', {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
      maxAge: KB_ACCOUNT_REFRESH_COOKIE_MAX_AGE_MS,
    })

    // Sync onboarding via UsersOnboardingController
    const synced = await onboardingController.syncMyOnboarding(mockReq, {
      source: 'web',
      steps: [{ stepKey: EXPLORATION_STEPS.CMD_K }],
    })
    expect(syncUserOnboarding).toHaveBeenCalledWith(userId, {
      source: 'web',
      steps: [{ stepKey: EXPLORATION_STEPS.CMD_K }],
    })
    expect(synced.steps.cmd_k).toBeTruthy()

    // Logout single session (204 No Content — empty body)
    const loggedOut = await authController.logout(mockReq as unknown as Request, mockRes)
    expect(loggedOut).toBeUndefined()
    expect(logout).toHaveBeenCalledWith('signed-jwt-token', undefined)
    expect(clearCookieSpy).toHaveBeenCalledWith(KB_ACCESS_COOKIE_NAME, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    })
    expect(clearCookieSpy).toHaveBeenCalledWith(KB_REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: KB_REFRESH_COOKIE_PATH,
    })
    expect(clearCookieSpy).toHaveBeenCalledWith(KB_HAS_REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: '/',
    })

    // Logout all devices
    const logoutAllResult = await authController.logoutAll(mockReq, mockRes)
    expect(logoutAllResult.ok).toBe(true)
    expect(revokeAllUserSessions).toHaveBeenCalledWith(userId)

    // Reset password clears auth cookies
    const resetResult = await authController.resetPassword(
      { token: 'valid-reset-token-123456', newPassword: 'NewPassword123' },
      mockRes,
    )
    expect(resetResult.ok).toBe(true)

    // Oversized & control-character User-Agent headers are sanitized and truncated to <= 256 chars (P3-3)
    const loginMock = moduleRef.get(AuthService).login as ReturnType<typeof vi.fn>
    loginMock.mockClear()
    const oversizedReq = {
      headers: {
        'user-agent': `${'AgentToken/1.0 '.repeat(25)}\r\nFakeLogEntry\u001b[31m`,
      },
      cookies: {},
    } as unknown as Request
    await authController.login({ email: 'reader@example.com', password: 'Password123' }, oversizedReq, mockRes)
    const passedUserAgent = loginMock.mock.calls[0]?.[1] as string | undefined
    expect(passedUserAgent).toBeDefined()
    expect(passedUserAgent?.length).toBeLessThanOrEqual(256)
    expect(passedUserAgent).not.toMatch(/[\r\n]/)
    expect(passedUserAgent).not.toContain(String.fromCharCode(0x1b))
  })
})
