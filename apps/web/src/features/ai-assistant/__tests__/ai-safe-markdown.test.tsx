import { render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { AiSafeMarkdown } from '../ui/ai-safe-markdown'

vi.mock('@/shared/i18n/navigation', () => ({
  Link: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}))

describe('AiSafeMarkdown (OWASP LLM05 XSS-Safe Renderer)', () => {
  const renderMd = (content: string) =>
    render(
      <NextIntlClientProvider locale="en" messages={{}}>
        <AiSafeMarkdown content={content} />
      </NextIntlClientProvider>,
    )

  it('renders bold, inline code, bullet lists, and safe relative route links', () => {
    const { container } = renderMd(
      [
        'Read **Workfolio** and check `GET /api/ai/config` on [Architecture](/architecture).',
        '',
        '- First item with **metric**',
        '- Second item pointing to [CV](/cv)',
      ].join('\n'),
    )

    expect(container.querySelector('strong')?.textContent).toBe('Workfolio')
    expect(container.querySelector('code')?.textContent).toBe('GET /api/ai/config')
    expect(container.querySelectorAll('li')).toHaveLength(2)

    const links = Array.from(container.querySelectorAll('a'))
    expect(links.map((el) => el.getAttribute('href'))).toEqual(['/architecture', '/cv'])
  })

  it('renders section headings, ordered lists, and mixed lists safely without raw # markers', () => {
    const { container } = renderMd(
      [
        '### Core Highlights',
        '1. Built **XYFlow** builders on [Architecture](/architecture)',
        '2. Hardened `POST /api/ai/chat` with Turnstile',
        '- Bullet item right after ordered list',
        '## Security <script>alert(1)</script>',
      ].join('\n'),
    )

    expect(container.textContent).not.toContain('###')
    expect(container.textContent).not.toContain('## ')
    expect(screen.getByText('Core Highlights')).toBeTruthy()
    expect(container.querySelectorAll('ol > li')).toHaveLength(2)
    expect(container.querySelectorAll('ul > li')).toHaveLength(1)
    expect(container.querySelector('script')).toBeNull()
  })

  it('renders nested inline code inside bold spans without leaking literal backticks', () => {
    const { container } = renderMd('Runs on a strict **`$0/mo` cloud architecture** with **`Redis`** Lua.')

    expect(container.textContent).not.toContain('`')
    const strongCodes = Array.from(container.querySelectorAll('strong > code')).map((el) => el.textContent)
    expect(strongCodes).toEqual(['$0/mo', 'Redis'])
  })

  it('neutralizes javascript:, external URLs, and raw HTML tags as inert text', () => {
    const { container } = renderMd(
      'Click [bad](javascript:alert(1)) or [ext](https://evil.example) <script>alert(1)</script> <img src=x onerror=alert(1)>',
    )

    expect(container.querySelectorAll('a')).toHaveLength(0)
    expect(container.querySelector('script')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText(/bad/)).toBeTruthy()
    expect(screen.getByText(/ext/)).toBeTruthy()
    expect(screen.getByText(/<script>alert\(1\)<\/script>/)).toBeTruthy()
  })
})
