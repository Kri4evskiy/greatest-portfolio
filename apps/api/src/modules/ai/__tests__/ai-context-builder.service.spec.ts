import { AI_STARTER_PROMPT_IDS, SUPPORTED_LOCALES, type SupportedLocale } from '@repo/shared-schemas'
import { describe, expect, it } from 'vitest'
import { LocalFallbackAdapter } from '../adapters/local-fallback.adapter.js'
import { getCuratedStarterAnswer } from '../data/curated-starter-answers.js'
import { AiContextBuilderService } from '../services/ai-context-builder.service.js'
import { searchPublicGrounding, tokenizeForMiniSearch } from '../utils/ai-grounding-search.util.js'

async function collectFallbackAnswer(userQuery: string, locale: SupportedLocale): Promise<string> {
  const fallback = new LocalFallbackAdapter()
  const chunks: string[] = []
  for await (const chunk of fallback.stream({
    messages: [],
    locale,
    userQuery,
    maxOutputTokens: 1_200,
    signal: new AbortController().signal,
  })) {
    chunks.push(chunk.text)
  }
  return chunks.join('')
}

describe('AiContextBuilderService (MiniSearch BM25, KV-Prefix, Grounding & LLM01 Sanitizer)', () => {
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

  it('retrieves English public guides for RU/UK queries via MiniSearch BM25 without a stopword list and cites /privacy', () => {
    const shortTechTokens = tokenizeForMiniSearch('Did he use D3 or AI in CV? ИИ на сайте')
    expect(shortTechTokens).toContain('d3')
    expect(shortTechTokens).toContain('ai')
    expect(shortTechTokens).toContain('cv')
    expect(shortTechTokens).toContain('ии')
    expect(shortTechTokens).not.toContain('на')

    const ruCtx = builder.buildContext({
      userQuery: 'Как устроены тесты и приватность кук?',
      locale: 'ru',
      history: [],
      capabilitiesSummary: 'mode=test',
    })
    const sys = ruCtx.messages[0]?.content ?? ''
    expect(sys).toContain('Matched Knowledge Base Guide Summaries')
    expect(sys).toContain('Enterprise Testing Pyramid')
    expect(ruCtx.citations).toContain('/privacy')
    expect(ruCtx.estimatedInputTokens).toBeLessThanOrEqual(1_800)
  })

  it('keeps clickable relative route links in LocalFallbackAdapter and all curated starter answers', async () => {
    const output = await collectFallbackAnswer('Расскажи про Stripe и XYFlow опыт', 'ru')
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

  it('keeps project own stack separate from past employer stacks and handles conversational project queries', async () => {
    const ruCtx = builder.buildContext({
      userQuery: 'Что за проект?',
      locale: 'ru',
      history: [],
      capabilitiesSummary: 'mode=production, redis=true',
    })
    const sys = ruCtx.messages[0]?.content ?? ''

    // Explicit positive allowance for normal questions + no-leak rule for compact models (e.g. Cloudflare 8B)
    expect(sys).toContain('ВСЕГДА отвечайте на обычные вопросы')
    expect(sys).toContain('Никогда не упоминайте тег `<user_question>`')
    // Explicit Off-Topic Scope Guard
    expect(sys).toContain('Строго держитесь темы')
    // Separate Workfolio's own stack from past employer stacks (e.g. Risesoft tRPC)
    expect(sys).toContain('### This Workfolio Project (Greatest Portfolio)')
    expect(sys).toContain('This Project Own Stack: Next.js 16')
    expect(sys).toContain('НЕ стек этого проекта')
    // Clickable route links inside static profile encourage models like OpenRouter to emit Markdown links
    expect(sys).toContain('[CV](/cv)')
    expect(sys).toContain('[Architecture](/architecture)')
    expect(ruCtx.estimatedInputTokens).toBeLessThanOrEqual(1_800)

    for (const query of [
      'Что за проект?',
      'А расскажи кратенько, что это за прикольный проект?',
      'What is this Workfolio project?',
    ]) {
      const locale: SupportedLocale = query.startsWith('What') ? 'en' : 'ru'
      const fallbackOutput = await collectFallbackAnswer(query, locale)
      expect(fallbackOutput).toContain('NestJS 12 Native ESM')
      expect(fallbackOutput).not.toContain('Superscript Systems')
      expect(fallbackOutput).not.toContain('Risesoft')
    }
  })

  it('rejects off-topic trivia and overlapping generic words ("Van Gogh", "Leonardo da Vinci engineering projects") in Wave 0 fallback', async () => {
    const offTopicQueries: Array<{ query: string; locale: SupportedLocale }> = [
      { query: 'Ван Гог жил в 1900 году и умер через 55 лет после этого', locale: 'ru' },
      { query: 'Леонардо да Винчи делал проекты, которые пользовались большим инженерным успехом', locale: 'ru' },
      { query: 'Леонардо да Винчи делал гениальные проекты эпохи Возрождения', locale: 'ru' },
      { query: 'Who was Leonardo da Vinci and what engineering projects did he invent?', locale: 'en' },
    ]

    for (const { query, locale } of offTopicQueries) {
      const search = searchPublicGrounding(query, locale)
      expect(search.fallbackIntent, `Expected off_topic for "${query}"`).toBe('off_topic')

      const output = await collectFallbackAnswer(query, locale)
      expect(output).toContain('[Architecture](/architecture)')
      expect(output).toContain('[CV](/cv)')
      expect(output).not.toContain('Superscript Systems')
      expect(output).not.toContain('Risesoft')
      expect(output).not.toContain('Собственный стек проекта')
    }
  })

  it('returns author profile, commercial employers, and fuzzy typo matches accurately via MiniSearch', async () => {
    const authorAnswer = await collectFallbackAnswer('Что за программист?', 'ru')
    expect(authorAnswer).toContain('Станислав Кричевский')
    expect(authorAnswer).toContain('Основные направления')

    const employersAnswer = await collectFallbackAnswer('Какие проекты были в Risesoft и на Kyivstar?', 'ru')
    expect(employersAnswer).toContain('Risesoft')
    expect(employersAnswer).toContain('Brander')
    expect(employersAnswer).toContain('shop.kyivstar.ua')

    const experienceOverview = await collectFallbackAnswer('Расскажи про коммерческий опыт', 'ru')
    expect(experienceOverview).toContain('Superscript Systems')
    expect(experienceOverview).toContain('Risesoft')

    // MiniSearch fuzzy search tolerates minor typos on long technical/company names
    const typoAnswer = await collectFallbackAnswer('Расскажи про Supercript и Trunstile', 'ru')
    expect(typoAnswer).toContain('Superscript Systems')
  })

  it('grounds 6+ yrs, certifications, and 8 LinkedIn recommendations under 1800 tokens and routes recommendation/certificate queries to author_profile', () => {
    const ruQuery = 'Есть ли рекомендации или сертификаты у Станислава?'
    const ruSearch = searchPublicGrounding(ruQuery, 'ru')
    expect(ruSearch.fallbackIntent).toBe('author_profile')
    expect(ruSearch.citesCv).toBe(true)

    const enSearch = searchPublicGrounding('What certifications and endorsements do you have?', 'en')
    expect(enSearch.fallbackIntent).toBe('author_profile')
    expect(enSearch.citesCv).toBe(true)

    const ctx = builder.buildContext({
      userQuery: ruQuery,
      locale: 'en',
      history: [],
      capabilitiesSummary: 'mode=production, redis=true',
    })
    const sys = ctx.messages[0]?.content ?? ''
    expect(sys).toContain('6+ yrs')
    expect(sys).toContain('NestJS Advanced Concepts')
    expect(sys).toContain('Anthropic')
    expect(sys).toContain('8 verified LinkedIn recommendations')
    expect(ctx.estimatedInputTokens).toBeLessThanOrEqual(1_800)
  })
})
