'use client'

import { OAUTH_PROVIDERS, type OAuthProviders } from '@repo/shared-schemas'
import { Button } from '@repo/ui'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { GithubIcon, GoogleIcon, TelegramIcon } from '@/shared/ui/brand-icons'
import { buildOAuthStartHref, parseOAuthErrorCode } from '../lib/oauth-helpers'

export interface SocialAuthDividerProps {
  /** Extension slot reserved for custom Social OAuth buttons (overrides the built-in provider row). */
  readonly socialAuthSlot?: ReactNode
  /** Live provider flags from `GET /api/capabilities` (`oauthProviders`). */
  readonly oauthProviders?: OAuthProviders | undefined
  /** Safe internal path (e.g. `/knowledge-base`) the backend redirects to after a successful OAuth sign-in. */
  readonly redirectPath?: string | undefined
  readonly locale?: string | undefined
  /** `?authError=<code>` forwarded by the backend OAuth callback. */
  readonly authError?: string | null | undefined
}

const DISABLED_BUTTON_CLASS = 'h-9 cursor-not-allowed gap-1.5 text-xs opacity-60'
const ENABLED_BUTTON_CLASS = 'h-9 gap-1.5 text-xs'

export function SocialAuthDivider({
  socialAuthSlot,
  oauthProviders,
  redirectPath,
  locale,
  authError,
}: SocialAuthDividerProps) {
  const t = useTranslations('AuthModal')
  const googleEnabled = oauthProviders?.google === true
  const githubEnabled = oauthProviders?.github === true
  const anyProviderEnabled = googleEnabled || githubEnabled || oauthProviders?.telegram === true
  const errorCode = parseOAuthErrorCode(authError)

  return (
    <div data-testid="auth-social-section" className="space-y-2.5 pt-1">
      {errorCode ? (
        <p
          role="alert"
          data-testid="auth-oauth-error"
          className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs leading-snug text-destructive"
        >
          {t(`oauthErrors.${errorCode}`)}
        </p>
      ) : null}

      <div className="relative flex items-center justify-center">
        <span aria-hidden="true" className="w-full border-t border-border/70" />
        <span className="inline-flex shrink-0 items-center gap-1.5 bg-surface-elevated px-2.5 text-[11px] text-muted-foreground">
          <span>{t('orContinueWith')}</span>
          {!socialAuthSlot && !anyProviderEnabled ? (
            <span className="rounded-xs border border-border/70 px-1 py-px font-mono text-[9px] uppercase tracking-wider text-muted-foreground/80">
              {t('socialSoon')}
            </span>
          ) : null}
        </span>
        <span aria-hidden="true" className="w-full border-t border-border/70" />
      </div>

      {socialAuthSlot ?? (
        <div className="grid grid-cols-3 gap-2">
          {googleEnabled ? (
            <Button variant="outline" size="sm" asChild className={ENABLED_BUTTON_CLASS}>
              {/* Full document navigation: the backend 302s to Google and back, setting HttpOnly cookies. */}
              <a
                href={buildOAuthStartHref(OAUTH_PROVIDERS.google, redirectPath, locale)}
                aria-label={t('googleSignIn')}
                data-testid="auth-oauth-google"
                rel="nofollow"
              >
                <GoogleIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Google</span>
              </a>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled
              aria-disabled="true"
              className={DISABLED_BUTTON_CLASS}
            >
              <GoogleIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Google</span>
            </Button>
          )}
          {githubEnabled ? (
            <Button variant="outline" size="sm" asChild className={ENABLED_BUTTON_CLASS}>
              <a
                href={buildOAuthStartHref(OAUTH_PROVIDERS.github, redirectPath, locale)}
                aria-label={t('githubSignIn')}
                data-testid="auth-oauth-github"
                rel="nofollow"
              >
                <GithubIcon className="h-3.5 w-3.5 shrink-0" />
                <span>GitHub</span>
              </a>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled
              aria-disabled="true"
              className={DISABLED_BUTTON_CLASS}
            >
              <GithubIcon className="h-3.5 w-3.5 shrink-0" />
              <span>GitHub</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled
            aria-disabled="true"
            className={DISABLED_BUTTON_CLASS}
          >
            <TelegramIcon className="h-3.5 w-3.5 shrink-0" />
            <span>Telegram</span>
          </Button>
        </div>
      )}
    </div>
  )
}
