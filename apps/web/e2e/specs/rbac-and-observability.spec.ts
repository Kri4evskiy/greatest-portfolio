import { KB_ACCESS_COOKIE_NAME, KB_HAS_REFRESH_COOKIE_NAME } from '@repo/shared-schemas'
import { expect, test } from '../fixtures/app.fixture'

const THIS_PROJECT_ARTICLE_PATH = '/knowledge-base/this-project/knowledge-engine/server-mdx-ast-dual-theme-shiki'
const PROTECTED_ARTICLE_PATH = '/knowledge-base/react/compiler/auto-memoization-rules'
const DEMO_USER_EMAIL = 'demo@workfolio.dev'
const DEMO_USER_PASSWORD = 'WorkfolioDemo2026!'

test.describe('Full-Stack E2E: Strict Edge Auth Gate, Auth v2 Sign-In + System Observability', () => {
  test.describe.configure({ mode: 'serial' })

  test('keeps /, /architecture and /cv public, redirects protected routes to AuthModal, issues HttpOnly JWT cookies, and unlocks both', async ({
    page,
    context,
    authModalPage,
    systemStatusPage,
  }) => {
    await test.step('1. Verify public /cv and /architecture routes load directly without auth redirect', async () => {
      await page.goto('/cv')
      await expect(page).toHaveURL(/\/cv$/)
      await page.goto('/architecture')
      await expect(page).toHaveURL(/\/architecture$/)
    })

    await test.step('2. Redirect unauthenticated guest on /system-status to AuthModal via Edge Proxy', async () => {
      await page.goto('/system-status')
      await expect(page).toHaveURL(/\?unlock=access/)
      await authModalPage.waitForDialogOpen()
    })

    await test.step('3. Redirect unauthenticated guest on /knowledge-base/this-project to AuthModal via Edge Proxy', async () => {
      await page.goto(THIS_PROJECT_ARTICLE_PATH)
      await expect(page).toHaveURL(/\?unlock=access/)
      await authModalPage.waitForDialogOpen()
    })

    await test.step('4. Verify Privacy Notice strictly on Sign Up, sign in via Email+Password, and verify HttpOnly JWT cookies', async () => {
      await page.goto(PROTECTED_ARTICLE_PATH)
      await expect(page).toHaveURL(/\?unlock=access/)
      await authModalPage.waitForDialogOpen()

      await authModalPage.verifyPrivacyNoticeOnlyOnSignUp()
      await authModalPage.signInWithCredentials(DEMO_USER_EMAIL, DEMO_USER_PASSWORD)

      const cookies = await context.cookies()
      const authCookie = cookies.find((cookie) => cookie.name === KB_ACCESS_COOKIE_NAME)
      const refreshMarkerCookie = cookies.find((cookie) => cookie.name === KB_HAS_REFRESH_COOKIE_NAME)
      expect(authCookie).toBeDefined()
      expect(authCookie?.httpOnly).toBe(true)
      expect(refreshMarkerCookie?.value).toBe('1')
    })

    await test.step('5. Land on protected MDX article and verify server-compiled content', async () => {
      await expect(page).toHaveURL(new RegExp(`${PROTECTED_ARTICLE_PATH}$`))
      await expect(authModalPage.articleContent).toBeVisible()
    })

    await test.step('6. Verify unlocked /system-status Capability Matrix, Cursor Event Log, and Leaderboard Page 1 -> Page 2', async () => {
      await systemStatusPage.goto()
      await systemStatusPage.waitForReady()

      await expect(systemStatusPage.leaderboardTable).toContainText(
        'this-project--knowledge-engine--server-mdx-ast-dual-theme-shiki',
      )
      await systemStatusPage.goToLeaderboardPage2()
      await expect(systemStatusPage.leaderboardTable).toContainText('strict-typescript-zod-contracts')
    })
  })
})
