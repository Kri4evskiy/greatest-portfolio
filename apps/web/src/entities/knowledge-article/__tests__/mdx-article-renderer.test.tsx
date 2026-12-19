import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { parseRawMdx } from '@/entities/knowledge-content/lib/mdx-ast-parser'
import { MdxArticleRenderer } from '../ui/mdx-article-renderer'

vi.mock('@/entities/knowledge-content/lib/shiki-highlighter', () => ({
  highlightCodeServer: vi.fn(async (code: string) => `<pre class="shiki"><code>${code}</code></pre>`),
}))

vi.mock('@/shared/i18n/navigation', () => ({
  Link: ({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}))

describe('MdxArticleRenderer accordion directives', () => {
  it('renders :::qa[...] and :::details[...]{open} as native details/summary elements with inline code and body', async () => {
    const doc = parseRawMdx(
      `---
title: "Renderer Accordion Test"
category: "others"
---

:::qa[Что возвращает \`useState\`?]
Кортеж из текущего состояния и функции обновления.
:::

:::details[Развёрнутый пример]{open}
Пример открыт сразу.
:::`,
      'others',
      'renderer-accordion-test',
      [],
      'ru',
      false,
    )

    const element = await MdxArticleRenderer({
      hast: doc.hast,
      codeBlocks: doc.codeBlocks,
    })

    const { container } = render(element)

    const detailsList = container.querySelectorAll('details')
    expect(detailsList).toHaveLength(2)
    expect(detailsList[0]).not.toHaveAttribute('open')
    expect(detailsList[1]).toHaveAttribute('open')

    expect(screen.getByText('useState').tagName).toBe('CODE')
    expect(screen.getByText('Кортеж из текущего состояния и функции обновления.')).toBeInTheDocument()
    expect(screen.getByText('Развёрнутый пример')).toBeInTheDocument()
    expect(screen.getByText('Пример открыт сразу.')).toBeInTheDocument()
  })
})
