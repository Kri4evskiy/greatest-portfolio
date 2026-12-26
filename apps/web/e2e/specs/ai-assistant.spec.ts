import { expect, test } from '../fixtures/app.fixture'

test.describe('Workfolio AI Assistant (Desktop 1280x800 & Mobile 360x800)', () => {
  test.describe.configure({ mode: 'serial' })

  test('desktop: lazy-opens sheet, serves 0-quota curated starter, inspects info popover, enforces 3/day guest limit & opens AuthModal above sheet', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto('/')

    const fab = page.getByTestId('ai-assistant-fab')
    await expect(fab).toBeVisible()
    await fab.click()

    const sheet = page.getByTestId('ai-assistant-sheet')
    await expect(sheet).toBeVisible()
    await expect(page.getByTestId('ai-quota-badge')).toContainText('3 / 3')

    // Non-modal model Popover keeps page scrollbar unlocked and disables unconfigured NVIDIA NIM
    await page.getByTestId('ai-provider-select').click()
    await expect(page.getByTestId('ai-provider-option-nvidia-nim')).toBeDisabled()
    const scrollLocked = await page.evaluate(() => document.body.hasAttribute('data-scroll-locked'))
    expect(scrollLocked).toBe(false)
    await page.keyboard.press('Escape')
    await expect(sheet).toBeVisible()

    // (i) Info Popover displays provider limits
    await page.getByTestId('ai-provider-info-trigger').click()
    await expect(page.getByTestId('ai-provider-info-popover')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(sheet).toBeVisible()

    // Tier 0 curated starter consumes 0 quota
    await page.getByTestId('ai-starter-stack_overview').click()
    await expect(sheet).toContainText('18 ADR')
    await expect(page.getByTestId('ai-quota-badge')).toContainText('3 / 3')

    const input = page.getByTestId('ai-chat-input')
    const send = page.getByTestId('ai-send-button')

    // 3 live/fallback prompts decrement quota 3 -> 2 -> 1 -> 0
    for (const [idx, question] of [
      'Explain NestJS ESM architecture',
      'Tell me about Risesoft',
      'Summarize Superscript Systems',
    ].entries()) {
      await input.fill(question)
      await send.click()
      await expect(page.getByTestId('ai-quota-badge')).toContainText(`${2 - idx} / 3`)
    }

    // 4th prompt hits guest daily limit upsell card (already visible when remainingToday === 0)
    const upsell = page.getByTestId('ai-quota-upsell-card')
    await expect(upsell).toBeVisible()
    await page.getByTestId('ai-upsell-signin').click()

    // AuthModal renders at z-50 above sheet (z-40)
    await expect(page.getByRole('dialog', { name: /Sign In|Workfolio/i }).last()).toBeVisible()
  })

  test('mobile 360x800: FAB does not overlap FooterSseStatus and bottom sheet opens/closes cleanly', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/')

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const fab = page.getByTestId('ai-assistant-fab')
    await expect(fab).toBeVisible()

    const footerStatus = page.locator('footer a[href*="system-status"]').first()
    if ((await footerStatus.count()) > 0) {
      const fabBox = await fab.boundingBox()
      const statusBox = await footerStatus.boundingBox()
      if (fabBox && statusBox) {
        const overlapsX = fabBox.x < statusBox.x + statusBox.width && fabBox.x + fabBox.width > statusBox.x
        const overlapsY = fabBox.y < statusBox.y + statusBox.height && fabBox.y + fabBox.height > statusBox.y
        expect(overlapsX && overlapsY, 'FAB must not overlap FooterSseStatus on 360px viewport').toBe(false)
      }
    }

    await fab.click()
    const sheet = page.getByTestId('ai-assistant-sheet')
    await expect(sheet).toBeVisible()
    await page.getByTestId('ai-sheet-close').click()
    await expect(sheet).toBeHidden()
  })
})
