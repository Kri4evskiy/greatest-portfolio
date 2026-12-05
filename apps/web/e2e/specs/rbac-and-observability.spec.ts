import { KB_ACCESS_COOKIE_NAME } from '@repo/shared-schemas'
import { expect, test } from '../fixtures/app.fixture'

const THIS_PROJECT_ARTICLE_PATH = '/knowledge-base/this-project/knowledge-engine/server-mdx-ast-dual-theme-shiki'
const PROTECTED_ARTICLE_PATH = '/knowledge-base/react/compiler/auto-memoization-rules'

test.describe('Starter Full-Stack E2E: Strict Edge Auth Gate, RBAC Guest Pass + System Observability', () => {
  test.describe.configure({ mode: 'serial' })

  test('keeps / and /cv public, redirects /knowledge-base** and /system-status to GuestPassModal, issues HttpOnly cookie, and unlocks both', async ({
    page,
    context,
    guestPassPage,
    systemStatusPage,
  }) => {
    await test.step('1. Verify public /cv route loads directly without auth redirect', async () => {
      await page.goto('/cv')
      await expect(page).toHaveURL(/\/cv$/)
    })

    await test.step('2. Redirect unauthenticated guest on /system-status to GuestPassModal via Edge Proxy', async () => {
      await page.goto('/system-status')
      await expect(page).toHaveURL(/\?unlock=access/)
      await guestPassPage.waitForDialogOpen()
    })

    await test.step('3. Redirect unauthenticated guest on /knowledge-base/this-project to GuestPassModal via Edge Proxy', async () => {
      await page.goto(THIS_PROJECT_ARTICLE_PATH)
      await expect(page).toHaveURL(/\?unlock=access/)
      await guestPassPage.waitForDialogOpen()
    })

    await test.step('4. Redirect unauthenticated guest on protected KB article, issue Guest Pass, and verify HttpOnly JWT cookie', async () => {
      await page.goto(PROTECTED_ARTICLE_PATH)
      await expect(page).toHaveURL(/\?unlock=access/)
      await guestPassPage.waitForDialogOpen()

      await guestPassPage.submitDefaultPass()

      const cookies = await context.cookies()
      const authCookie = cookies.find((cookie) => cookie.name === KB_ACCESS_COOKIE_NAME)
      expect(authCookie).toBeDefined()
      expect(authCookie?.httpOnly).toBe(true)
    })

    await test.step('5. Land on protected MDX article and verify server-compiled content', async () => {
      await expect(page).toHaveURL(new RegExp(`${PROTECTED_ARTICLE_PATH}$`))
      await expect(guestPassPage.articleContent).toBeVisible()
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
