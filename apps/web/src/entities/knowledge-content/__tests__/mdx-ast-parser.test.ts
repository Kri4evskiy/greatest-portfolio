// @vitest-environment node
import type { Element, ElementContent, Root as HastRoot, RootContent } from 'hast'
import { describe, expect, it } from 'vitest'
import { parseRawMdx } from '../lib/mdx-ast-parser'

function findElements(node: HastRoot | RootContent | ElementContent, tagName: string): Element[] {
  const results: Element[] = []
  if (node.type === 'element' && node.tagName === tagName) {
    results.push(node)
  }
  if ('children' in node && Array.isArray(node.children)) {
    for (const child of node.children) {
      results.push(...findElements(child, tagName))
    }
  }
  return results
}

function parseSample(markdown: string) {
  return parseRawMdx(
    `---\ntitle: "Accordion Test"\ncategory: "others"\n---\n\n${markdown}`,
    'others',
    'accordion-test',
    [],
    'ru',
    false,
  )
}

describe('parseRawMdx accordion directives (:::qa / :::details)', () => {
  it('parses :::qa[...] with inline code, fenced code block, and list into details/summary/body HAST', () => {
    const doc = parseSample(`:::qa[Чем отличается \`useMemo\` от \`useCallback\`?]
\`useMemo\` кэширует значение.

\`\`\`ts title="example.ts"
const fn = useCallback(() => {}, [])
\`\`\`

- Первый пункт
- Второй пункт
:::`)

    const detailsNodes = findElements(doc.hast, 'details')
    expect(detailsNodes).toHaveLength(1)
    const details = detailsNodes[0]
    expect(details?.properties?.['data-accordion']).toBe('true')
    expect(details?.properties?.['data-accordion-variant']).toBe('qa')
    expect(details?.properties?.open).toBeUndefined()

    const summaryNodes = findElements(doc.hast, 'summary')
    expect(summaryNodes).toHaveLength(1)
    expect(summaryNodes[0]?.properties?.['data-accordion-summary']).toBe('true')
    expect(summaryNodes[0]?.properties?.['data-accordion-variant']).toBe('qa')
    expect(findElements(summaryNodes[0] as Element, 'code').length).toBeGreaterThanOrEqual(2)

    const bodyNodes = findElements(doc.hast, 'div').filter((el) => el.properties?.['data-accordion-body'] === 'true')
    expect(bodyNodes).toHaveLength(1)
    expect(findElements(bodyNodes[0] as Element, 'ul')).toHaveLength(1)
    const preNodes = findElements(bodyNodes[0] as Element, 'pre').filter(
      (el) => el.properties?.['data-code-id'] === 'code-0',
    )
    expect(preNodes).toHaveLength(1)

    expect(doc.codeBlocks).toHaveLength(1)
    expect(doc.codeBlocks[0]?.language).toBe('ts')
    expect(doc.codeBlocks[0]?.title).toBe('example.ts')
  })

  it('supports :::details[...]{open} with open attribute and details variant', () => {
    const doc = parseSample(`:::details[Подробности]{open}
Скрытый по умолчанию, но здесь открытый текст.
:::`)

    const details = findElements(doc.hast, 'details')[0]
    expect(details?.properties?.['data-accordion']).toBe('true')
    expect(details?.properties?.['data-accordion-variant']).toBe('details')
    expect(details?.properties?.open).toBe(true)
  })

  it('supports :::qa{title="..."} attribute fallback without bracket label', () => {
    const doc = parseSample(`:::qa{title="Что такое \`Closure\`?"}
Функция и её лексическое окружение.
:::`)

    const summary = findElements(doc.hast, 'summary')[0]
    expect(summary?.properties?.['data-accordion-summary']).toBe('true')
    expect(findElements(summary as Element, 'code')).toHaveLength(1)
  })

  it('excludes headings inside accordion body from article toc', () => {
    const doc = parseSample(`## Внешний заголовок

:::qa[Вопрос]
### Внутренний заголовок
Текст ответа.
:::`)

    expect(doc.toc).toEqual([{ id: 'внешний-заголовок', text: 'Внешний заголовок', level: 2 }])
  })

  it('strips raw HTML <details> tags (Zero-Eval / XSS defense)', () => {
    const doc = parseSample(`<details><summary>Raw</summary><p>XSS</p></details>`)

    expect(findElements(doc.hast, 'details')).toHaveLength(0)
    expect(findElements(doc.hast, 'summary')).toHaveLength(0)
  })
})
