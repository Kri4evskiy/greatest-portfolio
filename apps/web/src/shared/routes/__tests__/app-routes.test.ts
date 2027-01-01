// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  APP_ROUTES,
  AUTH_REDIRECT_TARGETS,
  buildKnowledgeBasePath,
  buildLocalizedPath,
  isAuthActionTokenRoutePath,
  isAuthRedirectTarget,
  isProtectedRoutePath,
  isRouteActive,
  isValidAuthActionTokenFormat,
  normalizeAuthRedirectPath,
  resolveLocalizedHomePath,
} from '../app-routes'

describe('normalizeAuthRedirectPath (Open Redirect & i18n prefix guard)', () => {
  it('blocks external URLs, protocol-relative URLs, non-protected routes, and empty values', () => {
    expect(normalizeAuthRedirectPath(undefined)).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath(null)).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('   ')).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('https://evil.example/knowledge-base')).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('//evil.example/knowledge-base')).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('/\\evil.example/knowledge-base')).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('javascript:alert(1)')).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('/')).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('/architecture')).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('/cv')).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('/privacy')).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('/knowledge-base-evil')).toBe(APP_ROUTES.knowledgeBase)
    expect(normalizeAuthRedirectPath('/system-status-evil')).toBe(APP_ROUTES.knowledgeBase)
  })

  it('strips supported locale prefixes (/en, /ua, /uk, /ru) and preserves protected KB & system-status paths', () => {
    expect(normalizeAuthRedirectPath('/knowledge-base')).toBe('/knowledge-base')
    expect(normalizeAuthRedirectPath('  /knowledge-base/react/compiler/auto-memoization-rules  ')).toBe(
      '/knowledge-base/react/compiler/auto-memoization-rules',
    )
    expect(normalizeAuthRedirectPath('/en/knowledge-base/typescript')).toBe('/knowledge-base/typescript')
    expect(normalizeAuthRedirectPath('/ua/knowledge-base/nestjs/ai-mcp')).toBe('/knowledge-base/nestjs/ai-mcp')
    expect(normalizeAuthRedirectPath('/uk/knowledge-base/testing')).toBe('/knowledge-base/testing')
    expect(normalizeAuthRedirectPath('/ru/knowledge-base/this-project')).toBe('/knowledge-base/this-project')
    expect(normalizeAuthRedirectPath('/system-status')).toBe('/system-status')
    expect(normalizeAuthRedirectPath('/ru/system-status')).toBe('/system-status')
    expect(normalizeAuthRedirectPath('/ua/system-status/')).toBe('/system-status')
    expect(normalizeAuthRedirectPath('/knowledge-base/react/compiler#hooks')).toBe(
      '/knowledge-base/react/compiler#hooks',
    )
    expect(normalizeAuthRedirectPath('/ru/knowledge-base#top')).toBe('/knowledge-base#top')
    expect(normalizeAuthRedirectPath('/architecture#roadmap')).toBe(APP_ROUTES.knowledgeBase)
  })
})

describe('route helpers', () => {
  it('builds localized paths matching next-intl as-needed routing prefixes', () => {
    expect(buildLocalizedPath('/', 'en')).toBe('/')
    expect(buildLocalizedPath('/', 'ru')).toBe('/ru')
    expect(buildLocalizedPath('/', 'uk')).toBe('/ua')
    expect(buildLocalizedPath('/knowledge-base', 'en')).toBe('/knowledge-base')
    expect(buildLocalizedPath('/knowledge-base', 'ru')).toBe('/ru/knowledge-base')
    expect(buildLocalizedPath('/knowledge-base', 'uk')).toBe('/ua/knowledge-base')
    expect(buildLocalizedPath('lab/redis', 'ru')).toBe('/ru/lab/redis')
  })

  it('resolves localized home paths from prefixed and unprefixed request paths', () => {
    expect(resolveLocalizedHomePath('/')).toBe('/')
    expect(resolveLocalizedHomePath('/auth/verify-email')).toBe('/')
    expect(resolveLocalizedHomePath('/en/knowledge-base')).toBe('/')
    expect(resolveLocalizedHomePath('/ru/auth/reset-password')).toBe('/ru')
    expect(resolveLocalizedHomePath('/ua/system-status')).toBe('/ua')
    expect(resolveLocalizedHomePath('/uk/auth/verify-email')).toBe('/ua')
    expect(resolveLocalizedHomePath('/RU/LAB')).toBe('/ru')
  })

  it('builds normalized knowledge-base subpaths', () => {
    expect(buildKnowledgeBasePath()).toBe('/knowledge-base')
    expect(buildKnowledgeBasePath('///react/compiler')).toBe('/knowledge-base/react/compiler')
  })

  it('resolves active routes and auth redirect targets', () => {
    expect(isRouteActive('/knowledge-base/react', APP_ROUTES.knowledgeBase, true)).toBe(true)
    expect(isRouteActive('/cv/extra', APP_ROUTES.cv, false)).toBe(false)
    expect(isAuthRedirectTarget(AUTH_REDIRECT_TARGETS.access)).toBe(true)
    expect(isAuthRedirectTarget(AUTH_REDIRECT_TARGETS.knowledgeBase)).toBe(true)
    expect(isAuthRedirectTarget('invalid')).toBe(false)
    expect(isAuthRedirectTarget(null)).toBe(false)
  })

  it('enforces Strict Edge Auth boundaries (public /, /architecture & /cv vs protected /knowledge-base** & /system-status)', () => {
    expect(isProtectedRoutePath('/')).toBe(false)
    expect(isProtectedRoutePath('/ua')).toBe(false)
    expect(isProtectedRoutePath('/ru')).toBe(false)
    expect(isProtectedRoutePath('/architecture')).toBe(false)
    expect(isProtectedRoutePath('/ua/architecture')).toBe(false)
    expect(isProtectedRoutePath('/ru/architecture/')).toBe(false)
    expect(isProtectedRoutePath('/cv')).toBe(false)
    expect(isProtectedRoutePath('/ua/cv')).toBe(false)
    expect(isProtectedRoutePath('/ru/cv/')).toBe(false)
    expect(isProtectedRoutePath('/privacy')).toBe(false)
    expect(isProtectedRoutePath('/ua/privacy')).toBe(false)
    expect(isProtectedRoutePath('/ru/privacy/')).toBe(false)

    expect(isProtectedRoutePath('/knowledge-base')).toBe(true)
    expect(isProtectedRoutePath('/ua/knowledge-base')).toBe(true)
    expect(isProtectedRoutePath('/knowledge-base/this-project')).toBe(true)
    expect(isProtectedRoutePath('/ru/knowledge-base/this-project/security/production-security')).toBe(true)
    expect(isProtectedRoutePath('/knowledge-base/react/compiler/auto-memoization-rules')).toBe(true)
    expect(isProtectedRoutePath('/ua/knowledge-base/nestjs/ai-mcp')).toBe(true)
    expect(isProtectedRoutePath('/system-status')).toBe(true)
    expect(isProtectedRoutePath('/ru/system-status')).toBe(true)
    expect(isProtectedRoutePath('/Knowledge-Base/React')).toBe(true)
    expect(isProtectedRoutePath('//knowledge-base/this-project')).toBe(true)
    expect(isProtectedRoutePath('/%6bnowledge-base/react')).toBe(true)
    expect(isProtectedRoutePath('/UA/LAB/redis-playground')).toBe(true)
  })

  it('matches normalized auth action token routes across locale prefixes and path tricks', () => {
    expect(isAuthActionTokenRoutePath('/auth/verify-email')).toBe(true)
    expect(isAuthActionTokenRoutePath('/ru/auth/verify-email/')).toBe(true)
    expect(isAuthActionTokenRoutePath('/ua/auth/reset-password')).toBe(true)
    expect(isAuthActionTokenRoutePath('/uk/auth/reset-password')).toBe(true)
    expect(isAuthActionTokenRoutePath('/en/auth/verify-email')).toBe(true)
    expect(isAuthActionTokenRoutePath('/AUTH/VERIFY-EMAIL')).toBe(true)
    expect(isAuthActionTokenRoutePath('//auth/reset-password')).toBe(true)
    expect(isAuthActionTokenRoutePath('/%61uth/verify-email')).toBe(true)

    expect(isAuthActionTokenRoutePath('/')).toBe(false)
    expect(isAuthActionTokenRoutePath('/auth')).toBe(false)
    expect(isAuthActionTokenRoutePath('/auth/verify-email/extra')).toBe(false)
    expect(isAuthActionTokenRoutePath('/knowledge-base')).toBe(false)
  })

  it('validates base64url auth action token format bounds', () => {
    expect(isValidAuthActionTokenFormat('aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW3xY5zA7bC9d')).toBe(true)
    expect(isValidAuthActionTokenFormat('a1b2c3d4e5f6g7h8')).toBe(true)

    expect(isValidAuthActionTokenFormat(null)).toBe(false)
    expect(isValidAuthActionTokenFormat(undefined)).toBe(false)
    expect(isValidAuthActionTokenFormat('')).toBe(false)
    expect(isValidAuthActionTokenFormat('   ')).toBe(false)
    expect(isValidAuthActionTokenFormat('short123')).toBe(false)
    expect(isValidAuthActionTokenFormat('a'.repeat(129))).toBe(false)
    expect(isValidAuthActionTokenFormat('invalid!chars!1234567890')).toBe(false)
    expect(isValidAuthActionTokenFormat('has spaces 1234567890')).toBe(false)
  })
})
