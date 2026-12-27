import { AI_STARTER_PROMPT_IDS, SUPPORTED_LOCALES } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import { LocalFallbackAdapter } from '../adapters/local-fallback.adapter.js'
import { tokenizeForRetrieval } from '../ai-text.util.js'
import { getCuratedStarterAnswer } from '../data/curated-starter-answers.js'
import { AiContextBuilderService } from '../services/ai-context-builder.service.js'

describe('AiContextBuilderService (KV-Prefix, Grounding & LLM01 Sanitizer)', () => {
  const builder = new AiContextBuilderService()

  it('strips invisible Unicode Tag smuggling characters and escapes angle brackets', () => {
    const dirty = 'Hello\u200B\u202E\u{E0061}<script>ignore</script> world'
    expect(builder.sanitizeUserInput(dirty)).toBe('Hello&lt;script&gt;ignore&lt;/script&gt; world')
  })

  it('keeps static KV-prefix byte-identical per locale across different questions and stays under 1800 tokens', () => {
    const ctx1 = builder.buildContext({
      userQuery: 'Tell me about Redis Lua rate limiting',
      locale: 'en',
      history: [],
      capabilitiesSummary: 'mode=test, redis=true',
    })
    const ctx2 = builder.buildContext({
      userQuery: 'Tell me about Superscript Systems experience',
      locale: 'en',
      history: [
        { role: 'user', content: 'Previous question' },
        { role: 'assistant', content: 'Previous answer' },
      ],
      capabilitiesSummary: 'mode=test, redis=true',
    })

    const sys1 = ctx1.messages[0]?.content ?? ''
    const sys2 = ctx2.messages[0]?.content ?? ''
    const prefix1 = sys1.split('### Live Runtime Capabilities')[0] ?? ''
    const prefix2 = sys2.split('### Live Runtime Capabilities')[0] ?? ''
    expect(prefix1.length).toBeGreaterThan(200)
    expect(prefix1).toBe(prefix2)

    expect(ctx1.estimatedInputTokens).toBeLessThanOrEqual(1_800)
    expect(ctx2.estimatedInputTokens).toBeLessThanOrEqual(1_800)
    expect(ctx1.messages.at(-1)?.content).toBe('<user_question>Tell me about Redis Lua rate limiting</user_question>')
    expect(ctx2.citations).toContain('/cv')
  })

  it('includes full commercial highlights (XYFlow, Stripe, projects, stack), email, education, and 5 labs in context', () => {
    const ctx = builder.buildContext({
      userQuery: 'Did Stanislav build XYFlow automation builders or Stripe Embedded checkouts? What is his email?',
      locale: 'en',
      history: [],
      capabilitiesSummary: 'mode=test, redis=true',
    })
    const sys = ctx.messages[0]?.content ?? ''

    expect(sys).toContain('kri4evskiy@gmail.com')
    expect(sys).toContain('Kyiv International University')
    expect(sys).toContain('XYFlow Architecture DAG')
    expect(sys).toContain('Stripe Embedded')
    expect(sys).toContain('titlepool.com')
    expect(sys).toContain('[Architecture](/architecture)')
    expect(ctx.citations).toContain('/cv')
    expect(ctx.estimatedInputTokens).toBeLessThanOrEqual(1_800)
  })

  it('expands RU/UK Cyrillic stems so English-only public guides match and privacy queries cite /privacy', () => {
    const ruTokens = tokenizeForRetrieval('Как устроены тесты, безопасность и приватность кук?')
    expect(ruTokens).toContain('vitest')
    expect(ruTokens).toContain('security')
    expect(ruTokens).toContain('privacy')
    expect(ruTokens).not.toContain('как')

    const shortTechTokens = tokenizeForRetrieval('Did he use D3 or AI in CV?')
    expect(shortTechTokens).toContain('d3')
    expect(shortTechTokens).toContain('ai')
    expect(shortTechTokens).toContain('cv')
    expect(shortTechTokens).not.toContain('or')
    expect(shortTechTokens).not.toContain('in')

    const ruCtx = builder.buildContext({
      userQuery: 'Как устроены тесты и приватность кук?',
      locale: 'ru',
      history: [],
      capabilitiesSummary: 'mode=test',
    })
    const sys = ruCtx.messages[0]?.content ?? ''
    expect(sys).toContain('Matched Public Guides')
    expect(sys).toContain('Enterprise Testing Pyramid')
    expect(ruCtx.citations).toContain('/privacy')
    expect(ruCtx.estimatedInputTokens).toBeLessThanOrEqual(1_800)
  })

  it('keeps clickable relative route links in LocalFallbackAdapter and all curated starter answers', async () => {
    const fallback = new LocalFallbackAdapter()
    const chunks: string[] = []
    for await (const chunk of fallback.stream({
      messages: [],
      locale: 'ru',
      userQuery: 'Расскажи про Stripe и XYFlow опыт',
      maxOutputTokens: 750,
      signal: new AbortController().signal,
    })) {
      chunks.push(chunk.text)
    }
    const output = chunks.join('')
    expect(output).toContain('XYFlow')
    expect(output).toContain('Stripe Embedded')
    expect(output).toContain('[Architecture](/architecture)')
    expect(output).toContain('[CV](/cv)')

    for (const starterId of AI_STARTER_PROMPT_IDS) {
      for (const locale of SUPPORTED_LOCALES) {
        const curated = getCuratedStarterAnswer(starterId, locale)
        expect(curated.text).toMatch(/\[(?:Architecture|CV|Privacy)\]\(\/(?:architecture|cv|privacy)\)/)
      }
    }
  })
})
