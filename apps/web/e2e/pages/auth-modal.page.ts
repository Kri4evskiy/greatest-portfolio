import { expect, type Locator, type Page } from '@playwright/test'

/**
 * Page Object for Privacy-First AuthModal (Radix Dialog mounted in Portal at document.body)
 * and protected Knowledge Base article rendering.
 */
export class AuthModalPage {
  readonly dialog: Locator
  readonly signInTab: Locator
  readonly signUpTab: Locator
  readonly privacyNotice: Locator
  readonly passwordStrengthMeter: Locator
  readonly signInEmailInput: Locator
  readonly signInPasswordInput: Locator
  readonly signInSubmitButton: Locator
  readonly articleContent: Locator

  constructor(private readonly page: Page) {
    // Radix Dialog renders inside a Portal on body, so locators must query from `page` root.
    this.dialog = page.getByTestId('auth-dialog')
    this.signInTab = page.getByTestId('auth-tab-signin')
    this.signUpTab = page.getByTestId('auth-tab-signup')
    this.privacyNotice = page.getByTestId('auth-privacy-notice')
    this.passwordStrengthMeter = page.getByTestId('password-strength-meter')
    this.signInEmailInput = page.locator('#auth-signin-email')
    this.signInPasswordInput = page.locator('#auth-signin-password')
    this.signInSubmitButton = page.getByTestId('auth-signin-submit')
    this.articleContent = page.getByTestId('kb-article-content')
  }

  async waitForDialogOpen(): Promise<void> {
    await expect(this.dialog).toBeVisible()
    await expect(this.dialog).toHaveAttribute('data-state', 'open')
  }

  async verifyPrivacyNoticeOnlyOnSignUp(): Promise<void> {
    await expect(this.privacyNotice).toBeHidden()
    await this.signUpTab.click()
    await expect(this.privacyNotice).toBeVisible()
    await expect(this.passwordStrengthMeter).toBeVisible()
    await this.signInTab.click()
    await expect(this.privacyNotice).toBeHidden()
  }

  async signInWithCredentials(email: string, password: string): Promise<void> {
    const responsePromise = this.page.waitForResponse(
      (res) => res.url().includes('/api/auth/login') && res.request().method() === 'POST',
    )
    await this.signInEmailInput.fill(email)
    await this.signInPasswordInput.fill(password)
    await expect(this.signInSubmitButton).toBeEnabled()
    await this.signInSubmitButton.click()
    const response = await responsePromise
    expect(response.status()).toBe(200)
    await expect(this.dialog).toBeHidden()
  }
}
